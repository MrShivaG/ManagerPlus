import { useState } from "react";
import {
  CheckCircle2,
  Facebook,
  Instagram,
  KeyRound,
  Link2,
  Plus,
  Save,
  Sliders,
  Trash2,
  Unlink,
  Youtube,
} from "lucide-react";
import { api } from "../api";
import type { GrowthSettings, HealthResponse, PlatformKey, Profile } from "../types";
import { MetaTokenModal } from "./MetaTokenModal";

interface Props {
  profiles: Profile[];
  health: HealthResponse | null;
  onSelectProfile: (id: string) => void;
  onConnectMetaOAuth: (profileId: string) => void;
  onRefreshProfiles: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ProfilesView({
  profiles,
  health,
  onSelectProfile,
  onConnectMetaOAuth,
  onRefreshProfiles,
  onNotify,
}: Props) {
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [autoCleanup, setAutoCleanup] = useState(false);
  const [creating, setCreating] = useState(false);
  const [metaTarget, setMetaTarget] = useState<Profile | null>(null);
  const [editingGrowthId, setEditingGrowthId] = useState<string | null>(null);
  const [growthDraft, setGrowthDraft] = useState<GrowthSettings | null>(null);
  const [savingGrowth, setSavingGrowth] = useState(false);

  async function handleCreateProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const res = await api.createProfile({
        name: name.trim(),
        description: desc.trim(),
        autoCleanupPublishedMedia: autoCleanup,
      });
      setName("");
      setDesc("");
      setAutoCleanup(false);
      onRefreshProfiles();
      onSelectProfile(res.profile._id);
      onNotify(`Profile "${res.profile.name}" created.`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setCreating(false);
    }
  }

  async function handleConnectYouTube(profileId: string) {
    try {
      const { authUrl } = await api.getYouTubeOAuthUrl(profileId);
      window.location.href = authUrl;
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  async function handleDisconnect(profileId: string, platform: PlatformKey) {
    try {
      await api.disconnectAccount(profileId, platform);
      onRefreshProfiles();
      onNotify(`Disconnected ${platform}.`);
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  async function handleDeleteProfile(p: Profile) {
    if (!window.confirm(`Delete profile "${p.name}" and ALL its entries & stored media?`)) return;
    try {
      await api.deleteProfile(p._id);
      onRefreshProfiles();
      onNotify(`Deleted profile "${p.name}".`);
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  async function handleSaveGrowth(profileId: string) {
    if (!growthDraft) return;
    setSavingGrowth(true);
    try {
      await api.updateProfile(profileId, { growthSettings: growthDraft });
      setEditingGrowthId(null);
      setGrowthDraft(null);
      onRefreshProfiles();
      onNotify("Saved channel growth defaults.");
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSavingGrowth(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-bold text-gh-text tracking-tight">
          Creator Profiles, Tokens &amp; Channel Growth Defaults
        </h1>
        <p className="text-xs text-gh-muted mt-0.5">
          Manage YouTube, Instagram, and Facebook credentials plus channel-wide defaults (language, playlists, hashtags, synthetic media disclosure).
        </p>
      </div>

      <form onSubmit={handleCreateProfile} className="glass-panel rounded-2xl p-4 space-y-3">
        <div className="text-xs font-semibold text-gh-text">Create New Brand Profile</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Profile name (e.g. AI Terms & Concepts)"
            required
            className="px-3 py-2 text-sm gh-input"
          />
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Channel focus or notes"
            className="px-3 py-2 text-sm gh-input"
          />
          <div className="flex items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-gh-muted cursor-pointer">
              <input
                type="checkbox"
                checked={autoCleanup}
                onChange={(e) => setAutoCleanup(e.target.checked)}
              />
              Auto-free 30GB disk after publish
            </label>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold slice-gradient-btn"
            >
              <Plus className="w-3.5 h-3.5" />
              Create
            </button>
          </div>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {profiles.map((p) => {
          const isEditingGrowth = editingGrowthId === p._id && growthDraft;
          return (
            <div key={p._id} className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <button
                    onClick={() => onSelectProfile(p._id)}
                    className="text-base font-bold text-gh-text hover:text-gh-blue transition text-left"
                  >
                    {p.name}
                  </button>
                  <div className="text-xs text-gh-muted mt-0.5">
                    {p.description || "No description"} ·{" "}
                    <span className="font-mono text-gh-subtle">{p.stats?.total ?? 0} entries</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      if (editingGrowthId === p._id) {
                        setEditingGrowthId(null);
                        setGrowthDraft(null);
                      } else {
                        setEditingGrowthId(p._id);
                        setGrowthDraft({ ...p.growthSettings });
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs glass-panel hover:border-gh-borderStrong text-gh-text"
                  >
                    <Sliders className="w-3.5 h-3.5 text-gh-purple" />
                    Growth Defaults
                  </button>
                  <button
                    onClick={() => handleDeleteProfile(p)}
                    title="Delete profile"
                    className="p-1.5 rounded-lg text-gh-subtle hover:text-gh-red hover:bg-gh-red/10 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isEditingGrowth && growthDraft && (
                <div className="p-3.5 rounded-2xl glass-well border border-gh-purple/30 space-y-3 text-xs">
                  <div className="font-semibold text-gh-purple">Channel Development Defaults</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[11px] text-gh-muted mb-1">Language</label>
                      <input
                        value={growthDraft.defaultLanguage}
                        onChange={(e) =>
                          setGrowthDraft({ ...growthDraft, defaultLanguage: e.target.value })
                        }
                        className="w-full px-2 py-1.5 gh-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gh-muted mb-1">YT Category ID</label>
                      <input
                        value={growthDraft.defaultCategoryId}
                        onChange={(e) =>
                          setGrowthDraft({ ...growthDraft, defaultCategoryId: e.target.value })
                        }
                        className="w-full px-2 py-1.5 gh-input"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gh-muted mb-1">Upload Time</label>
                      <input
                        type="time"
                        value={growthDraft.defaultUploadTime}
                        onChange={(e) =>
                          setGrowthDraft({ ...growthDraft, defaultUploadTime: e.target.value })
                        }
                        className="w-full px-2 py-1.5 gh-input font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-gh-muted mb-1">Default Playlist ID</label>
                      <input
                        value={growthDraft.defaultPlaylistId}
                        onChange={(e) =>
                          setGrowthDraft({ ...growthDraft, defaultPlaylistId: e.target.value })
                        }
                        placeholder="PL..."
                        className="w-full px-2 py-1.5 gh-input"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] text-gh-muted mb-1">
                      Default Hashtags / Footer Signature (appended on YouTube)
                    </label>
                    <input
                      value={growthDraft.defaultHashtags}
                      onChange={(e) =>
                        setGrowthDraft({ ...growthDraft, defaultHashtags: e.target.value })
                      }
                      placeholder="#AI #ArtificialIntelligence #Shorts"
                      className="w-full px-2.5 py-1.5 gh-input"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap gap-3 text-gh-muted">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={growthDraft.containsSyntheticMedia}
                          onChange={(e) =>
                            setGrowthDraft({
                              ...growthDraft,
                              containsSyntheticMedia: e.target.checked,
                            })
                          }
                        />
                        Synthetic AI Disclosure
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={growthDraft.notifySubscribers}
                          onChange={(e) =>
                            setGrowthDraft({
                              ...growthDraft,
                              notifySubscribers: e.target.checked,
                            })
                          }
                        />
                        Notify Subs
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={growthDraft.madeForKids}
                          onChange={(e) =>
                            setGrowthDraft({ ...growthDraft, madeForKids: e.target.checked })
                          }
                        />
                        Made for Kids
                      </label>
                    </div>
                    <button
                      type="button"
                      disabled={savingGrowth}
                      onClick={() => handleSaveGrowth(p._id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gh-green/15 text-gh-green border border-gh-green/30 font-semibold"
                    >
                      <Save className="w-3 h-3" />
                      {savingGrowth ? "Saving..." : "Save Defaults"}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="p-3 rounded-xl glass-well flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Youtube className="w-4 h-4 text-gh-red shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gh-text flex items-center gap-1.5">
                        YouTube Channel
                        {p.accounts.youtube.connected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-gh-green" />
                        )}
                      </div>
                      <div className="text-[11px] text-gh-muted truncate">
                        {p.accounts.youtube.connected
                          ? `${p.accounts.youtube.channelTitle} (${p.accounts.youtube.channelHandle || p.accounts.youtube.channelId})`
                          : health?.credentials.youtubeOAuthConfigured
                            ? "Ready to authorize via YouTube Data API v3"
                            : "Add GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in backend .env"}
                      </div>
                    </div>
                  </div>

                  {p.accounts.youtube.connected ? (
                    <button
                      onClick={() => handleDisconnect(p._id, "youtube")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] text-gh-muted hover:text-gh-red border border-gh-border"
                    >
                      <Unlink className="w-3 h-3" /> Disconnect
                    </button>
                  ) : (
                    <button
                      onClick={() => handleConnectYouTube(p._id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25"
                    >
                      <Link2 className="w-3 h-3" /> Connect YouTube
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-xl glass-well flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Instagram className="w-4 h-4 text-gh-orange shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gh-text flex items-center gap-1.5">
                        Instagram Professional
                        {p.accounts.instagram.connected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-gh-green" />
                        )}
                      </div>
                      <div className="text-[11px] text-gh-muted truncate">
                        {p.accounts.instagram.connected
                          ? `@${p.accounts.instagram.username} (IG ID: ${p.accounts.instagram.igUserId})`
                          : "Connect via Meta OAuth or paste Page Token + IG User ID"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {p.accounts.instagram.connected ? (
                      <button
                        onClick={() => handleDisconnect(p._id, "instagram")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] text-gh-muted hover:text-gh-red border border-gh-border"
                      >
                        <Unlink className="w-3 h-3" /> Disconnect
                      </button>
                    ) : (
                      <>
                        <button
                          onClick={() => setMetaTarget(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gh-orange/15 text-gh-orange border border-gh-orange/30 hover:bg-gh-orange/25"
                        >
                          <KeyRound className="w-3 h-3" /> Token
                        </button>
                        {health?.credentials.metaOAuthConfigured && (
                          <button
                            onClick={() => onConnectMetaOAuth(p._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gh-blue/15 text-gh-blue border border-gh-blue/30"
                          >
                            OAuth
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl glass-well flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Facebook className="w-4 h-4 text-gh-blue shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-gh-text flex items-center gap-1.5">
                        Facebook Page
                        {p.accounts.facebook.connected && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-gh-green" />
                        )}
                      </div>
                      <div className="text-[11px] text-gh-muted truncate">
                        {p.accounts.facebook.connected
                          ? `${p.accounts.facebook.pageName} (Page ID: ${p.accounts.facebook.pageId})`
                          : "Connect via Meta OAuth or paste Page ID + Access Token"}
                      </div>
                    </div>
                  </div>

                  {p.accounts.facebook.connected ? (
                    <button
                      onClick={() => handleDisconnect(p._id, "facebook")}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] text-gh-muted hover:text-gh-red border border-gh-border"
                    >
                      <Unlink className="w-3 h-3" /> Disconnect
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setMetaTarget(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25"
                      >
                        <KeyRound className="w-3 h-3" /> Token
                      </button>
                      {health?.credentials.metaOAuthConfigured && (
                        <button
                          onClick={() => onConnectMetaOAuth(p._id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-semibold bg-gh-blue/15 text-gh-blue border border-gh-blue/30"
                        >
                          OAuth
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <MetaTokenModal
        profileId={metaTarget?._id || null}
        profileName={metaTarget?.name}
        onClose={() => setMetaTarget(null)}
        onSaved={onRefreshProfiles}
        onNotify={onNotify}
      />
    </div>
  );
}
