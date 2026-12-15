import type {
  BulkUploadedFile,
  ContentEntry,
  DashboardResponse,
  EntrySummaryOption,
  GrowthSettings,
  HealthResponse,
  PlatformKey,
  Profile,
} from "./types";

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:4005").replace(/\/+$/, "");
const API_KEY = import.meta.env.VITE_STUDIO_API_KEY || "";
const TOKEN_STORAGE_KEY = "managerplus_session_token";
const LEGACY_TOKEN_STORAGE_KEY = "channelhub_session_token";

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

export function getStoredToken(): string {
  return (
    localStorage.getItem(TOKEN_STORAGE_KEY) ||
    localStorage.getItem(LEGACY_TOKEN_STORAGE_KEY) ||
    ""
  );
}

export function setStoredToken(token: string) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(LEGACY_TOKEN_STORAGE_KEY);
  }
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { ...(extra || {}) };
  if (API_KEY) h["x-studio-key"] = API_KEY;
  const tok = getStoredToken();
  if (tok) h.Authorization = `Bearer ${tok}`;
  return h;
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: buildHeaders({
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    setStoredToken("");
    unauthorizedHandler?.();
  }
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  baseUrl: BASE_URL,
  templateCsvUrl: () => {
    const qs = new URLSearchParams();
    const tok = getStoredToken();
    if (tok) qs.set("token", tok);
    if (API_KEY) qs.set("apiKey", API_KEY);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return `${BASE_URL}/api/entries/template.csv${suffix}`;
  },

  getAuthStatus: () =>
    apiJson<{ needsSetup: boolean; authenticated: boolean; username: string | null }>("/api/auth/status"),

  setupAdmin: (username: string, password: string) =>
    apiJson<{ token: string; username: string; expiresAt: number }>("/api/auth/setup", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    apiJson<{ token: string; username: string; expiresAt: number }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiJson<{ token: string; username: string; expiresAt: number }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getHealth: () => apiJson<HealthResponse>("/api/health"),

  getDashboard: (profileId?: string) =>
    apiJson<DashboardResponse>(
      `/api/dashboard${profileId ? `?profileId=${encodeURIComponent(profileId)}` : ""}`
    ),

  runSchedulerNow: () =>
    apiJson<{ processed: number }>("/api/dashboard/run-scheduler", { method: "POST" }),

  getProfiles: () => apiJson<{ profiles: Profile[] }>("/api/profiles"),

  createProfile: (payload: {
    name: string;
    description?: string;
    defaultTimezone?: string;
    autoCleanupPublishedMedia?: boolean;
    growthSettings?: Partial<GrowthSettings>;
  }) => apiJson<{ profile: Profile }>("/api/profiles", { method: "POST", body: JSON.stringify(payload) }),

  updateProfile: (
    id: string,
    payload: {
      name?: string;
      description?: string;
      defaultTimezone?: string;
      autoCleanupPublishedMedia?: boolean;
      growthSettings?: Partial<GrowthSettings>;
    }
  ) =>
    apiJson<{ profile: Profile }>(`/api/profiles/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteProfile: (id: string) =>
    apiJson<{ deleted: boolean }>(`/api/profiles/${id}`, { method: "DELETE" }),

  getYouTubeOAuthUrl: (profileId: string) =>
    apiJson<{ authUrl: string }>(`/api/oauth/youtube/start?profileId=${encodeURIComponent(profileId)}`),

  getMetaOAuthUrl: (profileId: string, force = false) =>
    apiJson<{ authUrl?: string; pickId?: string; reusedSession?: boolean }>(
      `/api/oauth/meta/start?profileId=${encodeURIComponent(profileId)}${force ? "&force=1" : ""}`
    ),

  getPendingMetaSelection: (pickId: string) =>
    apiJson<{
      profileId: string;
      fromSavedSession?: boolean;
      grantedPermissions: string[];
      declinedPermissions: string[];
      pages: Array<{ id: string; name: string; igUserId: string; igUsername: string }>;
    }>(`/api/oauth/meta/pending/${encodeURIComponent(pickId)}`),

  selectMetaPage: (
    pickId: string,
    pageId: string,
    options?: {
      target?: "both" | "facebook" | "instagram";
      manualIgUserId?: string;
      manualIgUsername?: string;
    }
  ) =>
    apiJson<{ profile: Profile }>("/api/oauth/meta/select", {
      method: "POST",
      body: JSON.stringify({ pickId, pageId, ...(options || {}) }),
    }),

  connectMetaManual: (
    profileId: string,
    payload: {
      facebook?: { pageId: string; pageName?: string; accessToken: string };
      instagram?: { igUserId: string; username?: string; linkedPageId?: string; accessToken: string };
    }
  ) =>
    apiJson<{ profile: Profile }>(`/api/profiles/${profileId}/accounts/meta-manual`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  disconnectAccount: (profileId: string, platform: PlatformKey) =>
    apiJson<{ profile: Profile }>(`/api/profiles/${profileId}/accounts/${platform}/disconnect`, {
      method: "POST",
    }),

  getEntries: (params: {
    profileId: string;
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    media?: string;
  }) => {
    const qs = new URLSearchParams({
      profileId: params.profileId,
      page: String(params.page || 1),
      limit: String(params.limit || 25),
    });
    if (params.search) qs.set("search", params.search);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.media && params.media !== "all") qs.set("media", params.media);
    return apiJson<{ total: number; page: number; limit: number; pages: number; items: ContentEntry[] }>(
      `/api/entries?${qs.toString()}`
    );
  },

  getEntryById: (id: string) => apiJson<{ entry: ContentEntry }>(`/api/entries/${id}`),

  uploadCsv: async (profileId: string, file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(
      `${BASE_URL}/api/entries/upload-csv?profileId=${encodeURIComponent(profileId)}`,
      {
        method: "POST",
        headers: buildHeaders(),
        body: fd,
      }
    );
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setStoredToken("");
      unauthorizedHandler?.();
    }
    if (!res.ok) throw new Error(data.error || "CSV upload failed");
    return data as { importedTotal: number; inserted: number; updated: number };
  },

  createEntry: (payload: {
    profileId: string;
    title: string;
    hook?: string;
    description?: string;
    tags?: string[];
  }) => apiJson<{ entry: ContentEntry }>("/api/entries", { method: "POST", body: JSON.stringify(payload) }),

  updateEntry: (id: string, payload: Record<string, any>) =>
    apiJson<{ entry: ContentEntry }>(`/api/entries/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteEntryMedia: (id: string) =>
    apiJson<{ entry: ContentEntry }>(`/api/entries/${id}/media`, { method: "DELETE" }),

  bulkEditEntries: (payload: {
    entryIds: string[];
    platforms?: Record<string, any>;
    tagsAppend?: string[];
    schedulePlan?: { startAt: string; intervalHours: number; platforms: PlatformKey[] };
  }) =>
    apiJson<{ updatedCount: number }>("/api/entries/bulk-edit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  bulkPublishEntries: (payload: {
    entryIds: string[];
    action: "publish_now" | "schedule";
    platforms?: PlatformKey[];
  }) =>
    apiJson<{
      processed: number;
      succeeded: number;
      failed: number;
      summary: Array<{ entryId: string; contentId: string; ok: boolean; detail: string }>;
    }>("/api/entries/bulk-publish", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  uploadMedia: (entryId: string, profileId: string, file: File, onProgress?: (pct: number) => void) =>
    new Promise<{ entry: ContentEntry }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        `${BASE_URL}/api/entries/${entryId}/media?profileId=${encodeURIComponent(profileId)}`
      );
      if (API_KEY) xhr.setRequestHeader("x-studio-key", API_KEY);
      const tok = getStoredToken();
      if (tok) xhr.setRequestHeader("Authorization", `Bearer ${tok}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 401) {
          setStoredToken("");
          unauthorizedHandler?.();
        }
        try {
          const parsed = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Media upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error("Invalid response from server during upload."));
        }
      };

      xhr.onerror = () => reject(new Error("Network error while uploading media."));
      const fd = new FormData();
      fd.append("file", file);
      xhr.send(fd);
    }),

  bulkUploadMedia: (profileId: string, files: File[], onProgress?: (pct: number) => void) =>
    new Promise<{ files: BulkUploadedFile[]; entries: EntrySummaryOption[] }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(
        "POST",
        `${BASE_URL}/api/entries/bulk-media-upload?profileId=${encodeURIComponent(profileId)}`
      );
      if (API_KEY) xhr.setRequestHeader("x-studio-key", API_KEY);
      const tok = getStoredToken();
      if (tok) xhr.setRequestHeader("Authorization", `Bearer ${tok}`);

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onProgress) {
          onProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };

      xhr.onload = () => {
        if (xhr.status === 401) {
          setStoredToken("");
          unauthorizedHandler?.();
        }
        try {
          const parsed = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `Bulk upload failed (${xhr.status})`));
          }
        } catch {
          reject(new Error("Invalid server response during bulk upload."));
        }
      };

      xhr.onerror = () => reject(new Error("Network error during bulk media upload."));
      const fd = new FormData();
      for (const f of files) {
        fd.append("files", f);
      }
      xhr.send(fd);
    }),

  applyMediaMap: (
    profileId: string,
    mappings: Array<{
      entryId: string;
      storedFilename: string;
      originalName: string;
      kind: "video" | "image";
      mimeType: string;
      sizeBytes: number;
    }>,
    discardFilenames: string[] = []
  ) =>
    apiJson<{ applied: number }>("/api/entries/apply-media-map", {
      method: "POST",
      body: JSON.stringify({ profileId, mappings, discardFilenames }),
    }),

  discardBulkMedia: (profileId: string, filenames: string[]) =>
    apiJson<{ removed: number }>("/api/entries/discard-bulk-media", {
      method: "POST",
      body: JSON.stringify({ profileId, filenames }),
    }),

  publishEntry: (
    id: string,
    payload: { action: "publish_now" | "schedule"; platforms: PlatformKey[]; scheduledAt?: string }
  ) =>
    apiJson<{
      entry: ContentEntry;
      results: Record<string, { ok?: boolean; postUrl?: string; error?: string }>;
    }>(`/api/entries/${id}/publish`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteEntry: (id: string) =>
    apiJson<{ deleted: boolean }>(`/api/entries/${id}`, { method: "DELETE" }),
};
