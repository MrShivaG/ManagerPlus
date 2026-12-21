import crypto from "node:crypto";
import mongoose from "mongoose";
import { connectDatabase } from "../config/db.js";
import { env } from "../config/env.js";
import { AdminAccount } from "../models/AdminAccount.js";
import { hashPassword } from "../services/authService.js";

/** Reset (or create) the single admin password from CLI args or .env without deleting saved sessions/profiles. */
async function main() {
  const newPassword = (process.argv[2] || env.admin.password || "").trim();
  const requestedUsername = (process.argv[3] || "").trim().toLowerCase();

  if (newPassword.length < 8) {
    console.error('Usage: npm run reset-admin -- "<newPassword-min-8-chars>" [optionalUsername]');
    process.exit(1);
  }
  if (requestedUsername && requestedUsername.length < 3) {
    console.error("Username must be at least 3 characters.");
    process.exit(1);
  }

  const dbOk = await connectDatabase();
  if (!dbOk) {
    console.error("Could not connect to MongoDB. Check MONGODB_URI and Atlas Network Access.");
    process.exit(1);
  }

  const existing = await AdminAccount.findOne({ singletonKey: "SINGLE_ADMIN" });
  if (existing) {
    if (requestedUsername) {
      existing.username = requestedUsername;
    }
    existing.passwordHash = hashPassword(newPassword);
    existing.tokenVersion += 1;
    await existing.save();
    console.log(
      `[auth] Password reset for admin user '${existing.username}' (tokenVersion=${existing.tokenVersion}). Older login sessions invalidated.`
    );
  } else {
    const username = requestedUsername || env.admin.username.trim().toLowerCase() || "admin";
    await AdminAccount.create({
      singletonKey: "SINGLE_ADMIN",
      username,
      passwordHash: hashPassword(newPassword),
      jwtSecret: crypto.randomBytes(32).toString("hex"),
      tokenVersion: 1,
    });
    console.log(`[auth] Created single admin user '${username}'.`);
  }

  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("[reset-admin] Failed:", (err as Error).message);
  process.exit(1);
});
