import cron from "node-cron";
import { getDbStatus } from "../config/db.js";
import { ContentEntry, computeOverallStatus, type PlatformKey } from "../models/ContentEntry.js";
import { PublishLog } from "../models/PublishLog.js";
import { executePlatformPublish } from "./publishOrchestrator.js";

let isTickRunning = false;
let lastTickAt: Date | null = null;
let lastTickSummary = "Idle";

const PLATFORMS: PlatformKey[] = ["youtube", "instagram", "facebook"];

/** Run one sequential scheduler pass (single-flight to stay safely under 1 GB VPS RAM). */
export async function runSchedulerTick(): Promise<{ processed: number }> {
  if (isTickRunning || !getDbStatus().connected) {
    return { processed: 0 };
  }

  isTickRunning = true;
  lastTickAt = new Date();
  let processed = 0;

  try {
    const now = new Date();
    const dueQuery = {
      $or: [
        {
          "platforms.youtube.enabled": true,
          "platforms.youtube.publishStatus": "scheduled",
          "platforms.youtube.scheduledAt": { $lte: now },
        },
        {
          "platforms.instagram.enabled": true,
          "platforms.instagram.publishStatus": "scheduled",
          "platforms.instagram.scheduledAt": { $lte: now },
        },
        {
          "platforms.facebook.enabled": true,
          "platforms.facebook.publishStatus": "scheduled",
          "platforms.facebook.scheduledAt": { $lte: now },
        },
      ],
    };

    const dueEntries = await ContentEntry.find(dueQuery)
      .sort({
        "platforms.youtube.scheduledAt": 1,
        "platforms.instagram.scheduledAt": 1,
        "platforms.facebook.scheduledAt": 1,
      })
      .limit(10);

    for (const entry of dueEntries) {
      if (!entry.media?.attached) {
        let updated = false;
        for (const platform of PLATFORMS) {
          const t = entry.platforms[platform];
          if (t.enabled && t.publishStatus === "scheduled" && t.scheduledAt && t.scheduledAt <= now) {
            t.publishStatus = "failed";
            t.lastError = "Scheduled time arrived with no video or image attached.";
            updated = true;
            await PublishLog.create({
              profileId: entry.profileId,
              entryId: entry._id,
              contentId: entry.contentId,
              entryTitle: entry.title,
              platform,
              mode: "scheduled",
              status: "failed",
              message: t.lastError,
              postUrl: "",
            });
          }
        }
        if (updated) {
          entry.overallStatus = computeOverallStatus(entry);
          await entry.save();
        }
        continue;
      }

      for (const platform of PLATFORMS) {
        const target = entry.platforms[platform];
        if (
          target.enabled &&
          target.publishStatus === "scheduled" &&
          target.scheduledAt &&
          target.scheduledAt <= now
        ) {
          processed += 1;
          try {
            await executePlatformPublish(entry._id.toString(), platform, "scheduled");
          } catch (err) {
            console.error(
              `[scheduler] Failed ${platform} for ${entry.contentId || entry._id}:`,
              (err as Error).message
            );
          }
        }
      }
    }

    lastTickSummary = processed > 0 ? `Processed ${processed} due upload(s)` : "No due uploads";
    return { processed };
  } catch (err) {
    lastTickSummary = `Transient DB/scheduler error: ${(err as Error).message}`;
    console.warn("[scheduler] Tick error (will retry next cycle):", (err as Error).message);
    return { processed };
  } finally {
    isTickRunning = false;
  }
}

export async function startScheduler() {
  if (getDbStatus().connected) {
    try {
      await ContentEntry.updateMany(
        { "platforms.youtube.publishStatus": "uploading" },
        { $set: { "platforms.youtube.publishStatus": "scheduled" } }
      );
      await ContentEntry.updateMany(
        { "platforms.instagram.publishStatus": "uploading" },
        { $set: { "platforms.instagram.publishStatus": "scheduled" } }
      );
      await ContentEntry.updateMany(
        { "platforms.facebook.publishStatus": "uploading" },
        { $set: { "platforms.facebook.publishStatus": "scheduled" } }
      );
    } catch (err) {
      console.warn("[scheduler] Startup recovery check skipped:", (err as Error).message);
    }
  }
  // Check every 15 seconds so scheduled uploads trigger accurately at the scheduled minute
  cron.schedule("*/15 * * * * *", () => {
    void runSchedulerTick();
  });
  console.log("[scheduler] Background upload scheduler started (every 15s).");
}

export function getSchedulerStatus() {
  return {
    isTickRunning,
    lastTickAt,
    lastTickSummary,
  };
}
