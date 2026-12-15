import { Router } from "express";
import mongoose from "mongoose";
import { getDbStatus } from "../config/db.js";
import { env } from "../config/env.js";
import { requireAuth } from "../middleware/authGuard.js";
import { ContentEntry, type PlatformKey } from "../models/ContentEntry.js";
import { Profile, sanitizeProfile } from "../models/Profile.js";
import { PublishLog } from "../models/PublishLog.js";
import { getMediaStorageStats } from "../services/mediaStorage.js";
import { getSchedulerStatus, runSchedulerTick } from "../services/scheduler.js";

const router = Router();

/** System & server resource health (1 GB RAM & 30 GB disk telemetry). */
router.get("/health", (_req, res) => {
  const mem = process.memoryUsage();
  const storage = getMediaStorageStats();
  res.json({
    ok: true,
    db: getDbStatus(),
    scheduler: getSchedulerStatus(),
    credentials: {
      youtubeOAuthConfigured: Boolean(env.google.clientId && env.google.clientSecret),
      metaOAuthConfigured: Boolean(env.meta.appId && env.meta.appSecret),
    },
    resources: {
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
      mediaFiles: storage.fileCount,
      mediaUsedMb: Number((storage.totalBytes / (1024 * 1024)).toFixed(2)),
    },
    publicBackendUrl: env.publicBackendUrl,
  });
});

/** Dashboard KPIs, upcoming scheduled jobs across YT/IG/FB, and recent publish logs. */
router.get("/dashboard", requireAuth, async (req, res) => {
  const profileId = String(req.query.profileId || "").trim();
  const match: Record<string, any> = {};
  if (profileId && mongoose.isValidObjectId(profileId)) {
    match.profileId = new mongoose.Types.ObjectId(profileId);
  }

  const [profiles, statusAgg, mediaReadyCount, upcomingEntries, logs] = await Promise.all([
    Profile.find().sort({ createdAt: 1 }).lean(),
    ContentEntry.aggregate([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      { $group: { _id: "$overallStatus", count: { $sum: 1 } } },
    ]),
    ContentEntry.countDocuments({ ...match, "media.attached": true }),
    ContentEntry.find({
      ...match,
      $or: [
        { "platforms.youtube.publishStatus": "scheduled" },
        { "platforms.instagram.publishStatus": "scheduled" },
        { "platforms.facebook.publishStatus": "scheduled" },
      ],
    })
      .sort({ "platforms.youtube.scheduledAt": 1, "platforms.instagram.scheduledAt": 1, "platforms.facebook.scheduledAt": 1 })
      .limit(50)
      .lean(),
    PublishLog.find(match).sort({ createdAt: -1 }).limit(25).lean(),
  ]);

  const profileMap = new Map(profiles.map((p) => [String(p._id), p]));
  const statusMap = Object.fromEntries(
    statusAgg.map((s) => [String(s._id), Number(s.count) || 0])
  ) as Record<string, number>;
  const totalEntries = Object.values(statusMap).reduce((a, b) => a + b, 0);

  const upcomingJobs: Array<{
    entryId: string;
    contentId: string;
    title: string;
    profileId: string;
    profileName: string;
    platform: PlatformKey;
    scheduledAt: Date;
    visibility: string;
    mediaAttached: boolean;
    mediaKind: string;
  }> = [];

  for (const entry of upcomingEntries) {
    const prof = profileMap.get(String(entry.profileId));
    for (const pk of ["youtube", "instagram", "facebook"] as PlatformKey[]) {
      const target = entry.platforms?.[pk];
      if (target?.enabled && target.publishStatus === "scheduled" && target.scheduledAt) {
        upcomingJobs.push({
          entryId: String(entry._id),
          contentId: entry.contentId,
          title: target.title || entry.title,
          profileId: String(entry.profileId),
          profileName: prof?.name || "Profile",
          platform: pk,
          scheduledAt: target.scheduledAt,
          visibility: target.visibility,
          mediaAttached: Boolean(entry.media?.attached),
          mediaKind: entry.media?.kind || "none",
        });
      }
    }
  }

  upcomingJobs.sort(
    (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
  );

  const mem = process.memoryUsage();
  const storage = getMediaStorageStats();

  res.json({
    profiles: profiles.map(sanitizeProfile),
    kpis: {
      totalProfiles: profiles.length,
      totalEntries,
      mediaReadyCount,
      scheduledEntries: statusMap.scheduled || 0,
      publishedEntries: statusMap.published || 0,
      failedEntries: statusMap.failed || 0,
      upcomingJobCount: upcomingJobs.length,
    },
    upcomingJobs: upcomingJobs.slice(0, 40),
    recentLogs: logs,
    system: {
      scheduler: getSchedulerStatus(),
      rssMb: Math.round(mem.rss / (1024 * 1024)),
      mediaUsedMb: Number((storage.totalBytes / (1024 * 1024)).toFixed(2)),
      mediaFiles: storage.fileCount,
    },
  });
});

/** Trigger one manual scheduler check immediately. */
router.post("/dashboard/run-scheduler", requireAuth, async (_req, res) => {
  const out = await runSchedulerTick();
  res.json({ ...out, scheduler: getSchedulerStatus() });
});

export default router;
