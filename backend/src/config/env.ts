import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../..");

const publicBackendUrl = (process.env.PUBLIC_BACKEND_URL || "http://localhost:4005").replace(
  /\/+$/,
  ""
);

export const env = {
  port: Number(process.env.PORT || 4005),
  nodeEnv: process.env.NODE_ENV || "development",
  publicBackendUrl,
  frontendOrigins: (process.env.FRONTEND_URL || "http://localhost:5173")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean),
  mongodbUri: process.env.MONGODB_URI || "",
  mediaRoot: path.resolve(backendRoot, process.env.MEDIA_ROOT || "./storage/media"),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 512) * 1024 * 1024,
  tokenEncryptionSecret: process.env.TOKEN_ENCRYPTION_SECRET || "",
  studioApiKey: process.env.STUDIO_API_KEY || "",
  admin: {
    username: process.env.ADMIN_USERNAME || "",
    password: process.env.ADMIN_PASSWORD || "",
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    redirectUri:
      process.env.GOOGLE_REDIRECT_URI || `${publicBackendUrl}/api/oauth/youtube/callback`,
  },
  meta: {
    appId: process.env.META_APP_ID || "",
    appSecret: process.env.META_APP_SECRET || "",
    loginConfigId: process.env.META_LOGIN_CONFIG_ID || "",
    redirectUri:
      process.env.META_REDIRECT_URI || `${publicBackendUrl}/api/oauth/meta/callback`,
    graphVersion: process.env.META_GRAPH_VERSION || "v21.0",
  },
};
