export type PlatformKey = "youtube" | "instagram" | "facebook";
export type PublishStatus = "pending" | "scheduled" | "uploading" | "published" | "failed";

export interface ProfileStats {
  total: number;
  ready: number;
  scheduled: number;
  published: number;
}

export interface GrowthSettings {
  defaultLanguage: string;
  defaultPlaylistId: string;
  defaultCategoryId: string;
  defaultHashtags: string;
  defaultUploadTime: string;
  madeForKids: boolean;
  containsSyntheticMedia: boolean;
  notifySubscribers: boolean;
}

export interface Profile {
  _id: string;
  name: string;
  slug: string;
  description: string;
  defaultTimezone: string;
  autoCleanupPublishedMedia: boolean;
  growthSettings: GrowthSettings;
  accounts: {
    youtube: {
      connected: boolean;
      channelId: string;
      channelTitle: string;
      channelHandle: string;
      thumbnailUrl: string;
      hasRefreshToken: boolean;
      defaultVisibility: "public" | "unlisted" | "private";
      defaultCategoryId: string;
      lastCheckedAt: string | null;
      lastError: string;
    };
    instagram: {
      connected: boolean;
      igUserId: string;
      username: string;
      linkedPageId: string;
      hasAccessToken: boolean;
      defaultVisibility: "public" | "draft";
      lastCheckedAt: string | null;
      lastError: string;
    };
    facebook: {
      connected: boolean;
      pageId: string;
      pageName: string;
      hasAccessToken: boolean;
      defaultVisibility: "public" | "draft" | "unlisted";
      lastCheckedAt: string | null;
      lastError: string;
    };
  };
  stats?: ProfileStats;
}

export interface PlatformTarget {
  enabled: boolean;
  title: string;
  description: string;
  tags: string[];
  mediaType: string;
  categoryId?: string;
  visibility: string;
  scheduledAt: string | null;
  publishStatus: PublishStatus;
  postId: string;
  postUrl: string;
  publishedAt: string | null;
  lastError: string;
  playlistId?: string;
  language?: string;
  madeForKids?: boolean;
  containsSyntheticMedia?: boolean;
  notifySubscribers?: boolean;
  license?: "youtube" | "creativeCommon";
  embeddable?: boolean;
  firstComment?: string;
  shareToFeed?: boolean;
  locationTag?: string;
}

export interface ContentEntry {
  _id: string;
  profileId: string;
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
  extraMetadata?: Record<string, string>;
  media: {
    attached: boolean;
    kind: "none" | "video" | "image";
    originalName: string;
    storedFilename: string;
    mimeType: string;
    sizeBytes: number;
    publicUrl: string;
  };
  platforms: {
    youtube: PlatformTarget;
    instagram: PlatformTarget;
    facebook: PlatformTarget;
  };
  overallStatus: "draft" | "ready" | "scheduled" | "partially_published" | "published" | "failed";
}

export interface UpcomingJob {
  entryId: string;
  contentId: string;
  title: string;
  profileId: string;
  profileName: string;
  platform: PlatformKey;
  scheduledAt: string;
  visibility: string;
  mediaAttached: boolean;
  mediaKind: string;
}

export interface PublishLog {
  _id: string;
  profileId: string;
  entryId: string;
  contentId: string;
  entryTitle: string;
  platform: PlatformKey;
  mode: "manual" | "scheduled";
  status: "success" | "failed";
  message: string;
  postUrl: string;
  createdAt: string;
}

export interface DashboardResponse {
  profiles: Profile[];
  kpis: {
    totalProfiles: number;
    totalEntries: number;
    mediaReadyCount: number;
    scheduledEntries: number;
    publishedEntries: number;
    failedEntries: number;
    upcomingJobCount: number;
  };
  upcomingJobs: UpcomingJob[];
  recentLogs: PublishLog[];
  system: {
    scheduler: {
      isTickRunning: boolean;
      lastTickAt: string | null;
      lastTickSummary: string;
    };
    rssMb: number;
    mediaUsedMb: number;
    mediaFiles: number;
  };
}

export interface HealthResponse {
  ok: boolean;
  db: { connected: boolean; readyState: number };
  credentials: {
    youtubeOAuthConfigured: boolean;
    metaOAuthConfigured: boolean;
  };
  resources: {
    rssMb: number;
    heapUsedMb: number;
    mediaFiles: number;
    mediaUsedMb: number;
  };
  publicBackendUrl: string;
}

export interface BulkUploadedFile {
  storedFilename: string;
  originalName: string;
  kind: "video" | "image";
  mimeType: string;
  sizeBytes: number;
  publicUrl: string;
  suggestedEntryId: string;
}

export interface EntrySummaryOption {
  _id: string;
  seq: number;
  contentId: string;
  title: string;
  hasMedia: boolean;
}
