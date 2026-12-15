import { ContentEntry, computeOverallStatus, type PlatformKey } from "../models/ContentEntry.js";
import { Profile } from "../models/Profile.js";
import { PublishLog } from "../models/PublishLog.js";
import { deleteStoredMedia, resolveMediaFilePath } from "./mediaStorage.js";
import { publishToYouTube } from "./publishers/youtubePublisher.js";
import { publishToFacebook, publishToInstagram } from "./publishers/metaPublisher.js";

/** Execute a single platform publish flow cleanly and persist status, URL, and audit log. */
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

  try {
    let result: { postId: string; postUrl: string };
    if (platform === "youtube") {
      result = await publishToYouTube(profile, entry, mediaAbsPath);
    } else if (platform === "instagram") {
      result = await publishToInstagram(profile, entry, mediaAbsPath);
    } else {
      result = await publishToFacebook(profile, entry, mediaAbsPath);
    }

    target.publishStatus = "published";
    target.postId = result.postId;
    target.postUrl = result.postUrl;
    target.publishedAt = new Date();
    target.lastError = "";
    entry.overallStatus = computeOverallStatus(entry);
    await entry.save();

    await PublishLog.create({
      profileId: profile._id,
      entryId: entry._id,
      contentId: entry.contentId,
      entryTitle: entry.title,
      platform,
      mode,
      status: "success",
      message: `Published with visibility '${target.visibility}'`,
      postUrl: result.postUrl,
    });

    // Optional 30 GB VPS disk saver: remove local video once every enabled platform finishes
    if (profile.autoCleanupPublishedMedia && entry.overallStatus === "published") {
      deleteStoredMedia(entry.profileId.toString(), entry.media.storedFilename);
    }

    return { entry, result };
  } catch (err) {
    const message = (err as Error).message || "Unknown upload error";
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
