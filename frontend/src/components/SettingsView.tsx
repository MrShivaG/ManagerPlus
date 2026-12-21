import { useState } from "react";
import { BookOpen, Database, Download, Globe, Key, Lock, Server } from "lucide-react";
import { api, setStoredToken } from "../api";
import type { HealthResponse } from "../types";

interface Props {
  health: HealthResponse | null;
  username: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function SettingsView({ health, username, onNotify }: Props) {
  const [curPwd, setCurPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault();
    setSavingPwd(true);
    try {
      const res = await api.changePassword(curPwd, newPwd);
      setStoredToken(res.token);
      setCurPwd("");
      setNewPwd("");
      onNotify("Password updated & older sessions invalidated.");
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSavingPwd(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-gh-text tracking-tight">
          System, Security &amp; API Setup Guide
        </h1>
        <p className="text-xs text-gh-muted mt-0.5">
          Cloudflare Pages static frontend + Lean Node.js/MongoDB backend on 1 GB RAM / 2 vCPU / 30 GB VPS.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-gh-text">
            <Database className="w-4 h-4 text-gh-blue" />
            Database &amp; Storage
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-gh-border">
              <span className="text-gh-muted">MongoDB Atlas</span>
              <span className={`font-mono ${health?.db.connected ? "text-gh-green" : "text-gh-red"}`}>
                {health?.db.connected ? "Connected" : "Disconnected (check MONGODB_URI)"}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-gh-border">
              <span className="text-gh-muted">Server RAM (RSS / Heap)</span>
              <span className="font-mono text-gh-text">
                {health?.resources.rssMb ?? 0} MB / {health?.resources.heapUsedMb ?? 0} MB
              </span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-gh-muted">Local Media Storage</span>
              <span className="font-mono text-gh-text">
                {health?.resources.mediaUsedMb ?? 0} MB ({health?.resources.mediaFiles ?? 0} files)
              </span>
            </div>
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-gh-text">
            <Key className="w-4 h-4 text-gh-orange" />
            Platform OAuth &amp; Endpoints
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-gh-border">
              <span className="text-gh-muted">YouTube Data API v3</span>
              <span
                className={`font-mono ${
                  health?.credentials.youtubeOAuthConfigured ? "text-gh-green" : "text-gh-orange"
                }`}
              >
                {health?.credentials.youtubeOAuthConfigured ? "OAuth Configured" : "Needs Client ID/Secret"}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-gh-border">
              <span className="text-gh-muted">Meta Graph API (IG &amp; FB)</span>
              <span
                className={`font-mono ${
                  health?.credentials.metaOAuthConfigured ? "text-gh-green" : "text-gh-muted"
                }`}
              >
                {health?.credentials.metaOAuthConfigured ? "OAuth Configured" : "Manual Token Ready"}
              </span>
            </div>
            <div className="flex justify-between py-1.5 gap-3">
              <span className="text-gh-muted">API Base URL</span>
              <span className="font-mono text-gh-blue truncate">{api.baseUrl}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Owner Security / Password Change */}
      <form onSubmit={handlePasswordChange} className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-gh-text">
          <Lock className="w-4 h-4 text-gh-green" />
          Single-User Account Security (Signed in as <code>{username}</code>)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <input
            type="password"
            value={curPwd}
            onChange={(e) => setCurPwd(e.target.value)}
            placeholder="Current password"
            required
            className="px-3 py-2 gh-input"
          />
          <input
            type="password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="New password (min 8 chars)"
            minLength={8}
            required
            className="px-3 py-2 gh-input"
          />
          <button
            type="submit"
            disabled={savingPwd}
            className="px-4 py-2 rounded-xl font-semibold slice-gradient-btn"
          >
            {savingPwd ? "Updating..." : "Update Password & Rotate Sessions"}
          </button>
        </div>
      </form>

      {/* Setup Guide */}
      <div className="glass-panel rounded-2xl p-4 space-y-3 text-xs text-gh-muted">
        <div className="flex items-center gap-2 text-sm font-bold text-gh-text">
          <BookOpen className="w-4 h-4 text-gh-purple" />
          Quick Setup Checklist: YouTube &amp; Meta APIs
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-2xl glass-well space-y-1.5">
            <div className="font-semibold text-gh-text">1. YouTube Data API v3 (Google Cloud)</div>
            <ol className="list-decimal pl-4 space-y-1">
              <li>Open <code>console.cloud.google.com</code> → create/select project.</li>
              <li>Enable <strong>YouTube Data API v3</strong> under APIs &amp; Services.</li>
              <li>Configure OAuth Consent Screen (External → add your Google email as Test User).</li>
              <li>Create <strong>OAuth Client ID → Web application</strong>, adding redirect URI: <code>{api.baseUrl}/api/oauth/youtube/callback</code>.</li>
              <li>Paste <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> into <code>studio/backend/.env</code> and restart backend.</li>
            </ol>
          </div>
          <div className="p-3.5 rounded-2xl glass-well space-y-1.5">
            <div className="font-semibold text-gh-text">2. Meta Graph API (Instagram &amp; Facebook)</div>
            <ol className="list-decimal pl-4 space-y-1">
              <li>Switch Instagram account to <strong>Professional (Business/Creator)</strong> and link it to a <strong>Facebook Page</strong>.</li>
              <li>Open <code>developers.facebook.com</code> → Create App (Business type).</li>
              <li>Add <strong>Facebook Login for Business</strong> &amp; <strong>Instagram API</strong>; add redirect URI: <code>{api.baseUrl}/api/oauth/meta/callback</code>.</li>
              <li>Use Graph API Explorer with <code>pages_manage_posts</code>, <code>pages_read_engagement</code>, <code>instagram_basic</code>, <code>instagram_content_publish</code>.</li>
              <li>Paste <code>META_APP_ID</code> / <code>META_APP_SECRET</code> in <code>.env</code>, or click <strong>Token</strong> directly on the Home screen!</li>
            </ol>
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-gh-text">
            <Server className="w-4 h-4 text-gh-green" />
            Standardized Universal CSV Columns (`45` Core + Platform Fields)
          </div>
          <a
            href={api.templateCsvUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25"
          >
            <Download className="w-3.5 h-3.5" /> Download Template CSV
          </a>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px] font-mono text-gh-muted">
          <div className="p-3 rounded-xl glass-well">
            <div className="text-gh-text font-sans font-semibold mb-1">YouTube (`yt_*`)</div>
            yt_enabled, yt_title, yt_description, yt_tags, yt_media_type, yt_category_id, yt_visibility, yt_scheduled_at
          </div>
          <div className="p-3 rounded-xl glass-well">
            <div className="text-gh-text font-sans font-semibold mb-1">Instagram (`ig_*`)</div>
            ig_enabled, ig_title, ig_description, ig_tags, ig_media_type, ig_visibility, ig_scheduled_at
          </div>
          <div className="p-3 rounded-xl glass-well">
            <div className="text-gh-text font-sans font-semibold mb-1">Facebook (`fb_*`)</div>
            fb_enabled, fb_title, fb_description, fb_tags, fb_media_type, fb_visibility, fb_scheduled_at
          </div>
        </div>
      </div>

      <div className="glass-panel rounded-2xl p-4 text-xs text-gh-muted flex items-center gap-2">
        <Globe className="w-4 h-4 text-gh-blue shrink-0" />
        <span>
          YouTube videos, Instagram Reels (video), and Facebook Page videos/photos upload directly from disk locally and on a VPS. Only Instagram <strong>Image</strong> posts require <code>PUBLIC_BACKEND_URL</code> to be a publicly reachable <code>https://</code> URL.
        </span>
      </div>
    </div>
  );
}
