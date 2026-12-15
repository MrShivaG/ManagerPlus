import fs from "node:fs";
import { OAuth2Client } from "google-auth-library";
import { youtube as createYouTubeClient } from "@googleapis/youtube";
import { env } from "../../config/env.js";
import { decryptSecret, encryptSecret } from "../../utils/crypto.js";
import type { IProfile } from "../../models/Profile.js";
import type { IContentEntry } from "../../models/ContentEntry.js";

const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube",
];

function buildOAuthClient() {
  if (!env.google.clientId || !env.google.clientSecret) {
    throw new Error(
      "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured in backend .env."
    );
  }
  return new OAuth2Client(
    env.google.clientId,
    env.google.clientSecret,
    env.google.redirectUri
  );
}

/** Generate Google OAuth2 consent URL scoped to YouTube Data API v3 upload & channel info. */
export function getYouTubeAuthUrl(profileId: string): string {
  const oauth2 = buildOAuthClient();
  return oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: YOUTUBE_SCOPES,
    state: profileId,
  });
}

/** Exchange OAuth authorization code and store encrypted channel credentials on the Profile. */
export async function handleYouTubeCallback(code: string, profile: IProfile) {
  const oauth2 = buildOAuthClient();
  const { tokens } = await oauth2.getToken(code);
  oauth2.setCredentials(tokens);

  const yt = createYouTubeClient({ version: "v3", auth: oauth2 });
  const channelResp = await yt.channels.list({
    part: ["snippet"],
    mine: true,
  });

  const ch = channelResp.data.items?.[0];
  if (!ch) {
    throw new Error("No YouTube channel found for the authorized Google account.");
  }

  profile.accounts.youtube.connected = true;
  profile.accounts.youtube.channelId = ch.id || "";
  profile.accounts.youtube.channelTitle = ch.snippet?.title || "Connected Channel";
  profile.accounts.youtube.channelHandle = ch.snippet?.customUrl || "";
  profile.accounts.youtube.thumbnailUrl = ch.snippet?.thumbnails?.default?.url || "";
  if (tokens.access_token) {
    profile.accounts.youtube.accessToken = encryptSecret(tokens.access_token);
  }
  if (tokens.refresh_token) {
    profile.accounts.youtube.refreshToken = encryptSecret(tokens.refresh_token);
  }
  profile.accounts.youtube.tokenExpiry = tokens.expiry_date ? new Date(tokens.expiry_date) : null;
  profile.accounts.youtube.lastCheckedAt = new Date();
  profile.accounts.youtube.lastError = "";

  await profile.save();
  return profile;
}

/** Upload an entry's attached video file to YouTube via resumable disk streaming. */
export async function publishToYouTube(
  profile: IProfile,
  entry: IContentEntry,
  mediaAbsPath: string
): Promise<{ postId: string; postUrl: string }> {
  const ytAccount = profile.accounts.youtube;
  if (!ytAccount.connected || (!ytAccount.refreshToken && !ytAccount.accessToken)) {
    throw new Error("YouTube channel is not connected on this profile.");
  }
  if (entry.media.kind !== "video") {
    throw new Error("YouTube uploads require a video file attachment.");
  }

  const oauth2 = buildOAuthClient();
  oauth2.setCredentials({
    access_token: decryptSecret(ytAccount.accessToken),
    refresh_token: decryptSecret(ytAccount.refreshToken),
    expiry_date: ytAccount.tokenExpiry ? ytAccount.tokenExpiry.getTime() : undefined,
  });

  const ytTarget = entry.platforms.youtube;
  const privacyStatus = (["public", "unlisted", "private"].includes(ytTarget.visibility)
    ? ytTarget.visibility
    : ytAccount.defaultVisibility) as "public" | "unlisted" | "private";

  const yt = createYouTubeClient({ version: "v3", auth: oauth2 });
  const rawTitle = (ytTarget.title || entry.title).trim();
  const title = rawTitle.length > 100 ? `${rawTitle.slice(0, 97)}...` : rawTitle;
  const gs = profile.growthSettings;
  const baseDesc = ytTarget.description || entry.description;
  const fullDesc =
    gs?.defaultHashtags && !baseDesc.includes(gs.defaultHashtags)
      ? `${baseDesc}\n\n${gs.defaultHashtags}`.trim()
      : baseDesc;
  const language = ytTarget.language || gs?.defaultLanguage || "hi";

  const insertResp = await yt.videos.insert({
    part: ["snippet", "status"],
    notifySubscribers: ytTarget.notifySubscribers ?? gs?.notifySubscribers ?? true,
    requestBody: {
      snippet: {
        title,
        description: fullDesc,
        tags: (ytTarget.tags.length ? ytTarget.tags : entry.tags).slice(0, 25),
        categoryId: ytTarget.categoryId || gs?.defaultCategoryId || ytAccount.defaultCategoryId || "27",
        defaultLanguage: language,
        defaultAudioLanguage: language,
      },
      status: {
        privacyStatus,
        selfDeclaredMadeForKids: ytTarget.madeForKids ?? gs?.madeForKids ?? false,
        license: ytTarget.license || "youtube",
        embeddable: ytTarget.embeddable ?? true,
        containsSyntheticMedia:
          ytTarget.containsSyntheticMedia ?? gs?.containsSyntheticMedia ?? false,
      } as any,
    },
    media: {
      body: fs.createReadStream(mediaAbsPath),
    },
  });

  // Auto-add uploaded video into target YouTube playlist if configured
  const playlistId = (ytTarget.playlistId || gs?.defaultPlaylistId || "").trim();
  if (insertResp.data.id && playlistId) {
    try {
      await yt.playlistItems.insert({
        part: ["snippet"],
        requestBody: {
          snippet: {
            playlistId,
            resourceId: { kind: "youtube#video", videoId: insertResp.data.id },
          },
        },
      });
    } catch (plErr) {
      console.warn("[youtube] Playlist insert skipped:", (plErr as Error).message);
    }
  }

  // Persist refreshed access token if google-auth-library refreshed it automatically
  if (oauth2.credentials.access_token) {
    ytAccount.accessToken = encryptSecret(oauth2.credentials.access_token);
    ytAccount.tokenExpiry = oauth2.credentials.expiry_date
      ? new Date(oauth2.credentials.expiry_date)
      : ytAccount.tokenExpiry;
    ytAccount.lastCheckedAt = new Date();
    ytAccount.lastError = "";
    await profile.save();
  }

  const videoId = insertResp.data.id || "";
  if (!videoId) {
    throw new Error("YouTube API returned success without a video ID.");
  }
  const postUrl =
    ytTarget.mediaType === "short"
      ? `https://youtube.com/shorts/${videoId}`
      : `https://www.youtube.com/watch?v=${videoId}`;

  return { postId: videoId, postUrl };
}
