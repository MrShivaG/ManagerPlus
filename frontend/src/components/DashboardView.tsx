import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Facebook,
  Film,
  HardDrive,
  Instagram,
  KeyRound,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Server,
  UploadCloud,
  Youtube,
} from "lucide-react";
import { api } from "../api";
import type { DashboardResponse, HealthResponse, PlatformKey, Profile } from "../types";
import { StatusBadge } from "./StatusBadge";

interface Props {
  dashboard: DashboardResponse | null;
  health: HealthResponse | null;
  profiles: Profile[];
  loading: boolean;
  onRefresh: () => void;
  onRunScheduler: () => void;
  onOpenEntry: (entryId: string, profileId: string) => void;
  onPublishJobNow: (entryId: string, platform: PlatformKey) => void;
  onOpenProfileContent: (profileId: string) => void;
  onOpenMetaTokens: (profile: Profile) => void;
  onConnectYouTube: (profileId: string) => void;
  onConnectMetaOAuth: (profileId: string) => void;
  onCreatedProfile: (profileId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

function formatDateTime(iso: string) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DashboardView({
  dashboard,
  health,
  profiles,
  loading,
  onRefresh,
  onRunScheduler,
  onOpenEntry,
  onPublishJobNow,
  onOpenProfileContent,
  onOpenMetaTokens,
  onConnectYouTube,
  onConnectMetaOAuth,
  onCreatedProfile,
  onNotify,
}: Props) {
  const [showNewProfile, setShowNewProfile] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newLanguage, setNewLanguage] = useState("hi");
  const [newUploadTime, setNewUploadTime] = useState("18:00");
  const [autoCleanup, setAutoCleanup] = useState(false);
  const [creating, setCreating] = useState(false);

  const kpis = dashboard?.kpis;
  const sys = dashboard?.system;
  const diskPct = sys ? Math.min(100, (sys.mediaUsedMb / (30 * 1024)) * 100) : 0;
  const ramPct = sys ? Math.min(100, (sys.rssMb / 1024) * 100) : 0;

  async function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await api.createProfile({
        name: newName.trim(),
        description: newDesc.trim(),
        autoCleanupPublishedMedia: autoCleanup,
        growthSettings: {
          defaultLanguage: newLanguage,
          defaultUploadTime: newUploadTime,
        },
      });
      setNewName("");
      setNewDesc("");
      setShowNewProfile(false);
      onCreatedProfile(res.profile._id);
      onNotify(`Profile "${res.profile.name}" created.`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gh-text tracking-tight">
            Universal Control Center
          </h1>
          <p className="text-xs text-gh-muted mt-0.5">
            Monitor all channels, create profiles, connect YouTube &amp; Meta tokens, download CSV template, and track scheduled drops.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.templateCsvUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium glass-panel hover:border-gh-borderStrong text-gh-text transition"
          >
            <Download className="w-3.5 h-3.5 text-gh-blue" />
            Download CSV Template
          </a>
          <button
            onClick={() => setShowNewProfile((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold slice-gradient-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            New Profile
          </button>
          <button
            onClick={onRunScheduler}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25 transition"
          >
            <Play className="w-3.5 h-3.5" />
            Run Scheduler
          </button>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium glass-panel hover:border-gh-borderStrong text-gh-text transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Inline Create Profile */}
      {showNewProfile && (
        <form onSubmit={handleQuickCreate} className="glass-panel rounded-2xl p-4 space-y-3 border border-gh-borderStrong">
          <div className="text-xs font-semibold text-gh-text">Create New Multi-Platform Profile</div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Profile name (e.g. AI Terms & Concepts)"
              required
              className="px-3 py-2 gh-input"
            />
            <input
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Channel description / focus"
              className="px-3 py-2 gh-input"
            />
            <div className="flex gap-2">
              <input
                value={newLanguage}
                onChange={(e) => setNewLanguage(e.target.value)}
                placeholder="Lang (hi / en)"
                className="w-1/2 px-2.5 py-2 gh-input"
              />
              <input
                type="time"
                value={newUploadTime}
                onChange={(e) => setNewUploadTime(e.target.value)}
                className="w-1/2 px-2.5 py-2 gh-input font-mono"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-gh-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCleanup}
                  onChange={(e) => setAutoCleanup(e.target.checked)}
                />
                Auto-free 30GB disk
              </label>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl font-semibold slice-gradient-btn"
              >
                {creating ? "Creating..." : "Create"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="glass-panel glass-panel-hover rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-gh-muted">
            <span>Scheduled Queue</span>
            <CalendarClock className="w-4 h-4 text-gh-orange" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gh-text font-mono">
            {kpis?.upcomingJobCount ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-gh-subtle">
            Across {kpis?.totalProfiles ?? 0} profile(s)
          </div>
        </div>

        <div className="glass-panel glass-panel-hover rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-gh-muted">
            <span>Media Attached</span>
            <Film className="w-4 h-4 text-gh-blue" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gh-text font-mono">
            {kpis?.mediaReadyCount ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-gh-subtle">
            Out of {kpis?.totalEntries ?? 0} total entries
          </div>
        </div>

        <div className="glass-panel glass-panel-hover rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-gh-muted">
            <span>Published Posts</span>
            <CheckCircle2 className="w-4 h-4 text-gh-green" />
          </div>
          <div className="mt-2 text-2xl font-bold text-gh-text font-mono">
            {kpis?.publishedEntries ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-gh-subtle">
            Failed entries: {kpis?.failedEntries ?? 0}
          </div>
        </div>

        <div className="glass-panel glass-panel-hover rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-gh-muted">
            <span>VPS (1 GB RAM / 30 GB Disk)</span>
            <Server className="w-4 h-4 text-gh-purple" />
          </div>
          <div className="mt-2 flex items-baseline gap-2 font-mono">
            <span className="text-lg font-bold text-gh-text">{sys?.rssMb ?? 0} MB</span>
            <span className="text-xs text-gh-subtle">RAM · {sys?.mediaUsedMb ?? 0} MB Disk</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="h-1.5 rounded-full bg-gh-blue/15 overflow-hidden" title="RAM / 1024 MB">
              <div className="h-full bg-gh-blue rounded-full" style={{ width: `${ramPct}%` }} />
            </div>
            <div className="h-1.5 rounded-full bg-gh-green/15 overflow-hidden" title="Media / 30 GB">
              <div className="h-full bg-gh-green rounded-full" style={{ width: `${diskPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* All Profiles & Accounts Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-gh-text">
            All Brand Profiles &amp; Account Tokens ({profiles.length})
          </h2>
          <span className="text-[11px] text-gh-muted">
            Connect YouTube OAuth or Instagram &amp; Facebook tokens per profile
          </span>
        </div>

        {profiles.length === 0 ? (
          <div className="glass-panel rounded-2xl p-8 text-center">
            <p className="text-sm text-gh-text font-medium">No profiles created yet</p>
            <p className="text-xs text-gh-muted mt-1">
              Click <strong>New Profile</strong> above to create your first channel group.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {profiles.map((p) => (
              <div key={p._id} className="glass-panel glass-panel-hover rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-gh-text truncate">{p.name}</h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono glass-well text-gh-muted">
                        {p.stats?.total ?? 0} items
                      </span>
                    </div>
                    <p className="text-xs text-gh-muted truncate mt-0.5">
                      {p.description || "Ready for CSV upload and multi-platform scheduling"}
                    </p>
                  </div>

                  <button
                    onClick={() => onOpenProfileContent(p._id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25 shrink-0 transition"
                  >
                    Content <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="p-2.5 rounded-xl glass-well flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold text-gh-text">
                        <Youtube className="w-3.5 h-3.5 text-gh-red" /> YT
                      </span>
                      <span className={`font-mono text-[10px] ${p.accounts.youtube.connected ? "text-gh-green" : "text-gh-subtle"}`}>
                        {p.accounts.youtube.connected ? "live" : "off"}
                      </span>
                    </div>
                    {p.accounts.youtube.connected ? (
                      <div className="truncate text-gh-muted">{p.accounts.youtube.channelTitle}</div>
                    ) : (
                      <button
                        onClick={() => onConnectYouTube(p._id)}
                        className="w-full inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-gh-blue/15 text-gh-blue border border-gh-blue/25 hover:bg-gh-blue/25 font-medium"
                      >
                        <Link2 className="w-3 h-3" /> Connect
                      </button>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl glass-well flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold text-gh-text">
                        <Instagram className="w-3.5 h-3.5 text-gh-orange" /> IG
                      </span>
                      <span className={`font-mono text-[10px] ${p.accounts.instagram.connected ? "text-gh-green" : "text-gh-subtle"}`}>
                        {p.accounts.instagram.connected ? "live" : "off"}
                      </span>
                    </div>
                    {p.accounts.instagram.connected ? (
                      <div className="truncate text-gh-muted">@{p.accounts.instagram.username}</div>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          onClick={() => onOpenMetaTokens(p)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-gh-orange/15 text-gh-orange border border-gh-orange/25 hover:bg-gh-orange/25 font-medium"
                        >
                          <KeyRound className="w-3 h-3" /> Token
                        </button>
                        {health?.credentials.metaOAuthConfigured && (
                          <button
                            onClick={() => onConnectMetaOAuth(p._id)}
                            className="px-1.5 py-1 rounded-lg bg-gh-blue/15 text-gh-blue font-medium"
                          >
                            OAuth
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl glass-well flex flex-col justify-between gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold text-gh-text">
                        <Facebook className="w-3.5 h-3.5 text-gh-blue" /> FB
                      </span>
                      <span className={`font-mono text-[10px] ${p.accounts.facebook.connected ? "text-gh-green" : "text-gh-subtle"}`}>
                        {p.accounts.facebook.connected ? "live" : "off"}
                      </span>
                    </div>
                    {p.accounts.facebook.connected ? (
                      <div className="truncate text-gh-muted">{p.accounts.facebook.pageName}</div>
                    ) : (
                      <div className="flex gap-1">
                        <button
                          onClick={() => onOpenMetaTokens(p)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1 rounded-lg bg-gh-blue/15 text-gh-blue border border-gh-blue/25 hover:bg-gh-blue/25 font-medium"
                        >
                          <KeyRound className="w-3 h-3" /> Token
                        </button>
                        {health?.credentials.metaOAuthConfigured && (
                          <button
                            onClick={() => onConnectMetaOAuth(p._id)}
                            className="px-1.5 py-1 rounded-lg bg-gh-blue/15 text-gh-blue font-medium"
                          >
                            OAuth
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upcoming Schedule + Recent Logs */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 glass-panel rounded-2xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-gh-orange" />
              <h2 className="text-sm font-bold text-gh-text">Upcoming Scheduled Uploads (All Profiles)</h2>
            </div>
            <span className="text-[11px] text-gh-subtle font-mono">
              {sys?.scheduler?.lastTickSummary || "Idle"}
            </span>
          </div>

          {!dashboard?.upcomingJobs.length ? (
            <div className="py-10 text-center border border-dashed border-gh-border rounded-xl">
              <CalendarClock className="w-7 h-7 text-gh-subtle mx-auto mb-2" />
              <p className="text-sm text-gh-muted">No upcoming scheduled uploads yet.</p>
              <p className="text-xs text-gh-subtle mt-1">
                Use Bulk Edit Auto-Stagger or edit an entry to queue timed uploads.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gh-border overflow-x-auto">
              {dashboard.upcomingJobs.map((job) => (
                <div
                  key={`${job.entryId}-${job.platform}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-gh-blue/[0.04] px-2 rounded-xl transition"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono uppercase glass-well text-gh-text">
                        {job.platform}
                      </span>
                      <span className="text-xs font-mono text-gh-blue">{job.contentId}</span>
                      <span className="text-xs text-gh-muted">· {job.profileName}</span>
                    </div>
                    <button
                      onClick={() => onOpenEntry(job.entryId, job.profileId)}
                      className="mt-1 text-sm font-semibold text-gh-text hover:text-gh-blue text-left truncate block max-w-md transition"
                    >
                      {job.title}
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-xs font-mono text-gh-text">
                        {formatDateTime(job.scheduledAt)}
                      </div>
                      <div className="flex items-center justify-end gap-1.5 mt-0.5">
                        <span className="text-[11px] text-gh-muted capitalize">{job.visibility}</span>
                        {job.mediaAttached ? (
                          <span className="text-[10px] text-gh-green font-mono">· {job.mediaKind}</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-gh-orange font-mono">
                            <AlertCircle className="w-3 h-3" /> no media
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => onPublishJobNow(job.entryId, job.platform)}
                      disabled={!job.mediaAttached}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gh-green/15 text-gh-green border border-gh-green/30 hover:bg-gh-green/25 transition disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      Upload
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-gh-blue" />
              <h2 className="text-sm font-bold text-gh-text">Publish Activity</h2>
            </div>
            <span className="text-[11px] text-gh-subtle font-mono">
              {sys?.mediaFiles ?? 0} files stored
            </span>
          </div>

          {!dashboard?.recentLogs.length ? (
            <div className="py-10 text-center border border-dashed border-gh-border rounded-xl">
              <p className="text-xs text-gh-muted">No publish runs recorded yet.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {dashboard.recentLogs.map((log) => (
                <div key={log._id} className="p-2.5 rounded-xl glass-well text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono uppercase text-[10px] text-gh-muted">
                      {log.platform} · {log.mode}
                    </span>
                    <StatusBadge value={log.status} />
                  </div>
                  <div className="mt-1 font-semibold text-gh-text truncate">{log.entryTitle}</div>
                  <p className="mt-0.5 text-[11px] text-gh-muted line-clamp-2">{log.message}</p>
                  {log.postUrl && (
                    <a
                      href={log.postUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block text-[11px] text-gh-blue hover:underline font-mono truncate max-w-full"
                    >
                      {log.postUrl}
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
