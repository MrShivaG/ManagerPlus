import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { env } from "../config/env.js";

fs.mkdirSync(env.mediaRoot, { recursive: true });

export function getProfileMediaDir(profileId: string): string {
  const safeId = profileId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = path.join(env.mediaRoot, safeId);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Stream uploaded videos/images straight to disk so the 1 GB VPS never buffers media in RAM. */
export const mediaUploadMiddleware = multer({
  storage: multer.diskStorage({
    destination(req, _file, cb) {
      const profileId = (
        req.params.profileId ||
        req.query.profileId ||
        req.body?.profileId ||
        "shared"
      ).toString();
      cb(null, getProfileMediaDir(profileId));
    },
    filename(_req, file, cb) {
      const ext = path.extname(file.originalname).toLowerCase().slice(0, 10);
      const token = crypto.randomBytes(8).toString("hex");
      cb(null, `${Date.now()}-${token}${ext}`);
    },
  }),
  limits: {
    fileSize: env.maxUploadBytes,
  },
  fileFilter(_req, file, cb) {
    const ok = file.mimetype.startsWith("video/") || file.mimetype.startsWith("image/");
    if (!ok) {
      cb(new Error("Only video/* and image/* media files are supported."));
      return;
    }
    cb(null, true);
  },
});

export function resolveMediaFilePath(profileId: string, storedFilename: string): string | null {
  const safeProfile = profileId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeName = path.basename(storedFilename);
  if (!safeProfile || !safeName) return null;
  const full = path.resolve(env.mediaRoot, safeProfile, safeName);
  if (!full.startsWith(path.resolve(env.mediaRoot))) return null;
  return fs.existsSync(full) ? full : null;
}

export function deleteStoredMedia(profileId: string, storedFilename: string): boolean {
  const full = resolveMediaFilePath(profileId, storedFilename);
  if (!full) return false;
  try {
    fs.unlinkSync(full);
    return true;
  } catch {
    return false;
  }
}

export function getMediaStorageStats(): { fileCount: number; totalBytes: number } {
  let fileCount = 0;
  let totalBytes = 0;

  function walk(dir: string) {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(p);
      } else if (entry.isFile()) {
        fileCount += 1;
        totalBytes += fs.statSync(p).size;
      }
    }
  }

  walk(env.mediaRoot);
  return { fileCount, totalBytes };
}
