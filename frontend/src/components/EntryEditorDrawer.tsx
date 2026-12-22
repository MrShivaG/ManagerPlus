import { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Save,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { api } from "../api";
import type { ContentEntry, PlatformKey, PlatformTarget } from "../types";
import { StatusBadge } from "./StatusBadge";

interface Props {
  entry: ContentEntry | null;
  onClose: () => void;
  onUpdated: (entry: ContentEntry) => void;
  onDeleted: (entryId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
    dt.getHours()
  )}:${pad(dt.getMinutes())}`;
}

export function EntryEditorDrawer({ entry, onClose, onUpdated, onDeleted, onNotify }: Props) {
  const [tab, setTab] = useState<"shared" | PlatformKey>("youtube");
  const [title, setTitle] = useState("");
  const [hook, setHook] = useState("");
  const [description, setDescription] = useState("");
  const [videoScript, setVideoScript] = useState("");
  const [notes, setNotes] = useState("");
  const [platforms, setPlatforms] = useState<ContentEntry["platforms"] | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [selectedTargets, setSelectedTargets] = useState<Record<PlatformKey, boolean>>({
    youtube: true,
    instagram: true,
    facebook: true,
  });

  useEffect(() => {
    if (!entry) return;
    setTitle(entry.title || "");
    setHook(entry.hook || "");
    setDescription(entry.description || "");
    setVideoScript(entry.videoScript || "");
    setNotes(entry.notes || "");
    setPlatforms(JSON.parse(JSON.stringify(entry.platforms)));
    setSelectedTargets({
      youtube: entry.platforms.youtube.enabled,
      instagram: entry.platforms.instagram.enabled,
      facebook: entry.platforms.facebook.enabled,
    });
  }, [entry]);

  if (!entry || !platforms) return null;

  const updatePlatformField = <K extends keyof PlatformTarget>(
    pk: PlatformKey,
    field: K,
    value: PlatformTarget[K]
  ) => {
    setPlatforms((prev) =>
      prev
        ? {
            ...prev,
            [pk]: {
              ...prev[pk],
              [field]: value,
            },
          }
        : prev
    );
  };

  async function handleSave(): Promise<ContentEntry | null> {
    if (!entry || !platforms) return null;
    setSaving(true);
    try {
      const res = await api.updateEntry(entry._id, {
        title,
        hook,
        description,
        videoScript,
        notes,
        platforms,
      });
      onUpdated(res.entry);
      onNotify("Saved entry and channel growth settings.");
      return res.entry;
    } catch (err) {
      onNotify((err as Error).message, true);
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function handleMediaFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !entry) return;
    setUploadPct(0);
    try {
      const res = await api.uploadMedia(entry._id, entry.profileId, file, setUploadPct);
      onUpdated(res.entry);
      onNotify(`Attached ${file.name}`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setUploadPct(null);
      e.target.value = "";
    }
  }

  async function handleDetachMedia() {
    if (!entry || !entry.media.attached) return;
    try {
      const res = await api.deleteEntryMedia(entry._id);
      onUpdated(res.entry);
      onNotify("Removed attached media file from disk.");
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  async function handlePublishAction(action: "publish_now" | "schedule") {
    if (!entry) return;
    const saved = await handleSave();
    if (!saved) return;

    const chosen = (["youtube", "instagram", "facebook"] as PlatformKey[]).filter(
      (k) => selectedTargets[k]
    );
    if (chosen.length === 0) {
      onNotify("Select at least one platform checkbox below.", true);
      return;
    }

    setPublishing(true);
    try {
      const res = await api.publishEntry(entry._id, { action, platforms: chosen });
      onUpdated(res.entry);
      if (action === "schedule") {
        onNotify(`Scheduled ${chosen.join(", ").toUpperCase()} successfully.`);
      } else {
        const summary = Object.entries(res.results)
          .map(([k, v]) => `${k.toUpperCase()}: ${v.ok ? "Uploaded" : v.error}`)
          .join(" | ");
        const hasErr = Object.values(res.results).some((v) => !v.ok);
        onNotify(summary, hasErr);
      }
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete() {
    if (!entry) return;
    if (!window.confirm(`Delete "${entry.title}" and its attached media file?`)) return;
    try {
      await api.deleteEntry(entry._id);
      onDeleted(entry._id);
      onClose();
      onNotify("Entry deleted.");
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  const activePlatform = tab !== "shared" ? platforms[tab] : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-2xl h-full glass-modal border-l border-gh-borderStrong flex flex-col">
        <div className="px-5 py-4 border-b border-gh-border flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-gh-blue">{entry.contentId}</span>
              <StatusBadge value={entry.overallStatus} />
              {entry.subGroup && (
                <span className="text-[11px] text-gh-muted truncate">{entry.subGroup}</span>
              )}
            </div>
            <h2 className="mt-1 text-base font-bold text-gh-text truncate">{entry.title}</h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={handleDelete}
              title="Delete entry"
              className="p-1.5 rounded-lg text-gh-muted hover:text-gh-red hover:bg-gh-red/10 transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-gh-muted hover:text-gh-text hover:bg-gh-blue/10 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Media Attachment */}
          <div className="rounded-2xl glass-well p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {entry.media.kind === "image" ? (
                  <ImageIcon className="w-4 h-4 text-gh-blue" />
                ) : (
                  <Film className="w-4 h-4 text-gh-blue" />
                )}
                <div>
                  <div className="text-xs font-semibold text-gh-text">
                    {entry.media.attached
                      ? `${entry.media.originalName} (${(entry.media.sizeBytes / (1024 * 1024)).toFixed(2)} MB)`
                      : "No video or image attached"}
                  </div>
                  <div className="text-[11px] text-gh-muted">
                    Supports MP4/MOV video (YT/IG/FB) or PNG/JPG image (IG/FB)
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {entry.media.attached && (
                  <button
                    type="button"
                    onClick={() => void handleDetachMedia()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-gh-red border border-gh-red/30 hover:bg-gh-red/10"
                  >
                    <Trash2 className="w-3 h-3" /> Remove
                  </button>
                )}
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25 transition">
                  <UploadCloud className="w-3.5 h-3.5" />
                  {entry.media.attached ? "Replace Media" : "Attach File"}
                  <input
                    type="file"
                    accept="video/*,image/*"
                    onChange={handleMediaFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {uploadPct !== null && (
              <div className="mt-3">
                <div className="flex justify-between text-[11px] font-mono text-gh-muted mb-1">
                  <span>Streaming media to VPS disk...</span>
                  <span>{uploadPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-gh-blue/15 overflow-hidden">
                  <div className="h-full bg-gh-blue transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
              </div>
            )}

            {entry.media.attached && entry.media.publicUrl && (
              <div className="mt-3 rounded-xl overflow-hidden border border-gh-border bg-black/80 max-h-56 flex justify-center">
                {entry.media.kind === "video" ? (
                  <video src={entry.media.publicUrl} controls className="max-h-56 w-auto" />
                ) : (
                  <img
                    src={entry.media.publicUrl}
                    alt={entry.media.originalName}
                    className="max-h-56 w-auto object-contain"
                  />
                )}
              </div>
            )}
          </div>

          {/* Section Tabs */}
          <div className="flex items-center gap-1.5 border-b border-gh-border pb-2">
            {(["youtube", "instagram", "facebook", "shared"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition ${
                  tab === t
                    ? "bg-gh-blue/15 text-gh-blue border border-gh-blue/30"
                    : "text-gh-muted hover:text-gh-text hover:bg-gh-blue/[0.06]"
                }`}
              >
                {t === "shared" ? "Shared & Script" : t}
              </button>
            ))}
          </div>

          {tab === "shared" ? (
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs text-gh-muted mb-1">Master Title</label>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 text-sm gh-input" />
              </div>
              <div>
                <label className="block text-xs text-gh-muted mb-1">Opening Hook</label>
                <input value={hook} onChange={(e) => setHook(e.target.value)} className="w-full px-3 py-2 text-sm gh-input" />
              </div>
              <div>
                <label className="block text-xs text-gh-muted mb-1">Core Description</label>
                <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 text-sm gh-input" />
              </div>
              <div>
                <label className="block text-xs text-gh-muted mb-1">AI Video Generator Prompt / Script</label>
                <textarea rows={6} value={videoScript} onChange={(e) => setVideoScript(e.target.value)} className="w-full px-3 py-2 text-xs font-mono gh-input" />
              </div>
              <div>
                <label className="block text-xs text-gh-muted mb-1">Notes</label>
                <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm gh-input" />
              </div>
            </div>
          ) : (
            activePlatform && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between p-3 rounded-xl glass-well">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gh-text cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activePlatform.enabled}
                      onChange={(e) => updatePlatformField(tab, "enabled", e.target.checked)}
                    />
                    Enable publishing to {tab.toUpperCase()}
                  </label>

                  <div className="flex items-center gap-2">
                    <StatusBadge value={activePlatform.publishStatus} />
                    {activePlatform.postUrl && (
                      <a
                        href={activePlatform.postUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-gh-blue hover:underline"
                      >
                        View <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {activePlatform.lastError && (
                  <div className="p-2.5 rounded-xl bg-gh-red/15 border border-gh-red/30 text-xs text-gh-red flex items-start justify-between gap-2">
                    <span className="break-words">Last Error: {activePlatform.lastError}</span>
                    <button
                      type="button"
                      onClick={() => updatePlatformField(tab, "lastError", "")}
                      aria-label="Dismiss error"
                      title="Dismiss error"
                      className="p-0.5 rounded-md hover:bg-gh-red/20 text-gh-red shrink-0 transition"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-gh-muted mb-1">
                    {tab === "youtube"
                      ? "YouTube Title (max 100 chars)"
                      : tab === "instagram"
                        ? "Instagram Headline (prepended to caption if not already included)"
                        : `${tab} Title`}
                  </label>
                  <input
                    value={activePlatform.title}
                    maxLength={tab === "youtube" ? 100 : 250}
                    onChange={(e) => updatePlatformField(tab, "title", e.target.value)}
                    className="w-full px-3 py-2 text-sm gh-input"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gh-muted mb-1">
                    {tab === "instagram" ? "Instagram Caption" : "Description"}
                  </label>
                  <textarea
                    rows={4}
                    value={activePlatform.description}
                    placeholder={
                      tab === "instagram"
                        ? "Main Reel/post caption shown on Instagram (max 2,200 chars incl. hashtags)"
                        : ""
                    }
                    onChange={(e) => updatePlatformField(tab, "description", e.target.value)}
                    className="w-full px-3 py-2 text-sm gh-input"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gh-muted mb-1">Tags (`|` or comma separated)</label>
                  <input
                    value={activePlatform.tags.join(" | ")}
                    onChange={(e) =>
                      updatePlatformField(
                        tab,
                        "tags",
                        e.target.value.split(/[|,]/).map((s) => s.trim()).filter(Boolean)
                      )
                    }
                    className="w-full px-3 py-2 text-sm gh-input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-gh-muted mb-1">Media Format</label>
                    <select
                      value={activePlatform.mediaType}
                      onChange={(e) => updatePlatformField(tab, "mediaType", e.target.value)}
                      className="w-full px-3 py-2 text-xs gh-input"
                    >
                      {tab === "youtube" && (
                        <>
                          <option value="short">Short (9:16)</option>
                          <option value="video">Standard Video</option>
                        </>
                      )}
                      {tab === "instagram" && (
                        <>
                          <option value="reel">Reel (Video)</option>
                          <option value="image">Single Image</option>
                          <option value="carousel">Carousel</option>
                        </>
                      )}
                      {tab === "facebook" && (
                        <>
                          <option value="reel">Reel</option>
                          <option value="video">Page Video</option>
                          <option value="image">Page Photo</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-gh-muted mb-1">Visibility</label>
                    <select
                      value={activePlatform.visibility}
                      onChange={(e) => updatePlatformField(tab, "visibility", e.target.value)}
                      className="w-full px-3 py-2 text-xs gh-input"
                    >
                      {tab === "youtube" && (
                        <>
                          <option value="private">Private</option>
                          <option value="unlisted">Unlisted</option>
                          <option value="public">Public</option>
                        </>
                      )}
                      {tab === "instagram" && (
                        <>
                          <option value="public">Public</option>
                          <option value="draft">Draft</option>
                        </>
                      )}
                      {tab === "facebook" && (
                        <>
                          <option value="public">Public</option>
                          <option value="draft">Draft</option>
                          <option value="unlisted">Unlisted</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-gh-muted mb-1">Scheduled Time</label>
                    <input
                      type="datetime-local"
                      value={toDatetimeLocalValue(activePlatform.scheduledAt)}
                      onChange={(e) =>
                        updatePlatformField(
                          tab,
                          "scheduledAt",
                          e.target.value ? new Date(e.target.value).toISOString() : null
                        )
                      }
                      className="w-full px-2.5 py-2 text-xs gh-input font-mono"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl glass-well space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-gh-blue">
                    Channel Development &amp; Reach Options
                  </div>

                  {tab === "youtube" && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div>
                          <label className="block text-gh-muted mb-1">Language</label>
                          <input
                            value={activePlatform.language || "hi"}
                            onChange={(e) => updatePlatformField("youtube", "language", e.target.value)}
                            className="w-full px-2.5 py-1.5 gh-input"
                          />
                        </div>
                        <div>
                          <label className="block text-gh-muted mb-1">Category ID</label>
                          <input
                            value={activePlatform.categoryId || "27"}
                            onChange={(e) => updatePlatformField("youtube", "categoryId", e.target.value)}
                            className="w-full px-2.5 py-1.5 gh-input"
                          />
                        </div>
                        <div>
                          <label className="block text-gh-muted mb-1">Playlist ID</label>
                          <input
                            value={activePlatform.playlistId || ""}
                            onChange={(e) => updatePlatformField("youtube", "playlistId", e.target.value)}
                            placeholder="PLxxxxxxxx"
                            className="w-full px-2.5 py-1.5 gh-input"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-1">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-gh-muted">
                          <input
                            type="checkbox"
                            checked={activePlatform.containsSyntheticMedia ?? true}
                            onChange={(e) =>
                              updatePlatformField("youtube", "containsSyntheticMedia", e.target.checked)
                            }
                          />
                          AI Altered Media
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-gh-muted">
                          <input
                            type="checkbox"
                            checked={activePlatform.madeForKids ?? false}
                            onChange={(e) =>
                              updatePlatformField("youtube", "madeForKids", e.target.checked)
                            }
                          />
                          Made for Kids
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-gh-muted">
                          <input
                            type="checkbox"
                            checked={activePlatform.notifySubscribers ?? true}
                            onChange={(e) =>
                              updatePlatformField("youtube", "notifySubscribers", e.target.checked)
                            }
                          />
                          Notify Subs
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-gh-muted">
                          <input
                            type="checkbox"
                            checked={activePlatform.embeddable ?? true}
                            onChange={(e) =>
                              updatePlatformField("youtube", "embeddable", e.target.checked)
                            }
                          />
                          Embeddable
                        </label>
                      </div>
                    </>
                  )}

                  {tab === "instagram" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-gh-text pt-2">
                        <input
                          type="checkbox"
                          checked={activePlatform.shareToFeed ?? true}
                          onChange={(e) =>
                            updatePlatformField("instagram", "shareToFeed", e.target.checked)
                          }
                        />
                        Share Reel to Profile Grid Feed
                      </label>
                      <div>
                        <label className="block text-gh-muted mb-1">
                          First Comment (Optional — posted as a comment, not caption)
                        </label>
                        <input
                          value={activePlatform.firstComment || ""}
                          onChange={(e) =>
                            updatePlatformField("instagram", "firstComment", e.target.value)
                          }
                          placeholder="Watch Part 1 pinned on our page!"
                          className="w-full px-2.5 py-1.5 gh-input"
                        />
                      </div>
                    </div>
                  )}

                  {tab === "facebook" && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div>
                        <label className="block text-gh-muted mb-1">Location Tag</label>
                        <input
                          value={activePlatform.locationTag || ""}
                          onChange={(e) =>
                            updatePlatformField("facebook", "locationTag", e.target.value)
                          }
                          placeholder="Optional location"
                          className="w-full px-2.5 py-1.5 gh-input"
                        />
                      </div>
                      <div>
                        <label className="block text-gh-muted mb-1">First Comment CTA</label>
                        <input
                          value={activePlatform.firstComment || ""}
                          onChange={(e) =>
                            updatePlatformField("facebook", "firstComment", e.target.value)
                          }
                          placeholder="Follow for daily videos!"
                          className="w-full px-2.5 py-1.5 gh-input"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-gh-border glass-well space-y-2.5">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-gh-muted">Target selection:</span>
            {(["youtube", "instagram", "facebook"] as PlatformKey[]).map((pk) => (
              <label key={pk} className="inline-flex items-center gap-1.5 cursor-pointer text-gh-text">
                <input
                  type="checkbox"
                  checked={selectedTargets[pk]}
                  onChange={(e) =>
                    setSelectedTargets((prev) => ({ ...prev, [pk]: e.target.checked }))
                  }
                />
                <span className="uppercase font-mono text-[11px]">{pk}</span>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              onClick={handleSave}
              disabled={saving || publishing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium glass-panel hover:border-gh-borderStrong text-gh-text transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? "Saving..." : "Save Draft"}
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handlePublishAction("schedule")}
                disabled={saving || publishing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-gh-orange/15 text-gh-orange border border-gh-orange/30 hover:bg-gh-orange/25 transition disabled:opacity-50"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Schedule Selected
              </button>
              <button
                onClick={() => handlePublishAction("publish_now")}
                disabled={saving || publishing || !entry.media.attached}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold slice-gradient-btn"
              >
                <Check className="w-3.5 h-3.5" />
                {publishing ? "Uploading..." : "Upload Now"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
