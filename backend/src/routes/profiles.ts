import fs from "node:fs";
import mongoose from "mongoose";
import { Router } from "express";
import { Profile, sanitizeProfile } from "../models/Profile.js";
import { ContentEntry } from "../models/ContentEntry.js";
import { PublishLog } from "../models/PublishLog.js";
import { getProfileMediaDir } from "../services/mediaStorage.js";
import { encryptSecret } from "../utils/crypto.js";

const router = Router();

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `profile-${Date.now()}`;
}

/** List all profiles along with entry count summaries. */
router.get("/", async (_req, res) => {
  const profiles = await Profile.find().sort({ createdAt: 1 }).lean();
  const counts = await ContentEntry.aggregate([
    {
      $group: {
        _id: "$profileId",
        total: { $sum: 1 },
        ready: { $sum: { $cond: [{ $eq: ["$overallStatus", "ready"] }, 1, 0] } },
        scheduled: { $sum: { $cond: [{ $eq: ["$overallStatus", "scheduled"] }, 1, 0] } },
        published: { $sum: { $cond: [{ $eq: ["$overallStatus", "published"] }, 1, 0] } },
      },
    },
  ]);

  const countMap = new Map(counts.map((c) => [String(c._id), c]));
  const items = profiles.map((p) => ({
    ...sanitizeProfile(p),
    stats: countMap.get(String(p._id)) || { total: 0, ready: 0, scheduled: 0, published: 0 },
  }));

  res.json({ profiles: items });
});

/** Create a new creator profile (YouTube channel + Instagram + Facebook pages). */
router.post("/", async (req, res) => {
  const { name, description, defaultTimezone, autoCleanupPublishedMedia, growthSettings } =
    req.body || {};
  if (!name || !String(name).trim()) {
    res.status(400).json({ error: "Profile name is required." });
    return;
  }

  let slug = toSlug(String(name));
  const existing = await Profile.findOne({ slug });
  if (existing) {
    slug = `${slug}-${Date.now().toString().slice(-4)}`;
  }

  const profile = await Profile.create({
    name: String(name).trim(),
    slug,
    description: String(description || "").trim(),
    defaultTimezone: String(defaultTimezone || "Asia/Kolkata").trim(),
    autoCleanupPublishedMedia: Boolean(autoCleanupPublishedMedia),
    ...(growthSettings ? { growthSettings } : {}),
  });

  res.status(201).json({ profile: sanitizeProfile(profile) });
});

/** Update profile metadata or default platform settings. */
router.patch("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid profile ID." });
    return;
  }
  const profile = await Profile.findById(req.params.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }

  const {
    name,
    description,
    defaultTimezone,
    autoCleanupPublishedMedia,
    defaults,
    growthSettings,
  } = req.body || {};
  if (name !== undefined && String(name).trim()) profile.name = String(name).trim();
  if (description !== undefined) profile.description = String(description);
  if (defaultTimezone !== undefined) profile.defaultTimezone = String(defaultTimezone);
  if (autoCleanupPublishedMedia !== undefined) {
    profile.autoCleanupPublishedMedia = Boolean(autoCleanupPublishedMedia);
  }
  if (growthSettings) {
    Object.assign(profile.growthSettings, growthSettings);
  }
  if (defaults?.youtube) {
    if (defaults.youtube.defaultVisibility) {
      profile.accounts.youtube.defaultVisibility = defaults.youtube.defaultVisibility;
    }
    if (defaults.youtube.defaultCategoryId) {
      profile.accounts.youtube.defaultCategoryId = String(defaults.youtube.defaultCategoryId);
    }
  }
  if (defaults?.instagram?.defaultVisibility) {
    profile.accounts.instagram.defaultVisibility = defaults.instagram.defaultVisibility;
  }
  if (defaults?.facebook?.defaultVisibility) {
    profile.accounts.facebook.defaultVisibility = defaults.facebook.defaultVisibility;
  }

  await profile.save();
  res.json({ profile: sanitizeProfile(profile) });
});

/** Connect or update Facebook Page & Instagram Professional credentials manually (token/IDs). */
router.post("/:id/accounts/meta-manual", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid profile ID." });
    return;
  }
  const profile = await Profile.findById(req.params.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }

  const { facebook, instagram } = req.body || {};

  if (facebook?.pageId && facebook?.accessToken) {
    profile.accounts.facebook.connected = true;
    profile.accounts.facebook.pageId = String(facebook.pageId).trim();
    profile.accounts.facebook.pageName = String(facebook.pageName || facebook.pageId).trim();
    profile.accounts.facebook.accessToken = encryptSecret(String(facebook.accessToken).trim());
    profile.accounts.facebook.lastCheckedAt = new Date();
    profile.accounts.facebook.lastError = "";
  }

  if (instagram?.igUserId && instagram?.accessToken) {
    profile.accounts.instagram.connected = true;
    profile.accounts.instagram.igUserId = String(instagram.igUserId).trim();
    profile.accounts.instagram.username = String(instagram.username || instagram.igUserId).trim();
    profile.accounts.instagram.linkedPageId = String(instagram.linkedPageId || facebook?.pageId || "").trim();
    profile.accounts.instagram.accessToken = encryptSecret(String(instagram.accessToken).trim());
    profile.accounts.instagram.lastCheckedAt = new Date();
    profile.accounts.instagram.lastError = "";
  }

  await profile.save();
  res.json({ profile: sanitizeProfile(profile) });
});

/** Disconnect a platform account from a profile. */
router.post("/:id/accounts/:platform/disconnect", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid profile ID." });
    return;
  }
  const profile = await Profile.findById(req.params.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }

  const platform = req.params.platform;
  if (platform === "youtube") {
    profile.accounts.youtube.connected = false;
    profile.accounts.youtube.accessToken = "";
    profile.accounts.youtube.refreshToken = "";
    profile.accounts.youtube.channelId = "";
    profile.accounts.youtube.channelTitle = "";
    profile.accounts.youtube.channelHandle = "";
    profile.accounts.youtube.thumbnailUrl = "";
  } else if (platform === "instagram") {
    profile.accounts.instagram.connected = false;
    profile.accounts.instagram.igUserId = "";
    profile.accounts.instagram.username = "";
    profile.accounts.instagram.accessToken = "";
  } else if (platform === "facebook") {
    profile.accounts.facebook.connected = false;
    profile.accounts.facebook.pageId = "";
    profile.accounts.facebook.pageName = "";
    profile.accounts.facebook.accessToken = "";
  } else {
    res.status(400).json({ error: "Invalid platform key." });
    return;
  }

  await profile.save();
  res.json({ profile: sanitizeProfile(profile) });
});

/** Delete a profile along with its entries, logs, and local media directory. */
router.delete("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ error: "Invalid profile ID." });
    return;
  }
  const profile = await Profile.findByIdAndDelete(req.params.id);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }
  await Promise.all([
    ContentEntry.deleteMany({ profileId: profile._id }),
    PublishLog.deleteMany({ profileId: profile._id }),
  ]);
  const dir = getProfileMediaDir(profile._id.toString());
  fs.rmSync(dir, { recursive: true, force: true });
  res.json({ deleted: true });
});

export default router;
