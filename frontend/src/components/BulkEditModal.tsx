import { useState } from "react";
import { CalendarClock, Layers, Sparkles, X } from "lucide-react";
import { api } from "../api";
import type { PlatformKey } from "../types";

interface Props {
  open: boolean;
  entryIds: string[];
  onClose: () => void;
  onApplied: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function BulkEditModal({ open, entryIds, onClose, onApplied, onNotify }: Props) {
  const [ytEnabled, setYtEnabled] = useState<"" | "true" | "false">("");
  const [ytVisibility, setYtVisibility] = useState("");
  const [ytMediaType, setYtMediaType] = useState("");
  const [ytCategoryId, setYtCategoryId] = useState("");
  const [ytLanguage, setYtLanguage] = useState("");
  const [ytPlaylistId, setYtPlaylistId] = useState("");
  const [ytSynthetic, setYtSynthetic] = useState<"" | "true" | "false">("");
  const [ytKids, setYtKids] = useState<"" | "true" | "false">("");

  const [igEnabled, setIgEnabled] = useState<"" | "true" | "false">("");
  const [igVisibility, setIgVisibility] = useState("");
  const [igShareFeed, setIgShareFeed] = useState<"" | "true" | "false">("");

  const [fbEnabled, setFbEnabled] = useState<"" | "true" | "false">("");
  const [fbVisibility, setFbVisibility] = useState("");

  const [firstComment, setFirstComment] = useState("");
  const [tagsAppend, setTagsAppend] = useState("");

  const [enableStagger, setEnableStagger] = useState(false);
  const [startAt, setStartAt] = useState("");
  const [intervalHours, setIntervalHours] = useState(24);
  const [planPlatforms, setPlanPlatforms] = useState<Record<PlatformKey, boolean>>({
    youtube: true,
    instagram: true,
    facebook: true,
  });

  const [saving, setSaving] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const yt: Record<string, any> = {};
      if (ytEnabled) yt.enabled = ytEnabled === "true";
      if (ytVisibility) yt.visibility = ytVisibility;
      if (ytMediaType) yt.mediaType = ytMediaType;
      if (ytCategoryId) yt.categoryId = ytCategoryId;
      if (ytLanguage) yt.language = ytLanguage;
      if (ytPlaylistId.trim()) yt.playlistId = ytPlaylistId.trim();
      if (ytSynthetic) yt.containsSyntheticMedia = ytSynthetic === "true";
      if (ytKids) yt.madeForKids = ytKids === "true";
      if (firstComment.trim()) yt.firstComment = firstComment.trim();

      const ig: Record<string, any> = {};
      if (igEnabled) ig.enabled = igEnabled === "true";
      if (igVisibility) ig.visibility = igVisibility;
      if (igShareFeed) ig.shareToFeed = igShareFeed === "true";
      if (firstComment.trim()) ig.firstComment = firstComment.trim();

      const fb: Record<string, any> = {};
      if (fbEnabled) fb.enabled = fbEnabled === "true";
      if (fbVisibility) fb.visibility = fbVisibility;

      const selectedPlats = (["youtube", "instagram", "facebook"] as PlatformKey[]).filter(
        (k) => planPlatforms[k]
      );

      await api.bulkEditEntries({
        entryIds,
        platforms: { youtube: yt, instagram: ig, facebook: fb },
        tagsAppend: tagsAppend
          .split(/[|,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        ...(enableStagger && startAt
          ? {
              schedulePlan: {
                startAt: new Date(startAt).toISOString(),
                intervalHours,
                platforms: selectedPlats,
              },
            }
          : {}),
      });

      onApplied();
      onClose();
      onNotify(`Updated common configuration on ${entryIds.length} entries.`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto glass-modal rounded-3xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-gh-blue" />
            <h3 className="text-sm font-semibold text-gh-text">
              Bulk Edit Common Config ({entryIds.length} selected entries)
            </h3>
          </div>
          <button type="button" onClick={onClose} className="text-gh-muted hover:text-gh-text">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-gh-muted">
          Leave any dropdown on <em>Unchanged</em> to preserve each entry&apos;s existing settings.
        </p>

        <div className="p-3.5 rounded-2xl glass-well space-y-3">
          <div className="text-xs font-semibold text-gh-red">YouTube Settings</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <select value={ytEnabled} onChange={(e) => setYtEnabled(e.target.value as any)} className="px-2.5 py-1.5 gh-input">
              <option value="">Enabled: Unchanged</option>
              <option value="true">Enable YT</option>
              <option value="false">Disable YT</option>
            </select>
            <select value={ytVisibility} onChange={(e) => setYtVisibility(e.target.value)} className="px-2.5 py-1.5 gh-input">
              <option value="">Visibility: Unchanged</option>
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
            <select value={ytMediaType} onChange={(e) => setYtMediaType(e.target.value)} className="px-2.5 py-1.5 gh-input">
              <option value="">Format: Unchanged</option>
              <option value="short">Short (9:16)</option>
              <option value="video">Standard Video</option>
            </select>
            <input
              value={ytLanguage}
              onChange={(e) => setYtLanguage(e.target.value)}
              placeholder="Language (hi / en)"
              className="px-2.5 py-1.5 gh-input"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
            <input
              value={ytCategoryId}
              onChange={(e) => setYtCategoryId(e.target.value)}
              placeholder="Category ID (27)"
              className="px-2.5 py-1.5 gh-input"
            />
            <input
              value={ytPlaylistId}
              onChange={(e) => setYtPlaylistId(e.target.value)}
              placeholder="Playlist ID (optional)"
              className="px-2.5 py-1.5 gh-input"
            />
            <select value={ytSynthetic} onChange={(e) => setYtSynthetic(e.target.value as any)} className="px-2.5 py-1.5 gh-input">
              <option value="">AI Altered: Unchanged</option>
              <option value="true">Synthetic Media: Yes</option>
              <option value="false">Synthetic Media: No</option>
            </select>
            <select value={ytKids} onChange={(e) => setYtKids(e.target.value as any)} className="px-2.5 py-1.5 gh-input">
              <option value="">Kids Flag: Unchanged</option>
              <option value="false">Not Made for Kids</option>
              <option value="true">Made for Kids</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl glass-well space-y-2.5">
            <div className="text-xs font-semibold text-gh-orange">Instagram Settings</div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <select value={igEnabled} onChange={(e) => setIgEnabled(e.target.value as any)} className="px-2 py-1.5 gh-input">
                <option value="">State</option>
                <option value="true">On</option>
                <option value="false">Off</option>
              </select>
              <select value={igVisibility} onChange={(e) => setIgVisibility(e.target.value)} className="px-2 py-1.5 gh-input">
                <option value="">Visibility</option>
                <option value="public">Public</option>
                <option value="draft">Draft</option>
              </select>
              <select value={igShareFeed} onChange={(e) => setIgShareFeed(e.target.value as any)} className="px-2 py-1.5 gh-input">
                <option value="">Grid Feed</option>
                <option value="true">Show Grid</option>
                <option value="false">Reels Only</option>
              </select>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl glass-well space-y-2.5">
            <div className="text-xs font-semibold text-gh-blue">Facebook Settings</div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <select value={fbEnabled} onChange={(e) => setFbEnabled(e.target.value as any)} className="px-2 py-1.5 gh-input">
                <option value="">State: Unchanged</option>
                <option value="true">Enable FB</option>
                <option value="false">Disable FB</option>
              </select>
              <select value={fbVisibility} onChange={(e) => setFbVisibility(e.target.value)} className="px-2 py-1.5 gh-input">
                <option value="">Visibility: Unchanged</option>
                <option value="public">Public</option>
                <option value="draft">Draft</option>
                <option value="unlisted">Unlisted</option>
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-gh-muted mb-1">Append Tags Across Selected</label>
            <input
              value={tagsAppend}
              onChange={(e) => setTagsAppend(e.target.value)}
              placeholder="e.g. AIShorts | LearnAI"
              className="w-full px-3 py-2 gh-input"
            />
          </div>
          <div>
            <label className="block text-gh-muted mb-1">Common First / Pinned Comment CTA</label>
            <input
              value={firstComment}
              onChange={(e) => setFirstComment(e.target.value)}
              placeholder="e.g. Subscribe & check part 1 in playlist!"
              className="w-full px-3 py-2 gh-input"
            />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-gh-blue/10 border border-gh-blue/25 space-y-2.5">
          <label className="flex items-center gap-2 text-xs font-semibold text-gh-text cursor-pointer">
            <input
              type="checkbox"
              checked={enableStagger}
              onChange={(e) => setEnableStagger(e.target.checked)}
            />
            <CalendarClock className="w-3.5 h-3.5 text-gh-blue" />
            Auto-Stagger Schedule Across Selected Entries
          </label>

          {enableStagger && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-1">
              <div>
                <label className="block text-gh-muted mb-1">First Upload Time</label>
                <input
                  type="datetime-local"
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  required={enableStagger}
                  className="w-full px-2.5 py-1.5 gh-input font-mono"
                />
              </div>
              <div>
                <label className="block text-gh-muted mb-1">Spacing (Hours)</label>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={intervalHours}
                  onChange={(e) => setIntervalHours(Number(e.target.value) || 24)}
                  className="w-full px-2.5 py-1.5 gh-input font-mono"
                />
              </div>
              <div>
                <label className="block text-gh-muted mb-1">Apply Schedule To</label>
                <div className="flex items-center gap-3 pt-1.5">
                  {(["youtube", "instagram", "facebook"] as PlatformKey[]).map((pk) => (
                    <label key={pk} className="inline-flex items-center gap-1 cursor-pointer uppercase font-mono">
                      <input
                        type="checkbox"
                        checked={planPlatforms[pk]}
                        onChange={(e) =>
                          setPlanPlatforms((prev) => ({ ...prev, [pk]: e.target.checked }))
                        }
                      />
                      {pk.slice(0, 2)}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs text-gh-muted hover:text-gh-text">
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold slice-gradient-btn"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {saving ? "Applying..." : `Apply to ${entryIds.length} Entries`}
          </button>
        </div>
      </form>
    </div>
  );
}
