import { Router } from "express";
import { env } from "../config/env.js";
import { Profile, sanitizeProfile } from "../models/Profile.js";
import { getYouTubeAuthUrl, handleYouTubeCallback } from "../services/publishers/youtubePublisher.js";
import {
  bindMetaPageToProfile,
  consumePendingMetaSelection,
  getMetaAuthUrl,
  getPendingMetaSelection,
  handleMetaCallback,
  prepareMetaSelectionFromSavedToken,
} from "../services/publishers/metaPublisher.js";
import { requireAuth } from "../middleware/authGuard.js";

const router = Router();

/** Return OAuth consent URL for connecting a YouTube channel to a profile. */
router.get("/youtube/start", requireAuth, async (req, res) => {
  const profileId = String(req.query.profileId || "");
  const profile = profileId ? await Profile.findById(profileId) : null;
  if (!profile) {
    res.status(404).json({ error: "Valid profileId query parameter is required." });
    return;
  }
  try {
    const authUrl = getYouTubeAuthUrl(profile._id.toString());
    res.json({ authUrl });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Google OAuth 2.0 callback for YouTube channel linking. */
router.get("/youtube/callback", async (req, res) => {
  const code = String(req.query.code || "");
  const profileId = String(req.query.state || "");
  const errParam = req.query.error ? String(req.query.error) : "";
  const frontendBase = env.frontendOrigins[0] || "http://localhost:5173";

  if (errParam || !code || !profileId) {
    res.redirect(`${frontendBase}?oauthError=${encodeURIComponent(errParam || "Missing OAuth code or state")}`);
    return;
  }

  try {
    const profile = await Profile.findById(profileId);
    if (!profile) throw new Error("Profile not found.");
    await handleYouTubeCallback(code, profile);
    res.redirect(`${frontendBase}?connected=youtube&profileId=${encodeURIComponent(profileId)}`);
  } catch (err) {
    res.redirect(`${frontendBase}?oauthError=${encodeURIComponent((err as Error).message)}`);
  }
});

/** Return saved Meta Page picker session if available, or OAuth consent URL when force=1 / no session. */
router.get("/meta/start", requireAuth, async (req, res) => {
  const profileId = String(req.query.profileId || "");
  const force = req.query.force === "1" || req.query.force === "true";
  const profile = profileId ? await Profile.findById(profileId) : null;
  if (!profile) {
    res.status(404).json({ error: "Valid profileId query parameter is required." });
    return;
  }
  try {
    if (!force) {
      const reused = await prepareMetaSelectionFromSavedToken(profile._id.toString());
      if (reused.available) {
        res.json({ pickId: reused.pickId, reusedSession: true });
        return;
      }
    }
    const authUrl = getMetaAuthUrl(profile._id.toString());
    res.json({ authUrl });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

/** Meta Graph OAuth 2.0 callback. */
router.get("/meta/callback", async (req, res) => {
  const code = String(req.query.code || "");
  const profileId = String(req.query.state || "");
  const errDesc = req.query.error_description
    ? String(req.query.error_description)
    : req.query.error_reason
      ? String(req.query.error_reason)
      : req.query.error
        ? String(req.query.error)
        : "";
  const frontendBase = env.frontendOrigins[0] || "http://localhost:5173";

  if (errDesc || !code || !profileId) {
    res.redirect(
      `${frontendBase}?oauthError=${encodeURIComponent(errDesc || "Missing Meta OAuth code or state")}`
    );
    return;
  }

  try {
    const profile = await Profile.findById(profileId);
    if (!profile) throw new Error("Profile not found.");
    const outcome = await handleMetaCallback(code, profile);
    if (outcome.status === "pick" && outcome.pickId) {
      res.redirect(
        `${frontendBase}?metaPick=${encodeURIComponent(outcome.pickId)}&profileId=${encodeURIComponent(
          profileId
        )}`
      );
      return;
    }
    res.redirect(`${frontendBase}?connected=meta&profileId=${encodeURIComponent(profileId)}`);
  } catch (err) {
    res.redirect(`${frontendBase}?oauthError=${encodeURIComponent((err as Error).message)}`);
  }
});

/** Fetch available Facebook Pages + linked IG accounts from a multi-page OAuth callback. */
router.get("/meta/pending/:pickId", requireAuth, (req, res) => {
  const pending = getPendingMetaSelection(String(req.params.pickId || ""));
  if (!pending) {
    res.status(404).json({ error: "Meta page selection session expired. Please reconnect." });
    return;
  }
  res.json({
    profileId: pending.profileId,
    fromSavedSession: Boolean(pending.fromSavedSession),
    grantedPermissions: pending.grantedPermissions,
    declinedPermissions: pending.declinedPermissions,
    pages: pending.pages.map((p) => ({
      id: p.id,
      name: p.name,
      igUserId: p.igUserId,
      igUsername: p.igUsername,
    })),
  });
});

/** Bind the user's chosen Facebook Page & linked IG account to the target Profile. */
router.post("/meta/select", requireAuth, async (req, res) => {
  const { pickId, pageId, target = "both", manualIgUserId, manualIgUsername } = req.body || {};
  const pending = consumePendingMetaSelection(String(pickId || ""));
  if (!pending) {
    res.status(404).json({ error: "Meta page selection session expired. Please reconnect." });
    return;
  }
  const chosen = pending.pages.find((p) => p.id === String(pageId || ""));
  if (!chosen) {
    res.status(400).json({ error: "Selected Facebook Page not found in OAuth session." });
    return;
  }
  const profile = await Profile.findById(pending.profileId);
  if (!profile) {
    res.status(404).json({ error: "Profile not found." });
    return;
  }
  const finalPage = {
    ...chosen,
    igUserId: String(manualIgUserId || chosen.igUserId || "").trim(),
    igUsername: String(manualIgUsername || chosen.igUsername || "").trim(),
  };
  await bindMetaPageToProfile(profile, finalPage, target);
  res.json({ profile: sanitizeProfile(profile) });
});

export default router;
