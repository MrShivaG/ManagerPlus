import crypto from "node:crypto";
import { env } from "../config/env.js";
import { AdminAccount, type IAdminAccount } from "../models/AdminAccount.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface SessionPayload {
  sub: string;
  ver: number;
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash.startsWith("scrypt:")) return false;
  const [, salt, hex] = storedHash.split(":");
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/** Resolve signing secret (prefers env override, else persistent DB secret). */
async function getSigningSecret(): Promise<{ secret: string; admin: IAdminAccount | null }> {
  const admin = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });
  const envSecret = env.tokenEncryptionSecret && env.tokenEncryptionSecret !== "change-this-to-a-long-random-secret"
    ? env.tokenEncryptionSecret
    : "";
  const secret = envSecret || admin?.jwtSecret || crypto.randomBytes(32).toString("hex");
  return { secret, admin };
}

export async function signSessionToken(username: string, tokenVersion: number): Promise<{ token: string; expiresAt: number }> {
  const { secret } = await getSigningSecret();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload: SessionPayload = { sub: username, ver: tokenVersion, exp: expiresAt };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sigB64 = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  return { token: `${payloadB64}.${sigB64}`, expiresAt };
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sigB64] = token.split(".");
  if (!payloadB64 || !sigB64) return null;

  const { secret, admin } = await getSigningSecret();
  if (!admin) return null;

  const expectedSig = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    if (parsed.sub !== admin.username || parsed.ver !== admin.tokenVersion) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Sync optional .env single-admin credentials on startup if provided and no DB admin exists. */
export async function ensureEnvAdminSeed(): Promise<void> {
  if (!env.admin.username || !env.admin.password) return;
  const existing = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });
  if (!existing) {
    await AdminAccount.create({
      singletonKey: "SINGLE_ADMIN",
      username: env.admin.username.toLowerCase().trim(),
      passwordHash: hashPassword(env.admin.password),
      jwtSecret: crypto.randomBytes(32).toString("hex"),
      tokenVersion: 1,
    });
    console.log(`[auth] Seeded single admin user '${env.admin.username}' from environment.`);
  }
}
