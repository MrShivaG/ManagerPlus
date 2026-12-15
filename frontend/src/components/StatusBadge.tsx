import type { PlatformKey } from "../types";

const STATUS_MAP: Record<string, string> = {
  published: "bg-gh-green/15 text-gh-green border-gh-green/30",
  ready: "bg-gh-blue/15 text-gh-blue border-gh-blue/30",
  scheduled: "bg-gh-orange/15 text-gh-orange border-gh-orange/30",
  uploading: "bg-gh-blue/20 text-gh-blue border-gh-blue/40 animate-pulse",
  partially_published: "bg-gh-amber/15 text-gh-amber border-gh-amber/30",
  failed: "bg-gh-red/15 text-gh-red border-gh-red/30",
  pending: "glass-well text-gh-muted",
  draft: "glass-well text-gh-muted",
  success: "bg-gh-green/15 text-gh-green border-gh-green/30",
};

export function StatusBadge({ value }: { value: string }) {
  const cls = STATUS_MAP[value] || STATUS_MAP.pending;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${cls}`}
    >
      {value.replace(/_/g, " ")}
    </span>
  );
}

const PLATFORM_LABEL: Record<PlatformKey, { short: string; name: string }> = {
  youtube: { short: "YT", name: "YouTube" },
  instagram: { short: "IG", name: "Instagram" },
  facebook: { short: "FB", name: "Facebook" },
};

export function PlatformPill({
  platform,
  enabled,
  status,
}: {
  platform: PlatformKey;
  enabled: boolean;
  status: string;
}) {
  if (!enabled) {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono text-gh-subtle border border-gh-border opacity-60">
        {PLATFORM_LABEL[platform].short}:off
      </span>
    );
  }
  const cls = STATUS_MAP[status] || STATUS_MAP.pending;
  return (
    <span
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono border ${cls}`}
      title={`${PLATFORM_LABEL[platform].name}: ${status}`}
    >
      {PLATFORM_LABEL[platform].short}:{status === "published" ? "live" : status.slice(0, 5)}
    </span>
  );
}
