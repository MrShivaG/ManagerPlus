import { parse } from "csv-parse/sync";

export interface ParsedCsvEntry {
  seq: number;
  contentId: string;
  channel: string;
  groupNum: number;
  groupName: string;
  subGroup: string;
  level: string;
  contentType: string;
  title: string;
  hook: string;
  description: string;
  tags: string[];
  notes: string;
  videoScript: string;
  extraMetadata: Record<string, string>;
  platforms: {
    youtube: {
      enabled: boolean;
      title: string;
      description: string;
      tags: string[];
      mediaType: string;
      categoryId: string;
      visibility: string;
      scheduledAt: Date | null;
      publishStatus: "pending" | "scheduled";
    };
    instagram: {
      enabled: boolean;
      title: string;
      description: string;
      tags: string[];
      mediaType: string;
      visibility: string;
      scheduledAt: Date | null;
      publishStatus: "pending" | "scheduled";
    };
    facebook: {
      enabled: boolean;
      title: string;
      description: string;
      tags: string[];
      mediaType: string;
      visibility: string;
      scheduledAt: Date | null;
      publishStatus: "pending" | "scheduled";
    };
  };
}

const KNOWN_STANDARD_COLS = new Set([
  "seq",
  "content_id",
  "channel",
  "group_num",
  "group_name",
  "sub_group",
  "level",
  "content_type",
  "title",
  "hook",
  "description",
  "tags",
  "status",
  "scheduled_date",
  "upload_time",
  "platform_url",
  "notes",
  "video_script",
  "yt_enabled",
  "yt_title",
  "yt_description",
  "yt_tags",
  "yt_media_type",
  "yt_category_id",
  "yt_visibility",
  "yt_scheduled_at",
  "yt_publish_status",
  "yt_post_url",
  "ig_enabled",
  "ig_title",
  "ig_description",
  "ig_tags",
  "ig_media_type",
  "ig_visibility",
  "ig_scheduled_at",
  "ig_publish_status",
  "ig_post_url",
  "fb_enabled",
  "fb_title",
  "fb_description",
  "fb_tags",
  "fb_media_type",
  "fb_visibility",
  "fb_scheduled_at",
  "fb_publish_status",
  "fb_post_url",
]);

function splitTags(raw: string | undefined): string[] {
  if (!raw) return [];
  const sep = raw.includes("|") ? "|" : ",";
  return raw
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseBool(raw: string | undefined, fallback = true): boolean {
  if (raw === undefined || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  return !["false", "0", "no", "off"].includes(v);
}

function parseScheduleDate(
  rawDate: string | undefined,
  fallbackTime?: string,
  defaultTzOffset = "+05:30"
): Date | null {
  const s = (rawDate || "").trim();
  if (!s) return null;
  let candidate = s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const t = (fallbackTime || "").trim() || "09:00";
    candidate = `${s}T${t.length === 5 ? `${t}:00` : t}`;
  } else if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s)) {
    candidate = s.replace(/\s+/, "T");
  }
  // Append profile timezone offset when CSV omits Z / +/-HH:MM (crucial on UTC Linux VPS)
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(candidate)) {
    candidate = `${candidate}${defaultTzOffset}`;
  }
  const dt = new Date(candidate);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

/** Parse a standardized or generic CSV buffer into ContentEntry payloads. */
export function parseUploadCsv(csvText: string, defaultTzOffset = "+05:30"): ParsedCsvEntry[] {
  const cleaned = csvText.replace(/^\uFEFF/, "");
  const records = parse(cleaned, {
    columns: (headers: string[]) => headers.map((h) => h.trim().toLowerCase()),
    skip_empty_lines: true,
    relax_quotes: true,
    trim: true,
  }) as Record<string, string>[];

  return records
    .map((row, idx): ParsedCsvEntry | null => {
      const title = row.title || row.yt_title || row.ig_title || row.fb_title || "";
      if (!title.trim()) return null;

      const baseTags = splitTags(row.tags);
      const baseDesc = row.description || "";
      const fallbackDate = row.scheduled_date || "";
      const fallbackTime = row.upload_time || "";

      const ytSched = parseScheduleDate(row.yt_scheduled_at || fallbackDate, fallbackTime, defaultTzOffset);
      const igSched = parseScheduleDate(row.ig_scheduled_at || fallbackDate, fallbackTime, defaultTzOffset);
      const fbSched = parseScheduleDate(row.fb_scheduled_at || fallbackDate, fallbackTime, defaultTzOffset);

      const extraMetadata: Record<string, string> = {};
      for (const [k, v] of Object.entries(row)) {
        if (!KNOWN_STANDARD_COLS.has(k) && v !== undefined && v !== "") {
          extraMetadata[k] = v;
        }
      }

      const ytTitle = (row.yt_title || title).trim();
      const igTitle = (row.ig_title || title).trim();
      const fbTitle = (row.fb_title || title).trim();

      return {
        seq: Number(row.seq) || idx + 1,
        contentId: row.content_id || `ITEM-${String(idx + 1).padStart(4, "0")}`,
        channel: row.channel || "",
        groupNum: Number(row.group_num) || 0,
        groupName: row.group_name || "",
        subGroup: row.sub_group || "",
        level: row.level || "",
        contentType: row.content_type || "",
        title: title.trim(),
        hook: row.hook || "",
        description: baseDesc,
        tags: baseTags,
        notes: row.notes || "",
        videoScript: row.video_script || "",
        extraMetadata,
        platforms: {
          youtube: {
            enabled: parseBool(row.yt_enabled, true),
            title: ytTitle.length > 100 ? `${ytTitle.slice(0, 97)}...` : ytTitle,
            description: row.yt_description || baseDesc,
            tags: splitTags(row.yt_tags).length ? splitTags(row.yt_tags) : baseTags,
            mediaType: (row.yt_media_type || "short").toLowerCase(),
            categoryId: row.yt_category_id || "27",
            visibility: (row.yt_visibility || "private").toLowerCase(),
            scheduledAt: ytSched,
            publishStatus: ytSched ? "scheduled" : "pending",
          },
          instagram: {
            enabled: parseBool(row.ig_enabled, true),
            title: igTitle,
            description: row.ig_description || baseDesc,
            tags: splitTags(row.ig_tags).length ? splitTags(row.ig_tags) : baseTags,
            mediaType: (row.ig_media_type || "reel").toLowerCase(),
            visibility: (row.ig_visibility || "public").toLowerCase(),
            scheduledAt: igSched,
            publishStatus: igSched ? "scheduled" : "pending",
          },
          facebook: {
            enabled: parseBool(row.fb_enabled, true),
            title: fbTitle,
            description: row.fb_description || baseDesc,
            tags: splitTags(row.fb_tags).length ? splitTags(row.fb_tags) : baseTags,
            mediaType: (row.fb_media_type || "reel").toLowerCase(),
            visibility: (row.fb_visibility || "public").toLowerCase(),
            scheduledAt: fbSched,
            publishStatus: fbSched ? "scheduled" : "pending",
          },
        },
      };
    })
    .filter((item): item is ParsedCsvEntry => item !== null);
}

export const UNIVERSAL_CSV_HEADERS = [
  "seq",
  "content_id",
  "group_num",
  "group_name",
  "sub_group",
  "level",
  "content_type",
  "title",
  "hook",
  "description",
  "tags",
  "notes",
  "video_script",
  "yt_enabled",
  "yt_title",
  "yt_description",
  "yt_tags",
  "yt_media_type",
  "yt_category_id",
  "yt_visibility",
  "yt_scheduled_at",
  "ig_enabled",
  "ig_title",
  "ig_description",
  "ig_tags",
  "ig_media_type",
  "ig_visibility",
  "ig_scheduled_at",
  "fb_enabled",
  "fb_title",
  "fb_description",
  "fb_tags",
  "fb_media_type",
  "fb_visibility",
  "fb_scheduled_at",
];

/** Generate a downloadable CSV template with sample row. */
export function buildUniversalCsvTemplate(): string {
  const sample = [
    "1",
    "POST-0001",
    "1",
    "Core Concepts",
    "Foundations",
    "Beginner",
    "Concept",
    "What Is Artificial Intelligence?",
    "Har smart software AI nahi hota!",
    "Short explanation of how AI learns patterns from data instead of rigid rules.",
    "AI | ArtificialIntelligence | Tech",
    "Attach vertical 9:16 MP4 clip before scheduling.",
    "Paste final multi-turn AI video generator prompt here.",
    "true",
    "Artificial Intelligence Explained in 36s #Shorts",
    "Har smart software AI nahi hota! Understand AI in simple Hinglish. #AI #Shorts",
    "AI | ArtificialIntelligence | Shorts | TechHindi",
    "short",
    "27",
    "public",
    "2026-12-20T18:00:00+05:30",
    "true",
    "What Is AI?",
    "Har smart software AI nahi hota! Save this Reel for AI basics. #AI #Reels",
    "AI | ArtificialIntelligence | Reels | LearnAI",
    "reel",
    "public",
    "2026-12-20T19:00:00+05:30",
    "true",
    "Artificial Intelligence Explained",
    "Normal code follows rules, AI learns patterns from data! #AI #Technology",
    "AI | Technology | MachineLearning",
    "reel",
    "public",
    "2026-12-20T20:00:00+05:30",
  ];
  const esc = (val: string) => `"${val.replace(/"/g, '""')}"`;
  return `\uFEFF${UNIVERSAL_CSV_HEADERS.join(",")}\n${sample.map(esc).join(",")}\n`;
}
