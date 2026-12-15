import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { verifySessionToken } from "../services/authService.js";

export interface AuthenticatedRequest extends Request {
  adminUsername?: string;
}

/** Protect studio API routes via signed single-user Bearer session token (or optional API key). */
export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // Optional machine-to-machine key check if configured
  if (env.studioApiKey) {
    const providedKey = req.header("x-studio-key") || (req.query.apiKey as string | undefined) || "";
    if (providedKey !== env.studioApiKey) {
      res.status(401).json({ error: "Unauthorized: invalid or missing studio API key." });
      return;
    }
  }

  const authHeader = req.header("authorization") || "";
  const queryToken = typeof req.query.token === "string" ? req.query.token : "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : queryToken;

  const session = await verifySessionToken(bearer);
  if (!session) {
    res.status(401).json({ error: "Authentication required. Please sign in." });
    return;
  }

  req.adminUsername = session.sub;
  next();
}
