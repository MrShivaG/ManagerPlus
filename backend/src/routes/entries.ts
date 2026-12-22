import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import mongoose from "mongoose";
import { Profile } from "../models/Profile.js";
import { ContentEntry, computeOverallStatus, type PlatformKey } from "../models/ContentEntry.js";
import { buildUniversalCsvTemplate, parseUploadCsv } from "../services/csvParser.js";
import {
  deleteStoredMedia,
  getProfileMediaDir,
  mediaUploadMiddleware,
} from "../services/mediaStorage.js";
import { executePlatformPublish } from "../services/publishOrchestrator.js";
import { env } from "../config/env.js";

const router = Router();
const csvMemUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function formatEntryMedia(entry: Record<string, any>) {
  const media = entry.media || { attached: false, kind: "none" };
  const publicUrl =
    media.attached && media.storedFilename
      ? `${env.publicBackendUrl}/api/media/${String(entry.profileId)}/${encodeURIComponent(media.storedFilename)}`
      : "";
  return {
    ...entry,
    media: {
      ...media,
      publicUrl,
    },
  };
}

/** Download the standardized multi-platform CSV template. */
router.get("/template.csv", (_req, res) => {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="universal_creator_template.csv"');
  res.send(buildUniversalCsvTemplate());
});

/** List entries for a profile with lightweight pagination and filtering. */
router.get("/", async (req, res) => {
  const profileId = String(req.query.profileId || "");
  if (!profileId || !mongoose.isValidObjectId(profileId)) {
    res.status(400).json({ error: "Valid profileId is required." });
    return;
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));
  const search = String(req.query.search || "").trim();
  const status = String(req.query.status || "").trim();
  const mediaFilter = String(req.query.media || "").trim();

  const filter: Record<string, any> = { profileId };
  if (status && status !== "all") {
    filter.overallStatus = status;
  }
  if (mediaFilter === "attached") {
    filter["media.attached"] = true;
  } else if (mediaFilter === "missing") {
    filter["media.attached"] = false;
  }
  if (search) {
    const safeRegex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: safeRegex }, { contentId: safeRegex }, { subGroup: safeRegex }];
  }

  const [total, items] = await Promise.all([
    ContentEntry.countDocuments(filter),
    ContentEntry.find(filter)
      .sort({ seq: 1, createdAt: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
  ]);

  res.json({
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    items: items.map(formatEntryMedia),
  });
});

/** Fetch a single entry by ID (used when jumping from global dashboard queue). */
router.get("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid entry ID." });
    return;
  }
  const entry = await ContentEntry.findById(req.params.id).lean();
  if (!entry) {
    res.status(404).json({ error: "Content entry not found." });
    return;
  }
  res.json({ entry: formatEntryMedia(entry) });
});

/** Upload and parse a standardized CSV into MongoDB in chunked upserts. */
router.post("/upload-csv", csvMemUpload.single("file"), async (req, res) => {
  const profileId = String(req.query.profileId || req.body?.profileId || "");
  if (!profileId || !mongoose.isValidObjectId(profileId)) {
    res.status(400).json({ error: "Valid profileId is required." });
    return;
  }
  const profile = await Profile.findById(profileId);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }

  const csvText = req.file ? req.file.buffer.toString("utf8") : String(req.body?.csvText || "");
  if (!csvText.trim()) {
    res.status(400).json({ error: "CSV file or csvText payload is required." });
    return;
  }

  const tzOffset = profile.defaultTimezone === "UTC" ? "+00:00" : "+05:30";
  let parsed;
  try {
    parsed = parseUploadCsv(csvText, tzOffset);
  } catch (err) {
    res.status(400).json({ error: `CSV parsing error: ${(err as Error).message}` });
    return;
  }

  if (parsed.length === 0) {
    res.status(400).json({ error: "CSV contained 0 valid rows with a title." });
    return;
  }

  const existingDocs = await ContentEntry.find(
    { profileId: profile._id, contentId: { $in: parsed.map((p) => p.contentId) } },
    { contentId: 1, media: 1, platforms: 1 }
  ).lean();
  const existingMap = new Map(existingDocs.map((d) => [d.contentId, d]));

  let inserted = 0;
  let updated = 0;
  const ops: any[] = [];

  const gs = profile.growthSettings;

  for (const row of parsed) {
    const prev = existingMap.get(row.contentId);
    const prevYt = prev?.platforms?.youtube;
    const prevIg = prev?.platforms?.instagram;
    const prevFb = prev?.platforms?.facebook;
    const mergedPlatforms = {
      youtube: {
        ...(prevYt || {}),
        ...row.platforms.youtube,
        categoryId: row.platforms.youtube.categoryId || gs?.defaultCategoryId || "27",
        language: prevYt?.language || gs?.defaultLanguage || "hi",
        playlistId: prevYt?.playlistId || gs?.defaultPlaylistId || "",
        madeForKids: prevYt?.madeForKids ?? gs?.madeForKids ?? false,
        containsSyntheticMedia: prevYt?.containsSyntheticMedia ?? gs?.containsSyntheticMedia ?? true,
        notifySubscribers: prevYt?.notifySubscribers ?? gs?.notifySubscribers ?? true,
        publishStatus:
          prevYt?.publishStatus === "published" ? "published" : row.platforms.youtube.publishStatus,
        postId: prevYt?.postId || "",
        postUrl: prevYt?.postUrl || "",
        publishedAt: prevYt?.publishedAt || null,
        lastError: "",
      },
      instagram: {
        ...(prevIg || {}),
        ...row.platforms.instagram,
        shareToFeed: prevIg?.shareToFeed ?? true,
        firstComment: prevIg?.firstComment || "",
        publishStatus:
          prevIg?.publishStatus === "published" ? "published" : row.platforms.instagram.publishStatus,
        postId: prevIg?.postId || "",
        postUrl: prevIg?.postUrl || "",
        publishedAt: prevIg?.publishedAt || null,
        lastError: "",
      },
      facebook: {
        ...(prevFb || {}),
        ...row.platforms.facebook,
        firstComment: prevFb?.firstComment || "",
        locationTag: prevFb?.locationTag || "",
        publishStatus:
          prevFb?.publishStatus === "published" ? "published" : row.platforms.facebook.publishStatus,
        postId: prevFb?.postId || "",
        postUrl: prevFb?.postUrl || "",
        publishedAt: prevFb?.publishedAt || null,
        lastError: "",
      },
    };

    const media = prev?.media || { attached: false, kind: "none" };
    const overallStatus = computeOverallStatus({ platforms: mergedPlatforms as any, media: media as any });

    if (prev) updated += 1;
    else inserted += 1;

    ops.push({
      updateOne: {
        filter: { profileId: profile._id, contentId: row.contentId },
        update: {
          $set: {
            profileId: profile._id,
            seq: row.seq,
            contentId: row.contentId,
            channel: row.channel || profile.slug,
            groupNum: row.groupNum,
            groupName: row.groupName,
            subGroup: row.subGroup,
            level: row.level,
            contentType: row.contentType,
            title: row.title,
            hook: row.hook,
            description: row.description,
            tags: row.tags,
            notes: row.notes,
            videoScript: row.videoScript,
            extraMetadata: row.extraMetadata,
            platforms: mergedPlatforms,
            overallStatus,
          },
          $setOnInsert: {
            media: { attached: false, kind: "none" },
          },
        },
        upsert: true,
      },
    });
  }

  for (let i = 0; i < ops.length; i += 250) {
    await ContentEntry.bulkWrite(ops.slice(i, i + 250), { ordered: false });
  }

  res.json({
    importedTotal: parsed.length,
    inserted,
    updated,
  });
});

/** Create a single manual content entry without needing CSV. */
router.post("/", async (req, res) => {
  const { profileId, title, hook, description, tags, platforms } = req.body || {};
  if (!profileId || !mongoose.isValidObjectId(profileId) || !title) {
    res.status(400).json({ error: "profileId and title are required." });
    return;
  }
  const last = await ContentEntry.findOne({ profileId }).sort({ seq: -1 }).lean();
  const nextSeq = (last?.seq || 0) + 1;
  const cid = `MANUAL-${String(nextSeq).padStart(4, "0")}`;

  const defaultPlatforms = {
    youtube: {
      enabled: platforms?.youtube?.enabled ?? true,
      title: platforms?.youtube?.title || title,
      description: platforms?.youtube?.description || description || "",
      tags: platforms?.youtube?.tags || tags || [],
      mediaType: platforms?.youtube?.mediaType || "short",
      categoryId: platforms?.youtube?.categoryId || "27",
      visibility: platforms?.youtube?.visibility || "private",
      scheduledAt: platforms?.youtube?.scheduledAt ? new Date(platforms.youtube.scheduledAt) : null,
      publishStatus: platforms?.youtube?.scheduledAt ? "scheduled" : "pending",
    },
    instagram: {
      enabled: platforms?.instagram?.enabled ?? true,
      title: platforms?.instagram?.title || title,
      description: platforms?.instagram?.description || description || "",
      tags: platforms?.instagram?.tags || tags || [],
      mediaType: platforms?.instagram?.mediaType || "reel",
      visibility: platforms?.instagram?.visibility || "public",
      scheduledAt: platforms?.instagram?.scheduledAt ? new Date(platforms.instagram.scheduledAt) : null,
      publishStatus: platforms?.instagram?.scheduledAt ? "scheduled" : "pending",
    },
    facebook: {
      enabled: platforms?.facebook?.enabled ?? true,
      title: platforms?.facebook?.title || title,
      description: platforms?.facebook?.description || description || "",
      tags: platforms?.facebook?.tags || tags || [],
      mediaType: platforms?.facebook?.mediaType || "reel",
      visibility: platforms?.facebook?.visibility || "public",
      scheduledAt: platforms?.facebook?.scheduledAt ? new Date(platforms.facebook.scheduledAt) : null,
      publishStatus: platforms?.facebook?.scheduledAt ? "scheduled" : "pending",
    },
  };

  const entry = await ContentEntry.create({
    profileId,
    seq: nextSeq,
    contentId: cid,
    title: String(title).trim(),
    hook: String(hook || ""),
    description: String(description || ""),
    tags: Array.isArray(tags) ? tags : [],
    platforms: defaultPlatforms,
    overallStatus: computeOverallStatus({ platforms: defaultPlatforms as any, media: { attached: false } as any }),
  });

  res.status(201).json({ entry: formatEntryMedia(entry.toObject()) });
});

/** Edit shared fields or platform-specific YouTube/Instagram/Facebook fields on an entry. */
router.patch("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid entry ID." });
    return;
  }
  const entry = await ContentEntry.findById(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "Content entry not found." });
    return;
  }

  const { title, hook, description, tags, notes, videoScript, platforms } = req.body || {};
  if (title !== undefined) entry.title = String(title).trim();
  if (hook !== undefined) entry.hook = String(hook);
  if (description !== undefined) entry.description = String(description);
  if (Array.isArray(tags)) entry.tags = tags.map((t) => String(t).trim()).filter(Boolean);
  if (notes !== undefined) entry.notes = String(notes);
  if (videoScript !== undefined) entry.videoScript = String(videoScript);

  if (platforms) {
    for (const pk of ["youtube", "instagram", "facebook"] as PlatformKey[]) {
      const incoming = platforms[pk];
      if (!incoming) continue;
      const cur = entry.platforms[pk];
      if (incoming.enabled !== undefined) cur.enabled = Boolean(incoming.enabled);
      if (incoming.title !== undefined) cur.title = String(incoming.title);
      if (incoming.description !== undefined) cur.description = String(incoming.description);
      if (Array.isArray(incoming.tags)) {
        cur.tags = incoming.tags.map((t: unknown) => String(t).trim()).filter(Boolean);
      }
      if (incoming.mediaType !== undefined) cur.mediaType = String(incoming.mediaType);
      if (incoming.categoryId !== undefined && pk === "youtube") {
        cur.categoryId = String(incoming.categoryId);
      }
      if (incoming.visibility !== undefined) cur.visibility = String(incoming.visibility);
      if (incoming.playlistId !== undefined) cur.playlistId = String(incoming.playlistId);
      if (incoming.language !== undefined) cur.language = String(incoming.language);
      if (incoming.madeForKids !== undefined) cur.madeForKids = Boolean(incoming.madeForKids);
      if (incoming.containsSyntheticMedia !== undefined) {
        cur.containsSyntheticMedia = Boolean(incoming.containsSyntheticMedia);
      }
      if (incoming.notifySubscribers !== undefined) {
        cur.notifySubscribers = Boolean(incoming.notifySubscribers);
      }
      if (incoming.license !== undefined) cur.license = incoming.license;
      if (incoming.embeddable !== undefined) cur.embeddable = Boolean(incoming.embeddable);
      if (incoming.firstComment !== undefined) cur.firstComment = String(incoming.firstComment);
      if (incoming.shareToFeed !== undefined) cur.shareToFeed = Boolean(incoming.shareToFeed);
      if (incoming.locationTag !== undefined) cur.locationTag = String(incoming.locationTag);
      if (incoming.scheduledAt !== undefined) {
        const dt = incoming.scheduledAt ? new Date(incoming.scheduledAt) : null;
        cur.scheduledAt = dt && !Number.isNaN(dt.getTime()) ? dt : null;
        if (cur.publishStatus !== "published") {
          cur.publishStatus = cur.scheduledAt ? "scheduled" : "pending";
        }
      }
      if (incoming.publishStatus !== undefined && cur.publishStatus !== "published") {
        cur.publishStatus = incoming.publishStatus;
      }
      if (incoming.lastError !== undefined) {
        cur.lastError = String(incoming.lastError);
      }
    }
  }

  entry.overallStatus = computeOverallStatus(entry);
  await entry.save();
  res.json({ entry: formatEntryMedia(entry.toObject()) });
});

/** Attach or replace a video or image file streamed straight to profile disk folder. */
router.post(
  "/:id/media",
  (req, res, next) => {
    mediaUploadMiddleware.single("file")(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) {
      res.status(400).json({ error: "Invalid entry ID." });
      return;
    }
    const entry = await ContentEntry.findById(req.params.id);
    if (!entry) {
      res.status(404).json({ error: "Content entry not found." });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: "Media file is required." });
      return;
    }

    if (entry.media?.attached && entry.media.storedFilename) {
      deleteStoredMedia(entry.profileId.toString(), entry.media.storedFilename);
    }

    // Ensure file resides inside the entry's profile directory even if ?profileId wasn't passed
    const targetDir = getProfileMediaDir(entry.profileId.toString());
    const targetPath = path.join(targetDir, req.file.filename);
    if (path.resolve(req.file.path) !== path.resolve(targetPath)) {
      fs.renameSync(req.file.path, targetPath);
    }

    const kind = req.file.mimetype.startsWith("video/") ? "video" : "image";
    entry.media = {
      attached: true,
      kind,
      originalName: req.file.originalname,
      storedFilename: req.file.filename,
      relativePath: `${entry.profileId.toString()}/${req.file.filename}`,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      uploadedAt: new Date(),
    };
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();

    res.json({ entry: formatEntryMedia(entry.toObject()) });
  }
);

/** Detach and delete the stored media file from an entry to reclaim 30 GB VPS disk space. */
router.delete("/:id/media", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid entry ID." });
    return;
  }
  const entry = await ContentEntry.findById(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "Content entry not found." });
    return;
  }
  if (entry.media?.attached && entry.media.storedFilename) {
    deleteStoredMedia(entry.profileId.toString(), entry.media.storedFilename);
  }
  entry.media = {
    attached: false,
    kind: "none",
    originalName: "",
    storedFilename: "",
    relativePath: "",
    mimeType: "",
    sizeBytes: 0,
    uploadedAt: null,
  };
  entry.overallStatus = computeOverallStatus(entry);
  await entry.save();
  res.json({ entry: formatEntryMedia(entry.toObject()) });
});

/** Manually publish now or schedule selected platforms using the entry's configured visibility. */
router.post("/:id/publish", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid entry ID." });
    return;
  }
  const entry = await ContentEntry.findById(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "Content entry not found." });
    return;
  }

  const action = (req.body?.action || "publish_now") as "publish_now" | "schedule";
  const requestedPlatforms: PlatformKey[] = Array.isArray(req.body?.platforms)
    ? req.body.platforms
    : (["youtube", "instagram", "facebook"] as PlatformKey[]).filter(
        (pk) => entry.platforms[pk].enabled
      );

  if (requestedPlatforms.length === 0) {
    res.status(400).json({ error: "Select at least one enabled platform." });
    return;
  }

  if (action === "schedule") {
    const overrideDate = req.body?.scheduledAt ? new Date(req.body.scheduledAt) : null;
    for (const pk of requestedPlatforms) {
      const target = entry.platforms[pk];
      const dt = overrideDate || target.scheduledAt;
      if (!dt || Number.isNaN(dt.getTime())) {
        res.status(400).json({ error: `Valid scheduledAt timestamp is required for ${pk}.` });
        return;
      }
      target.enabled = true;
      target.scheduledAt = dt;
      target.publishStatus = "scheduled";
      target.lastError = "";
    }
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();
    res.json({ entry: formatEntryMedia(entry.toObject()), results: { action: "scheduled" } });
    return;
  }

  const results: Record<string, { ok: boolean; postUrl?: string; error?: string }> = {};
  for (const pk of requestedPlatforms) {
    try {
      const out = await executePlatformPublish(entry._id.toString(), pk, "manual");
      results[pk] = { ok: true, postUrl: out.result.postUrl };
    } catch (err) {
      results[pk] = { ok: false, error: (err as Error).message };
    }
  }

  const fresh = await ContentEntry.findById(entry._id).lean();
  res.json({
    entry: fresh ? formatEntryMedia(fresh) : null,
    results,
  });
});

/** Bulk edit common platform settings & optional staggered scheduling across selected entries. */
router.post("/bulk-edit", async (req, res) => {
  const { entryIds, platforms, tagsAppend, schedulePlan } = req.body || {};
  if (!Array.isArray(entryIds) || entryIds.length === 0) {
    res.status(400).json({ error: "Select at least one entry." });
    return;
  }

  const docs = await ContentEntry.find({ _id: { $in: entryIds } }).sort({ seq: 1 });
  const extraTags = Array.isArray(tagsAppend)
    ? tagsAppend.map((t: unknown) => String(t).trim()).filter(Boolean)
    : [];

  const startDt = schedulePlan?.startAt ? new Date(schedulePlan.startAt) : null;
  const intervalHours = Number(schedulePlan?.intervalHours || 24);
  const planPlatforms: PlatformKey[] = Array.isArray(schedulePlan?.platforms)
    ? schedulePlan.platforms
    : [];

  for (let i = 0; i < docs.length; i += 1) {
    const doc = docs[i];
    if (extraTags.length) {
      doc.tags = Array.from(new Set([...doc.tags, ...extraTags]));
    }
    for (const pk of ["youtube", "instagram", "facebook"] as PlatformKey[]) {
      const cur = doc.platforms[pk];
      const inc = platforms?.[pk];
      if (inc) {
        if (inc.enabled !== undefined) cur.enabled = Boolean(inc.enabled);
        if (inc.visibility !== undefined && inc.visibility !== "") cur.visibility = String(inc.visibility);
        if (inc.mediaType !== undefined && inc.mediaType !== "") cur.mediaType = String(inc.mediaType);
        if (inc.categoryId !== undefined && inc.categoryId !== "" && pk === "youtube") {
          cur.categoryId = String(inc.categoryId);
        }
        if (inc.language !== undefined && inc.language !== "") cur.language = String(inc.language);
        if (inc.playlistId !== undefined) cur.playlistId = String(inc.playlistId);
        if (inc.madeForKids !== undefined) cur.madeForKids = Boolean(inc.madeForKids);
        if (inc.containsSyntheticMedia !== undefined) {
          cur.containsSyntheticMedia = Boolean(inc.containsSyntheticMedia);
        }
        if (inc.notifySubscribers !== undefined) cur.notifySubscribers = Boolean(inc.notifySubscribers);
        if (inc.shareToFeed !== undefined) cur.shareToFeed = Boolean(inc.shareToFeed);
        if (inc.firstComment !== undefined) cur.firstComment = String(inc.firstComment);
        if (extraTags.length) {
          cur.tags = Array.from(new Set([...cur.tags, ...extraTags]));
        }
      }
      if (
        startDt &&
        !Number.isNaN(startDt.getTime()) &&
        planPlatforms.includes(pk) &&
        cur.publishStatus !== "published"
      ) {
        cur.enabled = true;
        cur.scheduledAt = new Date(startDt.getTime() + i * intervalHours * 3600 * 1000);
        cur.publishStatus = "scheduled";
        cur.lastError = "";
      }
    }
    doc.overallStatus = computeOverallStatus(doc);
    await doc.save();
  }

  res.json({ updatedCount: docs.length });
});

/** Bulk publish now or schedule selected entries using each entry's own platform config. */
router.post("/bulk-publish", async (req, res) => {
  const { entryIds, action = "publish_now", platforms } = req.body || {};
  if (!Array.isArray(entryIds) || entryIds.length === 0) {
    res.status(400).json({ error: "Select at least one entry." });
    return;
  }

  const docs = await ContentEntry.find({ _id: { $in: entryIds } }).sort({ seq: 1 });
  const summary: Array<{ entryId: string; contentId: string; ok: boolean; detail: string }> = [];

  for (const doc of docs) {
    const targets: PlatformKey[] = Array.isArray(platforms) && platforms.length
      ? platforms.filter((pk: PlatformKey) => doc.platforms[pk]?.enabled)
      : (["youtube", "instagram", "facebook"] as PlatformKey[]).filter((pk) => doc.platforms[pk]?.enabled);

    if (targets.length === 0) {
      summary.push({ entryId: String(doc._id), contentId: doc.contentId, ok: false, detail: "No enabled targets" });
      continue;
    }

    if (action === "schedule") {
      let scheduledAny = false;
      for (const pk of targets) {
        const t = doc.platforms[pk];
        if (t.scheduledAt) {
          t.publishStatus = "scheduled";
          t.lastError = "";
          scheduledAny = true;
        }
      }
      doc.overallStatus = computeOverallStatus(doc);
      await doc.save();
      summary.push({
        entryId: String(doc._id),
        contentId: doc.contentId,
        ok: scheduledAny,
        detail: scheduledAny ? "Scheduled using entry timestamps" : "Missing scheduledAt timestamps",
      });
      continue;
    }

    const parts: string[] = [];
    let allOk = true;
    for (const pk of targets) {
      try {
        await executePlatformPublish(String(doc._id), pk, "manual");
        parts.push(`${pk.toUpperCase()}: ok`);
      } catch (err) {
        allOk = false;
        parts.push(`${pk.toUpperCase()}: ${(err as Error).message}`);
      }
    }
    summary.push({
      entryId: String(doc._id),
      contentId: doc.contentId,
      ok: allOk,
      detail: parts.join(" | "),
    });
  }

  res.json({
    processed: docs.length,
    succeeded: summary.filter((s) => s.ok).length,
    failed: summary.filter((s) => !s.ok).length,
    summary,
  });
});

/** Upload multiple media files at once and suggest smart filename-to-entry matches. */
router.post(
  "/bulk-media-upload",
  (req, res, next) => {
    mediaUploadMiddleware.array("files", 40)(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: (err as Error).message });
        return;
      }
      next();
    });
  },
  async (req, res) => {
    const profileId = String(req.query.profileId || req.body?.profileId || "");
    if (!profileId || !mongoose.isValidObjectId(profileId)) {
      res.status(400).json({ error: "Valid profileId is required." });
      return;
    }

    const files = (req.files as Express.Multer.File[]) || [];
    if (files.length === 0) {
      res.status(400).json({ error: "Select at least one video or image file." });
      return;
    }

    const entries = await ContentEntry.find(
      { profileId },
      { _id: 1, seq: 1, contentId: 1, title: 1, media: 1 }
    )
      .sort({ seq: 1 })
      .lean();

    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

    const uploaded = files.map((file) => {
      const base = path.parse(file.originalname).name;
      const baseLower = base.toLowerCase();
      const baseNorm = norm(base);

      // 1) Exact/substring contentId match (e.g. AI-0001 or BG-01-01)
      let match = entries.find((e) => e.contentId && baseLower.includes(e.contentId.toLowerCase()));
      // 2) Exact leading seq/number match (e.g. 0001.mp4 or 1.mp4 -> seq 1)
      if (!match) {
        const numMatch = base.match(/^0*(\d{1,4})(?:[\s._-]|$)/);
        if (numMatch) {
          const seqNum = Number(numMatch[1]);
          match = entries.find((e) => e.seq === seqNum);
        }
      }
      // 3) Normalized title inclusion match
      if (!match && baseNorm.length >= 4) {
        match = entries.find((e) => {
          const tNorm = norm(e.title || "");
          return tNorm.length >= 4 && (baseNorm.includes(tNorm) || tNorm.includes(baseNorm));
        });
      }

      const kind = file.mimetype.startsWith("video/") ? "video" : "image";
      return {
        storedFilename: file.filename,
        originalName: file.originalname,
        kind,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        publicUrl: `${env.publicBackendUrl}/api/media/${profileId}/${encodeURIComponent(file.filename)}`,
        suggestedEntryId: match ? String(match._id) : "",
      };
    });

    res.json({
      files: uploaded,
      entries: entries.map((e) => ({
        _id: String(e._id),
        seq: e.seq,
        contentId: e.contentId,
        title: e.title,
        hasMedia: Boolean(e.media?.attached),
      })),
    });
  }
);

/** Bind uploaded bulk media files to their mapped ContentEntries & discard skipped files. */
router.post("/apply-media-map", async (req, res) => {
  const { profileId, mappings, discardFilenames } = req.body || {};
  if (!profileId || !mongoose.isValidObjectId(profileId) || !Array.isArray(mappings)) {
    res.status(400).json({ error: "profileId and mappings array are required." });
    return;
  }

  let applied = 0;
  for (const m of mappings) {
    if (!m?.entryId || !m?.storedFilename) continue;
    const entry = await ContentEntry.findOne({ _id: m.entryId, profileId });
    if (!entry) continue;

    if (entry.media?.attached && entry.media.storedFilename && entry.media.storedFilename !== m.storedFilename) {
      deleteStoredMedia(profileId, entry.media.storedFilename);
    }

    entry.media = {
      attached: true,
      kind: m.kind === "image" ? "image" : "video",
      originalName: String(m.originalName || m.storedFilename),
      storedFilename: String(m.storedFilename),
      relativePath: `${profileId}/${String(m.storedFilename)}`,
      mimeType: String(m.mimeType || "video/mp4"),
      sizeBytes: Number(m.sizeBytes || 0),
      uploadedAt: new Date(),
    };
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();
    applied += 1;
  }

  if (Array.isArray(discardFilenames)) {
    for (const fname of discardFilenames) {
      if (fname) deleteStoredMedia(profileId, String(fname));
    }
  }

  res.json({ applied });
});

/** Clean up unmapped temporary bulk media files when user closes mapper without attaching. */
router.post("/discard-bulk-media", async (req, res) => {
  const { profileId, filenames } = req.body || {};
  if (!profileId || !mongoose.isValidObjectId(profileId) || !Array.isArray(filenames)) {
    res.status(400).json({ error: "profileId and filenames array are required." });
    return;
  }
  let removed = 0;
  for (const fname of filenames) {
    if (fname && deleteStoredMedia(profileId, String(fname))) removed += 1;
  }
  res.json({ removed });
});

/** Delete an entry and remove its attached local media file if present. */
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid entry ID." });
    return;
  }
  const entry = await ContentEntry.findByIdAndDelete(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "Content entry not found." });
    return;
  }
  if (entry.media?.attached && entry.media.storedFilename) {
    deleteStoredMedia(entry.profileId.toString(), entry.media.storedFilename);
  }
  res.json({ deleted: true });
});

export default router;
