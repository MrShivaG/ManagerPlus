import { useEffect, useState } from "react";
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Film,
  FolderUp,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  Upload,
  UploadCloud,
} from "lucide-react";
import { api } from "../api";
import type { ContentEntry, Profile } from "../types";
import { PlatformPill, StatusBadge } from "./StatusBadge";
import { BulkEditModal } from "./BulkEditModal";
import { BulkMediaMapperModal } from "./BulkMediaMapperModal";

interface Props {
  profile: Profile | null;
  entries: ContentEntry[];
  total: number;
  page: number;
  pages: number;
  search: string;
  statusFilter: string;
  mediaFilter: string;
  loading: boolean;
  onSearchChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onMediaFilterChange: (val: string) => void;
  onPageChange: (page: number) => void;
  onOpenEntry: (entry: ContentEntry) => void;
  onReload: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ContentView({
  profile,
  entries,
  total,
  page,
  pages,
  search,
  statusFilter,
  mediaFilter,
  loading,
  onSearchChange,
  onStatusChange,
  onMediaFilterChange,
  onPageChange,
  onOpenEntry,
  onReload,
  onNotify,
}: Props) {
  const [importing, setImporting] = useState(false);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkMediaOpen, setBulkMediaOpen] = useState(false);
  const [bulkRunning, setBulkRunning] = useState(false);

  // Clear cross-profile selections whenever active profile changes
  useEffect(() => {
    setSelectedIds([]);
  }, [profile?._id]);

  if (!profile) {
    return (
      <div className="glass-panel rounded-2xl p-10 text-center">
        <FileSpreadsheet className="w-8 h-8 text-gh-subtle mx-auto mb-2" />
        <h2 className="text-base font-medium text-gh-text">Select or Create a Profile First</h2>
        <p className="text-xs text-gh-muted mt-1">
          Create a profile from Home Dashboard to upload CSV content and attach media.
        </p>
      </div>
    );
  }

  const visibleIds = entries.map((e) => e._id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  function toggleRow(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;
    setImporting(true);
    try {
      const res = await api.uploadCsv(profile._id, file);
      onNotify(
        `CSV imported into ${profile.name}: ${res.importedTotal} rows (${res.inserted} new, ${res.updated} updated).`
      );
      onReload();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setImporting(false);
      e.target.value = "";
    }
  }

  async function handleCreateQuick(e: React.FormEvent) {
    e.preventDefault();
    if (!profile || !newTitle.trim()) return;
    try {
      const res = await api.createEntry({
        profileId: profile._id,
        title: newTitle.trim(),
        description: newDesc.trim(),
      });
      setNewTitle("");
      setNewDesc("");
      setShowNewForm(false);
      onNotify("Created new content item.");
      onReload();
      onOpenEntry(res.entry);
    } catch (err) {
      onNotify((err as Error).message, true);
    }
  }

  async function handleBulkPublish(action: "publish_now" | "schedule") {
    if (!selectedIds.length) return;
    if (
      action === "publish_now" &&
      !window.confirm(
        `Upload ${selectedIds.length} selected entries immediately using each entry's own settings & visibility?`
      )
    ) {
      return;
    }
    setBulkRunning(true);
    try {
      const res = await api.bulkPublishEntries({ entryIds: selectedIds, action });
      onNotify(
        `${action === "schedule" ? "Scheduled" : "Uploaded"} ${res.succeeded}/${res.processed} entries${
          res.failed ? ` (${res.failed} had errors)` : ""
        }.`,
        res.failed > 0
      );
      setSelectedIds([]);
      onReload();
    } catch (err) {
      onNotify((err as Error).message, true);
    } finally {
      setBulkRunning(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-gh-text tracking-tight">
            Content Library — {profile.name}
          </h1>
          <p className="text-xs text-gh-muted mt-0.5">
            {total.toLocaleString()} entries · check multiple rows for bulk actions, or click a row to edit
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.templateCsvUrl()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium glass-panel hover:border-gh-borderStrong text-gh-text transition"
          >
            <Download className="w-3.5 h-3.5 text-gh-blue" />
            CSV Template
          </a>

          <button
            onClick={() => setBulkMediaOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-orange/15 text-gh-orange border border-gh-orange/30 hover:bg-gh-orange/25 transition"
          >
            <FolderUp className="w-3.5 h-3.5" />
            Bulk Media &amp; Map
          </button>

          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25 transition">
            <Upload className="w-3.5 h-3.5" />
            {importing ? "Importing CSV..." : "Upload CSV"}
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={importing}
              onChange={handleCsvFile}
              className="hidden"
            />
          </label>

          <button
            onClick={() => setShowNewForm((s) => !s)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold slice-gradient-btn"
          >
            <Plus className="w-3.5 h-3.5" />
            New Entry
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="glass-panel rounded-2xl px-4 py-2.5 border border-gh-borderStrong flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold text-gh-text">
            <span className="font-mono text-gh-blue">{selectedIds.length}</span> entry(ies) selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setBulkEditOpen(true)}
              disabled={bulkRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-blue/15 text-gh-blue border border-gh-blue/30 hover:bg-gh-blue/25"
            >
              <Layers className="w-3.5 h-3.5" />
              Bulk Edit Common Config
            </button>
            <button
              onClick={() => handleBulkPublish("schedule")}
              disabled={bulkRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-gh-orange/15 text-gh-orange border border-gh-orange/30 hover:bg-gh-orange/25"
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Bulk Schedule
            </button>
            <button
              onClick={() => handleBulkPublish("publish_now")}
              disabled={bulkRunning}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold slice-gradient-btn"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              {bulkRunning ? "Processing..." : "Bulk Upload Now"}
            </button>
            <button
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 text-xs text-gh-muted hover:text-gh-text"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {showNewForm && (
        <form onSubmit={handleCreateQuick} className="glass-panel rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Content title..."
            required
            className="px-3 py-2 text-sm gh-input"
          />
          <input
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short description / caption seed..."
            className="px-3 py-2 text-sm gh-input"
          />
          <div className="flex items-center gap-2">
            <button type="submit" className="px-4 py-2 rounded-xl text-xs font-semibold slice-gradient-btn">
              Create &amp; Edit
            </button>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-2 rounded-lg text-xs text-gh-muted hover:text-gh-text"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="glass-panel rounded-2xl p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-gh-subtle absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by title, content ID, or group..."
            className="w-full pl-8 pr-3 py-1.5 text-xs gh-input"
          />
        </div>

        <select value={statusFilter} onChange={(e) => onStatusChange(e.target.value)} className="px-3 py-1.5 text-xs gh-input">
          <option value="all">Status: All</option>
          <option value="draft">Draft</option>
          <option value="ready">Ready (Media Attached)</option>
          <option value="scheduled">Scheduled</option>
          <option value="published">Published</option>
          <option value="failed">Failed</option>
        </select>

        <select value={mediaFilter} onChange={(e) => onMediaFilterChange(e.target.value)} className="px-3 py-1.5 text-xs gh-input">
          <option value="all">Media: All</option>
          <option value="attached">With Media</option>
          <option value="missing">Missing Media</option>
        </select>
      </div>

      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gh-border text-[11px] font-semibold text-gh-muted glass-well">
                <th className="py-2.5 px-3 w-9">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleAllVisible}
                    aria-label="Select all visible entries"
                  />
                </th>
                <th className="py-2.5 px-3">ID</th>
                <th className="py-2.5 px-3">Title &amp; Category</th>
                <th className="py-2.5 px-3">Media</th>
                <th className="py-2.5 px-3">Targets</th>
                <th className="py-2.5 px-3">Next Schedule</th>
                <th className="py-2.5 px-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gh-border text-xs">
              {loading && entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gh-muted">
                    Loading content entries...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-gh-muted">
                    No entries found. Upload a CSV (such as <code>ai_topics_master.csv</code>) to populate this profile.
                  </td>
                </tr>
              ) : (
                entries.map((item) => {
                  const checked = selectedIds.includes(item._id);
                  const nextDates = [
                    item.platforms.youtube.enabled ? item.platforms.youtube.scheduledAt : null,
                    item.platforms.instagram.enabled ? item.platforms.instagram.scheduledAt : null,
                    item.platforms.facebook.enabled ? item.platforms.facebook.scheduledAt : null,
                  ]
                    .filter((d): d is string => Boolean(d))
                    .sort();

                  return (
                    <tr
                      key={item._id}
                      onClick={() => onOpenEntry(item)}
                      className={`hover:bg-gh-blue/[0.05] cursor-pointer transition ${
                        checked ? "bg-gh-blue/[0.09]" : ""
                      }`}
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRow(item._id)}
                          aria-label={`Select ${item.contentId}`}
                        />
                      </td>
                      <td className="py-3 px-3 font-mono text-gh-blue whitespace-nowrap">
                        {item.contentId}
                      </td>
                      <td className="py-3 px-3 max-w-sm">
                        <div className="font-semibold text-gh-text truncate">{item.title}</div>
                        <div className="text-[11px] text-gh-muted truncate">
                          {item.subGroup || item.groupName || "General"}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {item.media.attached ? (
                          <span className="inline-flex items-center gap-1 text-gh-green font-mono text-[11px]">
                            {item.media.kind === "image" ? (
                              <ImageIcon className="w-3.5 h-3.5" />
                            ) : (
                              <Film className="w-3.5 h-3.5" />
                            )}
                            {item.media.kind}
                          </span>
                        ) : (
                          <span className="text-gh-subtle font-mono text-[11px]">missing</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1">
                          <PlatformPill
                            platform="youtube"
                            enabled={item.platforms.youtube.enabled}
                            status={item.platforms.youtube.publishStatus}
                          />
                          <PlatformPill
                            platform="instagram"
                            enabled={item.platforms.instagram.enabled}
                            status={item.platforms.instagram.publishStatus}
                          />
                          <PlatformPill
                            platform="facebook"
                            enabled={item.platforms.facebook.enabled}
                            status={item.platforms.facebook.publishStatus}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-gh-muted whitespace-nowrap">
                        {nextDates[0]
                          ? new Date(nextDates[0]).toLocaleString(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "—"}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <StatusBadge value={item.overallStatus} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-gh-border flex items-center justify-between text-xs text-gh-muted">
          <span>
            Page {page} of {pages} ({total.toLocaleString()} items)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onPageChange(Math.max(1, page - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-gh-border hover:border-gh-borderStrong disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => onPageChange(Math.min(pages, page + 1))}
              disabled={page >= pages}
              className="p-1.5 rounded-lg border border-gh-border hover:border-gh-borderStrong disabled:opacity-40"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <BulkEditModal
        open={bulkEditOpen}
        entryIds={selectedIds}
        onClose={() => setBulkEditOpen(false)}
        onApplied={() => {
          setSelectedIds([]);
          onReload();
        }}
        onNotify={onNotify}
      />

      <BulkMediaMapperModal
        open={bulkMediaOpen}
        profileId={profile._id}
        profileName={profile.name}
        onClose={() => setBulkMediaOpen(false)}
        onApplied={onReload}
        onNotify={onNotify}
      />
    </div>
  );
}
