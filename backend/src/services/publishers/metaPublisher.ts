import crypto from "node:crypto";
import fs from "node:fs";
import { openAsBlob } from "node:fs";
import path from "node:path";
import { env } from "../../config/env.js";
import { decryptSecret, encryptSecret } from "../../utils/crypto.js";
import { AdminAccount } from "../../models/AdminAccount.js";
import type { IProfile } from "../../models/Profile.js";
import type { IContentEntry } from "../../models/ContentEntry.js";

const GRAPH_BASE = `https://graph.facebook.com/${env.meta.graphVersion}`;

export interface PendingMetaPage {
  id: string;
  name: string;
  accessToken: string;
  igUserId: string;
  igUsername: string;
}

const pendingMetaSelections = new Map<
  string,
  {
    profileId: string;
    pages: PendingMetaPage[];
    grantedPermissions: string[];
    declinedPermissions: string[];
    fromSavedSession: boolean;
    expiresAt: number;
  }
>();

function prunePendingSelections() {
  const now = Date.now();
  for (const [k, v] of pendingMetaSelections.entries()) {
    if (v.expiresAt < now) pendingMetaSelections.delete(k);
  }
}

export function getPendingMetaSelection(pickId: string) {
  prunePendingSelections();
  return pendingMetaSelections.get(pickId) || null;
}

export function consumePendingMetaSelection(pickId: string) {
  prunePendingSelections();
  const data = pendingMetaSelections.get(pickId) || null;
  if (data) pendingMetaSelections.delete(pickId);
  return data;
}

function buildPublicMediaUrl(entry: IContentEntry): string {
  if (!entry.media.attached || !entry.media.storedFilename) {
    throw new Error("No media file is attached to this content entry.");
  }
  const url = `${env.publicBackendUrl}/api/media/${entry.profileId.toString()}/${encodeURIComponent(
    entry.media.storedFilename
  )}`;
  return url;
}

function assertPublicUrlForMeta(mediaUrl: string) {
  if (/^http:\/\/(localhost|127\.0\.0\.1)/i.test(mediaUrl)) {
    throw new Error(
      `Meta Graph API requires a publicly reachable HTTPS media_url (current PUBLIC_BACKEND_URL is ${env.publicBackendUrl}). Deploy backend with HTTPS or expose via tunnel before calling Meta publish.`
    );
  }
}

/** Generate Meta OAuth URL for Facebook Pages & Instagram Business publishing scopes. */
export function getMetaAuthUrl(profileId: string): string {
  if (!env.meta.appId || !env.meta.appSecret) {
    throw new Error("META_APP_ID and META_APP_SECRET are not configured in backend .env.");
  }
  const params = new URLSearchParams({
    client_id: env.meta.appId,
    redirect_uri: env.meta.redirectUri,
    state: profileId,
    auth_type: "rerequest",
    response_type: "code",
  });
  if (env.meta.loginConfigId) {
    params.set("config_id", env.meta.loginConfigId);
    params.set("override_default_response_type", "true");
  } else {
    params.set(
      "scope",
      [
        "pages_show_list",
        "pages_read_engagement",
        "pages_manage_posts",
        "instagram_basic",
        "instagram_content_publish",
        "business_management",
      ].join(",")
    );
  }
  return `https://www.facebook.com/${env.meta.graphVersion}/dialog/oauth?${params.toString()}`;
}

export async function bindMetaPageToProfile(
  profile: IProfile,
  page: PendingMetaPage,
  target: "both" | "facebook" | "instagram" = "both"
) {
  if (target === "both" || target === "facebook") {
    profile.accounts.facebook.connected = true;
    profile.accounts.facebook.pageId = page.id;
    profile.accounts.facebook.pageName = page.name || page.id;
    profile.accounts.facebook.accessToken = encryptSecret(page.accessToken);
    profile.accounts.facebook.lastCheckedAt = new Date();
    profile.accounts.facebook.lastError = "";
  }

  if ((target === "both" || target === "instagram") && page.igUserId) {
    profile.accounts.instagram.connected = true;
    profile.accounts.instagram.igUserId = page.igUserId;
    profile.accounts.instagram.username = page.igUsername || page.igUserId;
    profile.accounts.instagram.linkedPageId = page.id;
    profile.accounts.instagram.accessToken = encryptSecret(page.accessToken);
    profile.accounts.instagram.lastCheckedAt = new Date();
    profile.accounts.instagram.lastError = "";
  }

  await profile.save();
  return profile;
}

/** Query Page node + /instagram_accounts using the Page's own token so linked IG accounts always resolve. */
async function resolvePageInstagram(
  pageId: string,
  pageToken: string,
  initialIg: { id?: string; username?: string } | undefined
): Promise<{ igUserId: string; igUsername: string }> {
  if (initialIg?.id) {
    return { igUserId: String(initialIg.id), igUsername: String(initialIg.username || initialIg.id) };
  }

  try {
    const pageDetailRes = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(
        pageId
      )}?fields=instagram_business_account{id,username},connected_instagram_account{id,username}&access_token=${encodeURIComponent(
        pageToken
      )}`
    );
    const detail = (await pageDetailRes.json()) as any;
    const found = detail?.instagram_business_account || detail?.connected_instagram_account;
    if (found?.id) {
      return { igUserId: String(found.id), igUsername: String(found.username || found.id) };
    }
  } catch {
    // Fall through to legacy edge check
  }

  try {
    const igListRes = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(
        pageId
      )}/instagram_accounts?fields=id,username&access_token=${encodeURIComponent(pageToken)}`
    );
    const igList = (await igListRes.json()) as any;
    const first = igList?.data?.[0];
    if (first?.id) {
      return { igUserId: String(first.id), igUsername: String(first.username || first.id) };
    }
  } catch {
    // No IG edge
  }

  return { igUserId: "", igUsername: "" };
}

/** Fetch granted permissions, managed Facebook Pages (personal + Business Portfolio), and linked IG accounts. */
async function fetchMetaPagesForUserToken(userToken: string): Promise<{
  pages: PendingMetaPage[];
  grantedPermissions: string[];
  declinedPermissions: string[];
}> {
  let grantedPermissions: string[] = [];
  let declinedPermissions: string[] = [];
  try {
    const permRes = await fetch(
      `${GRAPH_BASE}/me/permissions?access_token=${encodeURIComponent(userToken)}`
    );
    const permJson = (await permRes.json()) as any;
    for (const row of permJson?.data || []) {
      if (row.status === "granted") grantedPermissions.push(String(row.permission));
      else if (row.status === "declined") declinedPermissions.push(String(row.permission));
    }
  } catch {
    // Optional diagnostics
  }

  const rawPagesById = new Map<string, any>();

  // 1) Paginate through /me/accounts (personal & directly managed Pages)
  let nextUrl: string | null =
    `${GRAPH_BASE}/me/accounts?limit=100&fields=id,name,access_token,instagram_business_account{id,username},connected_instagram_account{id,username}&access_token=${encodeURIComponent(
      userToken
    )}`;
  while (nextUrl) {
    const pagesRes = await fetch(nextUrl);
    const pagesJson = (await pagesRes.json()) as any;
    if (!pagesRes.ok) {
      throw new Error(pagesJson?.error?.message || "Failed to read Meta Pages list.");
    }
    for (const p of pagesJson?.data || []) {
      if (p?.id) rawPagesById.set(String(p.id), p);
    }
    nextUrl = pagesJson?.paging?.next || null;
  }

  // 2) Also check Meta Business Portfolios (/me/businesses -> owned_pages & client_pages)
  try {
    const bizRes = await fetch(
      `${GRAPH_BASE}/me/businesses?fields=id,name,owned_pages.limit(100){id,name,access_token,instagram_business_account{id,username},connected_instagram_account{id,username}},client_pages.limit(100){id,name,access_token,instagram_business_account{id,username},connected_instagram_account{id,username}}&access_token=${encodeURIComponent(
        userToken
      )}`
    );
    const bizJson = (await bizRes.json()) as any;
    if (bizRes.ok && Array.isArray(bizJson?.data)) {
      for (const b of bizJson.data) {
        for (const p of [...(b?.owned_pages?.data || []), ...(b?.client_pages?.data || [])]) {
          if (p?.id && !rawPagesById.has(String(p.id))) {
            rawPagesById.set(String(p.id), p);
          }
        }
      }
    }
  } catch {
    // Optional if business_management wasn't granted
  }

  const rawPages = Array.from(rawPagesById.values());
  if (rawPages.length === 0) {
    throw new Error(
      `No Facebook Page returned. Open https://www.facebook.com/settings?tab=business_tools (or click "Edit previous settings" in Facebook Login) and check all your Pages + Instagram accounts. Granted: [${grantedPermissions.join(", ") || "none"}].`
    );
  }

  const mapped: PendingMetaPage[] = await Promise.all(
    rawPages.map(async (p) => {
      const pageToken = String(p.access_token || userToken);
      const initialIg = p.instagram_business_account || p.connected_instagram_account;
      const { igUserId, igUsername } = await resolvePageInstagram(String(p.id), pageToken, initialIg);
      return {
        id: String(p.id),
        name: String(p.name || p.id),
        accessToken: pageToken,
        igUserId,
        igUsername,
      };
    })
  );

  return { pages: mapped, grantedPermissions, declinedPermissions };
}

/** Reuse the admin's saved 60-day Meta User Token to list Pages without redirecting to Facebook Login. */
export async function prepareMetaSelectionFromSavedToken(
  profileId: string
): Promise<{ available: true; pickId: string } | { available: false }> {
  const admin = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });
  if (!admin?.metaUserAccessToken) {
    return { available: false };
  }
  if (admin.metaUserTokenExpiresAt && admin.metaUserTokenExpiresAt.getTime() <= Date.now()) {
    admin.metaUserAccessToken = "";
    admin.metaUserTokenExpiresAt = null;
    await admin.save();
    return { available: false };
  }

  let userToken = "";
  try {
    userToken = decryptSecret(admin.metaUserAccessToken);
  } catch {
    return { available: false };
  }
  if (!userToken) return { available: false };

  try {
    const { pages, grantedPermissions, declinedPermissions } = await fetchMetaPagesForUserToken(userToken);
    const pickId = crypto.randomBytes(12).toString("hex");
    pendingMetaSelections.set(pickId, {
      profileId,
      pages,
      grantedPermissions,
      declinedPermissions,
      fromSavedSession: true,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    return { available: true, pickId };
  } catch {
    // Saved token was revoked or expired on Meta's side; clear it so user gets a clean OAuth login
    admin.metaUserAccessToken = "";
    admin.metaUserTokenExpiresAt = null;
    await admin.save();
    return { available: false };
  }
}

/** Exchange Meta OAuth code for long-lived token, save user session, and open interactive Page + IG selection. */
export async function handleMetaCallback(
  code: string,
  profile: IProfile
): Promise<{ status: "connected" | "pick"; pickId?: string }> {
  if (!env.meta.appId || !env.meta.appSecret) {
    throw new Error("META_APP_ID and META_APP_SECRET are not configured in backend .env.");
  }
  const tokenParams = new URLSearchParams({
    client_id: env.meta.appId,
    redirect_uri: env.meta.redirectUri,
    client_secret: env.meta.appSecret,
    code,
  });
  const tokenRes = await fetch(`${GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`);
  const tokenJson = (await tokenRes.json()) as any;
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson?.error?.message || "Failed to exchange Meta OAuth code.");
  }

  // Upgrade short-lived user token to 60-day user token so returned Page tokens stay long-lived
  let userToken = tokenJson.access_token as string;
  let expiresInSec = typeof tokenJson.expires_in === "number" ? tokenJson.expires_in : 2 * 60 * 60;
  try {
    const longParams = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: env.meta.appId,
      client_secret: env.meta.appSecret,
      fb_exchange_token: userToken,
    });
    const longRes = await fetch(`${GRAPH_BASE}/oauth/access_token?${longParams.toString()}`);
    const longJson = (await longRes.json()) as any;
    if (longRes.ok && longJson.access_token) {
      userToken = longJson.access_token;
      expiresInSec = typeof longJson.expires_in === "number" ? longJson.expires_in : 60 * 24 * 60 * 60;
    }
  } catch {
    // Fall back to short-lived token cleanly
  }

  // Persist encrypted Meta User Access Token on AdminAccount so extra profiles reuse Pages without re-login
  try {
    await AdminAccount.updateOne(
      { singletonKey: "SINGLE_ADMIN" },
      {
        $set: {
          metaUserAccessToken: encryptSecret(userToken),
          metaUserTokenExpiresAt: new Date(Date.now() + expiresInSec * 1000),
          metaUserUpdatedAt: new Date(),
        },
      }
    );
  } catch (err) {
    console.warn("[meta] Failed to persist Meta user token on AdminAccount:", (err as Error).message);
  }

  const { pages: mapped, grantedPermissions, declinedPermissions } = await fetchMetaPagesForUserToken(userToken);

  // Always let user review & confirm exact Page + IG binding (never blindly attach a random Page)
  const pickId = crypto.randomBytes(12).toString("hex");
  pendingMetaSelections.set(pickId, {
    profileId: profile._id.toString(),
    pages: mapped,
    grantedPermissions,
    declinedPermissions,
    fromSavedSession: false,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });
  return { status: "pick", pickId };
}

/** Publish a video/reel or image to Instagram Business via Resumable Binary Upload (works locally & on VPS). */
export async function publishToInstagram(
  profile: IProfile,
  entry: IContentEntry,
  mediaAbsPath: string
): Promise<{ postId: string; postUrl: string }> {
  const ig = profile.accounts.instagram;
  if (!ig.connected || !ig.igUserId || !ig.accessToken) {
    throw new Error("Instagram account is not connected on this profile.");
  }

  const token = decryptSecret(ig.accessToken);
  const target = entry.platforms.instagram;
  const igTags = (target.tags?.length ? target.tags : entry.tags || []).slice(0, 30);
  const tagText = igTags.length
    ? "\n\n" +
      igTags
        .map((t) => `#${t.replace(/[^a-zA-Z0-9_]/g, "")}`)
        .filter((h) => h.length > 1)
        .join(" ")
    : "";
  const rawTitle = (target.title || entry.title || "").trim();
  const rawDesc = (target.description || entry.description || "").trim();
  const bodyText =
    rawDesc && rawTitle && !rawDesc.toLowerCase().startsWith(rawTitle.toLowerCase())
      ? `${rawTitle}\n\n${rawDesc}`
      : rawDesc || rawTitle;
  const fullCaption = `${bodyText}${tagText}`.trim();
  // Instagram Graph API enforces a 2,200-character cap on captions
  const caption = fullCaption.length > 2200 ? `${fullCaption.slice(0, 2197)}...` : fullCaption;

  let creationId = "";

  if (entry.media.kind === "video") {
    // 1. Initialize Resumable Reels Container (works directly from localhost without public HTTPS media_url)
    const initParams = new URLSearchParams({
      access_token: token,
      media_type: "REELS",
      upload_type: "resumable",
      caption,
    });
    if (target.shareToFeed !== undefined) {
      initParams.set("share_to_feed", target.shareToFeed ? "true" : "false");
    }

    const initRes = await fetch(`${GRAPH_BASE}/${ig.igUserId}/media`, {
      method: "POST",
      body: initParams,
    });
    const initJson = (await initRes.json()) as any;
    if (!initRes.ok || !initJson.id) {
      throw new Error(initJson?.error?.message || "Instagram resumable container init failed.");
    }

    creationId = String(initJson.id);
    const uploadUri = String(
      initJson.uri || `https://rupload.facebook.com/ig-api-upload/${env.meta.graphVersion}/${creationId}`
    );

    // 2. Stream binary video file directly to Meta's rupload host
    const fileSize = fs.statSync(mediaAbsPath).size;
    const videoBlob = await openAsBlob(mediaAbsPath, {
      type: entry.media.mimeType || "video/mp4",
    });

    const uploadRes = await fetch(uploadUri, {
      method: "POST",
      headers: {
        Authorization: `OAuth ${token}`,
        offset: "0",
        file_size: String(fileSize),
        "Content-Type": "application/octet-stream",
      },
      body: videoBlob,
    });
    const uploadJson = (await uploadRes.json()) as any;
    if (!uploadRes.ok || uploadJson.success === false) {
      throw new Error(
        uploadJson?.debug_info?.message ||
          uploadJson?.error?.message ||
          "Instagram binary video upload to rupload failed."
      );
    }
  } else {
    const mediaUrl = buildPublicMediaUrl(entry);
    assertPublicUrlForMeta(mediaUrl);
    const imgParams = new URLSearchParams({
      access_token: token,
      caption,
      image_url: mediaUrl,
    });
    const containerRes = await fetch(`${GRAPH_BASE}/${ig.igUserId}/media`, {
      method: "POST",
      body: imgParams,
    });
    const containerJson = (await containerRes.json()) as any;
    if (!containerRes.ok || !containerJson.id) {
      throw new Error(containerJson?.error?.message || "Instagram image container creation failed.");
    }
    creationId = String(containerJson.id);
  }

  // Poll container processing for video reels (up to ~90s)
  for (let i = 0; i < 30; i += 1) {
    if (entry.media.kind === "image") break;
    const statusRes = await fetch(
      `${GRAPH_BASE}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    );
    const statusJson = (await statusRes.json()) as any;
    if (statusJson.status_code === "FINISHED") break;
    if (statusJson.status_code === "ERROR") {
      throw new Error(statusJson.status || "Instagram container processing failed.");
    }
    await new Promise((r) => setTimeout(r, 3000));
  }

  const pubParams = new URLSearchParams({ access_token: token, creation_id: creationId });
  const pubRes = await fetch(`${GRAPH_BASE}/${ig.igUserId}/media_publish`, {
    method: "POST",
    body: pubParams,
  });
  const pubJson = (await pubRes.json()) as any;
  if (!pubRes.ok || !pubJson.id) {
    throw new Error(pubJson?.error?.message || "Instagram media_publish failed.");
  }

  const permRes = await fetch(
    `${GRAPH_BASE}/${pubJson.id}?fields=permalink&access_token=${encodeURIComponent(token)}`
  );
  const permJson = (await permRes.json()) as any;

  if (target.firstComment?.trim()) {
    try {
      await fetch(`${GRAPH_BASE}/${pubJson.id}/comments`, {
        method: "POST",
        body: new URLSearchParams({ access_token: token, message: target.firstComment.trim() }),
      });
    } catch {
      // Optional first comment
    }
  }

  return {
    postId: pubJson.id,
    postUrl: permJson?.permalink || `https://www.instagram.com/${ig.username || ""}`,
  };
}

/** Publish a video/reel or photo to a Facebook Page via direct multipart binary upload (works locally & on VPS). */
export async function publishToFacebook(
  profile: IProfile,
  entry: IContentEntry,
  mediaAbsPath: string
): Promise<{ postId: string; postUrl: string }> {
  const fb = profile.accounts.facebook;
  if (!fb.connected || !fb.pageId || !fb.accessToken) {
    throw new Error("Facebook Page is not connected on this profile.");
  }

  const token = decryptSecret(fb.accessToken);
  const target = entry.platforms.facebook;
  const isDraft = target.visibility === "draft";
  const isVideo = entry.media.kind === "video";
  const mime = entry.media.mimeType || (isVideo ? "video/mp4" : "image/jpeg");
  const filename = entry.media.originalName || path.basename(mediaAbsPath);

  const fileBlob = await openAsBlob(mediaAbsPath, { type: mime });
  const form = new FormData();
  form.append("access_token", token);
  form.append("published", isDraft ? "false" : "true");

  if (isVideo) {
    form.append("title", target.title || entry.title);
    form.append("description", target.description || entry.description);
    form.append("source", fileBlob, filename);
  } else {
    form.append(
      "caption",
      `${target.title || entry.title}\n\n${target.description || entry.description}`.trim()
    );
    form.append("source", fileBlob, filename);
  }

  const host = isVideo ? `https://graph-video.facebook.com/${env.meta.graphVersion}` : GRAPH_BASE;
  const endpoint = isVideo ? "videos" : "photos";

  const res = await fetch(`${host}/${fb.pageId}/${endpoint}`, {
    method: "POST",
    body: form,
  });
  const json = (await res.json()) as any;
  if (!res.ok || !json.id) {
    throw new Error(json?.error?.message || "Facebook Page publish request failed.");
  }

  if (target.firstComment?.trim()) {
    try {
      await fetch(`${GRAPH_BASE}/${json.id}/comments`, {
        method: "POST",
        body: new URLSearchParams({ access_token: token, message: target.firstComment.trim() }),
      });
    } catch {
      // Optional first comment
    }
  }

  return {
    postId: json.id,
    postUrl: `https://www.facebook.com/${json.id}`,
  };
}
