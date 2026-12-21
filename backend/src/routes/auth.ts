import crypto from "node:crypto";
import { Router } from "express";
import { AdminAccount } from "../models/AdminAccount.js";
import { getDbStatus } from "../config/db.js";
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from "../services/authService.js";
import { requireAuth, type AuthenticatedRequest } from "../middleware/authGuard.js";

const router = Router();

// Simple in-memory brute-force limiter (max 5 failed attempts per 15 min per IP)
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const failedByIp = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: { ip?: string; headers?: Record<string, any> }): string {
  const raw = req.headers?.["cf-connecting-ip"] || req.headers?.["x-forwarded-for"] || req.ip || "local";
  return String(raw).split(",")[0].trim() || "local";
}

function checkRateLimit(ip: string): { blocked: boolean; retrySec: number } {
  const rec = failedByIp.get(ip);
  if (!rec) return { blocked: false, retrySec: 0 };
  if (Date.now() > rec.resetAt) {
    failedByIp.delete(ip);
    return { blocked: false, retrySec: 0 };
  }
  if (rec.count >= MAX_ATTEMPTS) {
    return { blocked: true, retrySec: Math.ceil((rec.resetAt - Date.now()) / 1000) };
  }
  return { blocked: false, retrySec: 0 };
}

function recordFailure(ip: string) {
  const cur = failedByIp.get(ip);
  if (!cur || Date.now() > cur.resetAt) {
    failedByIp.set(ip, { count: 1, resetAt: Date.now() + WINDOW_MS });
  } else {
    cur.count += 1;
  }
}

/** Check whether first-time admin creation is needed or current token is valid. */
router.get("/status", async (req, res) => {
  if (!getDbStatus().connected) {
    res.status(503).json({ error: "Database offline; cannot check auth status." });
    return;
  }
  const admin = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" }, { username: 1 }).lean();
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const session = token ? await verifySessionToken(token) : null;

  res.json({
    needsSetup: !admin,
    authenticated: Boolean(session),
    username: session?.sub || null,
  });
});

/** One-time creation of the ONLY allowed admin user (permanently locked once 1 admin exists). */
router.post("/setup", async (req, res) => {
  if (!getDbStatus().connected) {
    res.status(503).json({ error: "Database offline; cannot complete setup." });
    return;
  }
  const existingCount = await AdminAccount.countDocuments();
  if (existingCount >= 1) {
    res.status(403).json({
      error: "Single-user lock active: an admin account already exists. Sign up is permanently disabled.",
    });
    return;
  }

  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (username.length < 3 || password.length < 8) {
    res.status(400).json({
      error: "Username must be >= 3 chars and password must be >= 8 characters.",
    });
    return;
  }

  const admin = await AdminAccount.create({
    singletonKey: "SINGLE_ADMIN",
    username,
    passwordHash: hashPassword(password),
    jwtSecret: crypto.randomBytes(32).toString("hex"),
    tokenVersion: 1,
  });

  const { token, expiresAt } = await signSessionToken(admin.username, admin.tokenVersion);
  res.status(201).json({ token, username: admin.username, expiresAt });
});

/** Sign in as the single authorized admin user. */
router.post("/login", async (req, res) => {
  if (!getDbStatus().connected) {
    res.status(503).json({ error: "Database offline; cannot sign in right now." });
    return;
  }
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (rl.blocked) {
    res.status(429).json({
      error: `Too many failed login attempts. Try again in ${rl.retrySec}s.`,
    });
    return;
  }

  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const admin = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });

  if (!admin || admin.username !== username || !verifyPassword(password, admin.passwordHash)) {
    recordFailure(ip);
    res.status(401).json({ error: "Invalid username or password." });
    return;
  }

  failedByIp.delete(ip);
  const { token, expiresAt } = await signSessionToken(admin.username, admin.tokenVersion);
  res.json({ token, username: admin.username, expiresAt });
});

/** Rotate admin password and invalidate all older sessions. */
router.post("/change-password", requireAuth, async (req: AuthenticatedRequest, res) => {
  const currentPassword = String(req.body?.currentPassword || "");
  const newPassword = String(req.body?.newPassword || "");
  if (newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters." });
    return;
  }

  const admin = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });
  if (!admin || !verifyPassword(currentPassword, admin.passwordHash)) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }

  admin.passwordHash = hashPassword(newPassword);
  admin.tokenVersion += 1;
  await admin.save();

  const { token, expiresAt } = await signSessionToken(admin.username, admin.tokenVersion);
  res.json({ token, username: admin.username, expiresAt });
});

export default router;
