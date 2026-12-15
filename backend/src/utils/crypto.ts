import crypto from "node:crypto";
import { env } from "../config/env.js";

function deriveKey(): Buffer | null {
  if (!env.tokenEncryptionSecret) return null;
  return crypto.createHash("sha256").update(env.tokenEncryptionSecret).digest();
}

/** Encrypt OAuth tokens at rest when TOKEN_ENCRYPTION_SECRET is configured. */
export function encryptSecret(plain: string): string {
  if (!plain) return "";
  const key = deriveKey();
  if (!key) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/** Decrypt OAuth tokens stored via encryptSecret (passes through unencrypted values safely). */
export function decryptSecret(stored: string): string {
  if (!stored || !stored.startsWith("enc:")) return stored;
  const key = deriveKey();
  if (!key) return "";
  const [, ivHex, tagHex, dataHex] = stored.split(":");
  if (!ivHex || !tagHex || !dataHex) return "";
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}
