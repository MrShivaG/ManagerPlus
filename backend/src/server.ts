import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/db.js";
import { requireAuth } from "./middleware/authGuard.js";
import { ensureEnvAdminSeed } from "./services/authService.js";
import { resolveMediaFilePath } from "./services/mediaStorage.js";
import { startScheduler } from "./services/scheduler.js";
import authRouter from "./routes/auth.js";
import profilesRouter from "./routes/profiles.js";
import entriesRouter from "./routes/entries.js";
import oauthRouter from "./routes/oauth.js";
import dashboardRouter from "./routes/dashboard.js";

const app = express();
app.set("trust proxy", 1);

app.use(
  cors({
    origin(origin, cb) {
      if (!origin) return cb(null, true);
      if (env.frontendOrigins.includes("*") || env.frontendOrigins.includes(origin)) {
        return cb(null, true);
      }
      return cb(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization", "x-studio-key"],
  })
);

app.use(express.json({ limit: "10mb" }));

// Public auth, health, and capability-URL media endpoints
app.use("/api/auth", authRouter);
app.use("/api", dashboardRouter);
app.get("/api/media/:profileId/:filename", (req, res) => {
  const full = resolveMediaFilePath(req.params.profileId, req.params.filename);
  if (!full) {
    res.status(404).json({ error: "Media file not found." });
    return;
  }
  res.sendFile(full);
});

app.use("/api/oauth", oauthRouter);
app.use("/api/profiles", requireAuth, profilesRouter);
app.use("/api/entries", requireAuth, entriesRouter);

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[server] Unhandled error:", err.message);
  res.status(500).json({ error: err.message || "Internal server error" });
});

// Prevent transient network drops (e.g. Wi-Fi/Atlas sleep reconnect) from crashing the daemon
process.on("unhandledRejection", (reason) => {
  console.error("[server] Unhandled rejection:", (reason as Error)?.message || reason);
});

async function bootstrap() {
  const dbOk = await connectDatabase();
  if (dbOk) {
    await ensureEnvAdminSeed();
  }
  await startScheduler();
  app.listen(env.port, () => {
    console.log(`[server] ManagerPlus API running at http://localhost:${env.port}`);
  });
}

void bootstrap();
