import { useState } from "react";
import { Check, Film, Image as ImageIcon, Link2, UploadCloud, X } from "lucide-react";
import { api } from "../api";
import type { BulkUploadedFile, EntrySummaryOption } from "../types";

interface Props {
  open: boolean;
  profileId: string | null;
  profileName?: string;
  onClose: () => void;
  onApplied: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function BulkMediaMapperModal({
  open,
  profileId,
  profileName,
  onClose,
  onApplied,
  onNotify,
}: Props) {
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<BulkUploadedFile[]>([]);
  const [entries, setEntries] = useState<EntrySummaryOption[]>([]);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [applying, setApplying] = useState(false);

  if (!open || !profileId) return null;

  async function handleFilesSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = Array.from(e.target.files || []);
    if (!fileList.length || !profileId) return;
    setUploadPct(0);
    try {
      const res = await api.bulkUploadMedia(profileId, fileList, setUploadPct);
      setUploadedFiles((prev) => [...prev, ...res.files]);
      setEntries(res.entries);
      setMappings((prev) => {
        const next = { ...prev };
        for (const f of res.files) {
          if (f.suggestedEntryId) next[f.storedFilename] = f.suggestedEntryId;
        }
        return next;
      });
      onNotify(`Uploaded ${res.files.length} files. Review & confirm entry mappings.`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setUploadPct(null);
      e.target.value = "";
    }
  }

  function autoAssignSequentially() {
    const missing = entries.filter((e) => !e.hasMedia);
    const next: Record<string, string> = {};
    uploadedFiles.forEach((f, idx) => {
      if (missing[idx]) next[f.storedFilename] = missing[idx]._id;
    });
    setMappings(next);
  }

  async function handleDiscardAndClose() {
    if (profileId && uploadedFiles.length > 0) {
      try {
        await api.discardBulkMedia(
          profileId,
          uploadedFiles.map((f) => f.storedFilename)
        );
      } catch {
        // best-effort cleanup
      }
    }
    setUploadedFiles([]);
    setMappings({});
    onClose();
  }

  async function handleApply() {
    if (!profileId) return;
    const payload = uploadedFiles
      .map((f) => ({
        entryId: mappings[f.storedFilename] || "",
        storedFilename: f.storedFilename,
        originalName: f.originalName,
        kind: f.kind,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
      }))
      .filter((m) => Boolean(m.entryId));

    const discardFilenames = uploadedFiles
      .filter((f) => !mappings[f.storedFilename])
      .map((f) => f.storedFilename);

    if (!payload.length) {
      onNotify("Map at least one file to an entry first.", true);
      return;
    }

    setApplying(true);
    try {
      const res = await api.applyMediaMap(profileId, payload, discardFilenames);
      onApplied();
      setUploadedFiles([]);
      setMappings({});
      onClose();
      onNotify(`Mapped and attached ${res.applied} media file(s).`);
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setApplying(false);
    }
  }

  const mappedCount = Object.values(mappings).filter(Boolean).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 dark:bg-black/60 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col glass-modal rounded-3xl">
        <div className="px-5 py-4 border-b border-gh-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-gh-blue" />
            <div>
              <h3 className="text-sm font-semibold text-gh-text">
                Bulk Upload &amp; Map Media — {profileName}
              </h3>
              <p className="text-[11px] text-gh-muted">
                Name files with IDs like <code>AI-0001.mp4</code> or <code>0001.mp4</code> for auto-matching, or pick manually.
              </p>
            </div>
          </div>
          <button onClick={() => void handleDiscardAndClose()} className="text-gh-muted hover:text-gh-text">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <label className="flex flex-col items-center justify-center py-6 px-4 rounded-2xl border border-dashed border-gh-borderStrong glass-well hover:border-gh-blue cursor-pointer transition">
            <UploadCloud className="w-7 h-7 text-gh-blue mb-2" />
            <span className="text-xs font-medium text-gh-text">
              Click to select up to 40 videos / images at once
            </span>
            <span className="text-[11px] text-gh-subtle mt-0.5">
              Streamed directly to VPS storage without buffering in RAM
            </span>
            <input
              type="file"
              multiple
              accept="video/*,image/*"
              onChange={handleFilesSelected}
              className="hidden"
            />
          </label>

          {uploadPct !== null && (
            <div>
              <div className="flex justify-between text-[11px] font-mono text-gh-muted mb-1">
                <span>Streaming batch to VPS disk...</span>
                <span>{uploadPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-gh-blue/15 overflow-hidden">
                <div className="h-full bg-gh-blue transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
            </div>
          )}

          {uploadedFiles.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-gh-text">
                  {uploadedFiles.length} file(s) uploaded · {mappedCount} mapped
                </span>
                <button
                  type="button"
                  onClick={autoAssignSequentially}
                  className="text-xs text-gh-blue hover:underline"
                >
                  Auto-fill sequentially into entries missing media
                </button>
              </div>

              <div className="divide-y divide-gh-border rounded-2xl glass-well">
                {uploadedFiles.map((f) => (
                  <div key={f.storedFilename} className="p-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {f.kind === "image" ? (
                        <ImageIcon className="w-4 h-4 text-gh-orange shrink-0" />
                      ) : (
                        <Film className="w-4 h-4 text-gh-blue shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-gh-text truncate">{f.originalName}</div>
                        <div className="text-[11px] font-mono text-gh-subtle">
                          {(f.sizeBytes / (1024 * 1024)).toFixed(2)} MB · {f.kind}
                        </div>
                      </div>
                    </div>

                    <select
                      value={mappings[f.storedFilename] || ""}
                      onChange={(e) =>
                        setMappings((prev) => ({ ...prev, [f.storedFilename]: e.target.value }))
                      }
                      className="w-full sm:w-72 px-2.5 py-1.5 text-xs gh-input"
                    >
                      <option value="">-- Skip &amp; remove file --</option>
                      {entries.map((ent) => (
                        <option key={ent._id} value={ent._id}>
                          {ent.contentId} — {ent.title.slice(0, 48)}
                          {ent.hasMedia ? " [has media]" : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-gh-border flex justify-end gap-2">
          <button
            onClick={() => void handleDiscardAndClose()}
            className="px-3 py-1.5 text-xs text-gh-muted hover:text-gh-text"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            disabled={applying || mappedCount === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold slice-gradient-btn"
          >
            <Check className="w-3.5 h-3.5" />
            {applying ? "Attaching..." : `Attach ${mappedCount} Mapped File(s)`}
          </button>
        </div>
      </div>
    </div>
  );
}
