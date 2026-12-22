import { ContentEntry, computeOverallStatus, type PlatformKey } from "../models/ContentEntry.js";
import { Profile, type IProfile } from "../models/Profile.js";
import { PublishLog } from "../models/PublishLog.js";
import { type IContentEntry } from "../models/ContentEntry.js";
import { deleteStoredMedia, resolveMediaFilePath } from "./mediaStorage.js";
import { publishToYouTube } from "./publishers/youtubePublisher.js";
import { publishToFacebook, publishToInstagram } from "./publishers/metaPublisher.js";

const RETRY_DELAYS_MS = [5000, 10000];

const PERMANENT_ERROR_PATTERNS = [
  /invalid_grant/i,
  /not connected/i,
  /is disabled/i,
  /attach a video/i,
  /no media file/i,
  /not found/i,
  /requires a video file/i,
  /publicly reachable https/i,
  /error validating access token/i,
  /permissions error/i,
  /unsupported post request/i,
];

function isPermanentPublishError(message: string): boolean {
  return PERMANENT_ERROR_PATTERNS.some((re) => re.test(message));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function publishOnce(
  platform: PlatformKey,
  profile: IProfile,
  entry: IContentEntry,
  mediaAbsPath: string
): Promise<{ postId: string; postUrl: string }> {
  if (platform === "youtube") {
    return publishToYouTube(profile, entry, mediaAbsPath);
  }
  if (platform === "instagram") {
    return publishToInstagram(profile, entry, mediaAbsPath);
  }
  return publishToFacebook(profile, entry, mediaAbsPath);
}

/** Execute a single platform publish flow with automatic transient retries and persist status, URL, and audit log. */
export async function executePlatformPublish(
  entryId: string,
  platform: PlatformKey,
  mode: "manual" | "scheduled"
) {
  const entry = await ContentEntry.findById(entryId);
  if (!entry) throw new Error("Content entry not found.");

  const profile = await Profile.findById(entry.profileId);
  if (!profile) throw new Error("Parent profile not found.");

  const target = entry.platforms[platform];
  if (!target.enabled) {
    throw new Error(`Platform '${platform}' is disabled on this content entry.`);
  }
  if (!entry.media?.attached || !entry.media.storedFilename) {
    throw new Error("Attach a video or image file before uploading.");
  }

  const mediaAbsPath = resolveMediaFilePath(
    entry.profileId.toString(),
    entry.media.storedFilename
  );
  if (!mediaAbsPath) {
    throw new Error("Attached media file was not found on server storage.");
  }

  target.publishStatus = "uploading";
  target.lastError = "";
  entry.overallStatus = computeOverallStatus(entry);
  await entry.save();

  let attempt = 0;
  const maxAttempts = 1 + RETRY_DELAYS_MS.length;

  try {
    let result: { postId: string; postUrl: string } | null = null;
    while (attempt < maxAttempts) {
      attempt += 1;
      try {
        result = await publishOnce(platform, profile, entry, mediaAbsPath);
        break;
      } catch (attemptErr) {
        const msg = (attemptErr as Error).message || "Unknown upload error";
        const delayMs = RETRY_DELAYS_MS[attempt - 1];
        if (!delayMs || isPermanentPublishError(msg)) {
          throw attemptErr;
        }
        console.warn(
          `[publish] ${platform} failed for ${entry.contentId || entryId} (attempt ${attempt}/${maxAttempts}): ${msg}. Retrying in ${delayMs / 1000}s...`
        );
        await sleep(delayMs);
      }
    }

    if (!result) {
      throw new Error("Upload failed after retries.");
    }

    target.publishStatus = "published";
    target.postId = result.postId;
    target.postUrl = result.postUrl;
    target.publishedAt = new Date();
    target.lastError = "";
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();

    const retryNote = attempt > 1 ? ` (succeeded on attempt ${attempt})` : "";
    await PublishLog.create({
      profileId: profile._id,
      entryId: entry._id,
      contentId: entry.contentId,
      entryTitle: entry.title,
      platform,
      mode,
      status: "success",
      message: `Published with visibility '${target.visibility}'${retryNote}`,
      postUrl: result.postUrl,
    });

    // Optional 30 GB VPS disk saver: remove local video once every enabled platform finishes
    if (profile.autoCleanupPublishedMedia && entry.overallStatus === "published") {
      deleteStoredMedia(entry.profileId.toString(), entry.media.storedFilename);
    }

    return { entry, result };
  } catch (err) {
    const rawMsg = (err as Error).message || "Unknown upload error";
    const message = attempt > 1 ? `${rawMsg} (failed after ${attempt} attempts)` : rawMsg;
    target.publishStatus = "failed";
    target.lastError = message;
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();

    await PublishLog.create({
      profileId: profile._id,
      entryId: entry._id,
      contentId: entry.contentId,
      entryTitle: entry.title,
      platform,
      mode,
      status: "failed",
      message,
      postUrl: "",
    });

    throw err;
  }
}
