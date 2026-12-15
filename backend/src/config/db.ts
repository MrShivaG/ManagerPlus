import dns from "node:dns";
import { Resolver } from "node:dns/promises";
import mongoose from "mongoose";
import { env } from "./env.js";

let isConnected = false;
let isConnecting = false;
let retryTimerStarted = false;

const MONGO_OPTS = {
  maxPoolSize: 5,
  minPoolSize: 1,
  serverSelectionTimeoutMS: 10000,
};

/** Resolve mongodb+srv:// shards via public DNS (8.8.8.8 / 1.1.1.1) into a direct mongodb:// URI. */
async function buildDirectAtlasUri(srvUri: string): Promise<string | null> {
  if (!srvUri.startsWith("mongodb+srv://")) return null;
  const parsed = new URL(srvUri);
  const host = parsed.hostname;
  const resolver = new Resolver();
  resolver.setServers(["8.8.8.8", "1.1.1.1"]);

  const srvRecords = await resolver.resolveSrv(`_mongodb._tcp.${host}`);
  if (!srvRecords.length) return null;

  const hosts = srvRecords.map((r) => `${r.name}:${r.port}`).join(",");
  let txtOpts = "";
  try {
    const txtRecords = await resolver.resolveTxt(host);
    txtOpts = txtRecords.flat().join("&");
  } catch {
    // Optional TXT options
  }

  const params = new URLSearchParams(parsed.searchParams);
  if (txtOpts) {
    for (const [k, v] of new URLSearchParams(txtOpts).entries()) {
      if (!params.has(k)) params.set(k, v);
    }
  }
  if (!params.has("ssl") && !params.has("tls")) {
    params.set("tls", "true");
  }
  if (!params.has("authSource")) {
    params.set("authSource", "admin");
  }

  const auth = parsed.username
    ? `${parsed.username}:${parsed.password}@`
    : "";
  const dbPath = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/creator_studio";
  return `mongodb://${auth}${hosts}${dbPath}?${params.toString()}`;
}

/** Connect to MongoDB Atlas with lean pool limits and automatic non-SRV direct URI fallback. */
export async function connectDatabase(): Promise<boolean> {
  if (!env.mongodbUri) {
    console.warn("[db] MONGODB_URI is not set. API will report database disconnected until configured.");
    return false;
  }
  if (isConnecting || mongoose.connection.readyState === 1) {
    return mongoose.connection.readyState === 1;
  }

  isConnecting = true;
  if (!retryTimerStarted) {
    retryTimerStarted = true;
    setInterval(() => {
      if (mongoose.connection.readyState === 0 && !isConnecting) {
        void connectDatabase();
      }
    }, 20000).unref();
  }

  try {
    await mongoose.connect(env.mongodbUri, MONGO_OPTS);
    isConnected = true;
    console.log("[db] Connected to MongoDB via primary URI.");
    return true;
  } catch (primaryErr) {
    console.warn(
      "[db] Primary URI failed, trying direct non-SRV connection via public DNS:",
      (primaryErr as Error).message
    );
    try {
      dns.setServers(["8.8.8.8", "1.1.1.1"]);
      const directUri = await buildDirectAtlasUri(env.mongodbUri);
      if (!directUri) throw primaryErr;
      await mongoose.connect(directUri, MONGO_OPTS);
      isConnected = true;
      console.log("[db] Connected to MongoDB via direct non-SRV URI fallback.");
      return true;
    } catch (fallbackErr) {
      isConnected = false;
      console.error("[db] MongoDB connection error:", (fallbackErr as Error).message);
      return false;
    }
  } finally {
    isConnecting = false;
  }
}

export function getDbStatus(): { connected: boolean; readyState: number } {
  return {
    connected: isConnected && mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
  };
}
