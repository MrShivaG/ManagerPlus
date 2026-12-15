import mongoose, { Document, Schema } from "mongoose";

export interface IYouTubeAccount {
  connected: boolean;
  channelId: string;
  channelTitle: string;
  channelHandle: string;
  thumbnailUrl: string;
  accessToken: string;
  refreshToken: string;
  tokenExpiry: Date | null;
  defaultVisibility: "public" | "unlisted" | "private";
  defaultCategoryId: string;
  lastCheckedAt: Date | null;
  lastError: string;
}

export interface IInstagramAccount {
  connected: boolean;
  igUserId: string;
  username: string;
  linkedPageId: string;
  accessToken: string;
  tokenExpiry: Date | null;
  defaultVisibility: "public" | "draft";
  lastCheckedAt: Date | null;
  lastError: string;
}

export interface IFacebookAccount {
  connected: boolean;
  pageId: string;
  pageName: string;
  accessToken: string;
  tokenExpiry: Date | null;
  defaultVisibility: "public" | "draft" | "unlisted";
  lastCheckedAt: Date | null;
  lastError: string;
}

export interface IGrowthSettings {
  defaultLanguage: string;
  defaultPlaylistId: string;
  defaultCategoryId: string;
  defaultHashtags: string;
  defaultUploadTime: string;
  madeForKids: boolean;
  containsSyntheticMedia: boolean;
  notifySubscribers: boolean;
}

export interface IProfile extends Document {
  name: string;
  slug: string;
  description: string;
  defaultTimezone: string;
  autoCleanupPublishedMedia: boolean;
  growthSettings: IGrowthSettings;
  accounts: {
    youtube: IYouTubeAccount;
    instagram: IInstagramAccount;
    facebook: IFacebookAccount;
  };
  createdAt: Date;
  updatedAt: Date;
}

const ProfileSchema = new Schema<IProfile>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    defaultTimezone: { type: String, default: "Asia/Kolkata" },
    autoCleanupPublishedMedia: { type: Boolean, default: false },
    growthSettings: {
      defaultLanguage: { type: String, default: "hi" },
      defaultPlaylistId: { type: String, default: "" },
      defaultCategoryId: { type: String, default: "27" },
      defaultHashtags: { type: String, default: "" },
      defaultUploadTime: { type: String, default: "18:00" },
      madeForKids: { type: Boolean, default: false },
      containsSyntheticMedia: { type: Boolean, default: true },
      notifySubscribers: { type: Boolean, default: true },
    },
    accounts: {
      youtube: {
        connected: { type: Boolean, default: false },
        channelId: { type: String, default: "" },
        channelTitle: { type: String, default: "" },
        channelHandle: { type: String, default: "" },
        thumbnailUrl: { type: String, default: "" },
        accessToken: { type: String, default: "" },
        refreshToken: { type: String, default: "" },
        tokenExpiry: { type: Date, default: null },
        defaultVisibility: {
          type: String,
          enum: ["public", "unlisted", "private"],
          default: "private",
        },
        defaultCategoryId: { type: String, default: "27" },
        lastCheckedAt: { type: Date, default: null },
        lastError: { type: String, default: "" },
      },
      instagram: {
        connected: { type: Boolean, default: false },
        igUserId: { type: String, default: "" },
        username: { type: String, default: "" },
        linkedPageId: { type: String, default: "" },
        accessToken: { type: String, default: "" },
        tokenExpiry: { type: Date, default: null },
        defaultVisibility: {
          type: String,
          enum: ["public", "draft"],
          default: "public",
        },
        lastCheckedAt: { type: Date, default: null },
        lastError: { type: String, default: "" },
      },
      facebook: {
        connected: { type: Boolean, default: false },
        pageId: { type: String, default: "" },
        pageName: { type: String, default: "" },
        accessToken: { type: String, default: "" },
        tokenExpiry: { type: Date, default: null },
        defaultVisibility: {
          type: String,
          enum: ["public", "draft", "unlisted"],
          default: "public",
        },
        lastCheckedAt: { type: Date, default: null },
        lastError: { type: String, default: "" },
      },
    },
  },
  { timestamps: true }
);

/** Strip raw OAuth tokens before sending profile JSON to the frontend. */
export function sanitizeProfile(doc: IProfile | Record<string, any>) {
  const obj = typeof (doc as IProfile).toObject === "function" ? (doc as IProfile).toObject() : { ...doc };
  const yt = obj.accounts?.youtube || {};
  const ig = obj.accounts?.instagram || {};
  const fb = obj.accounts?.facebook || {};
  return {
    ...obj,
    growthSettings: {
      defaultLanguage: obj.growthSettings?.defaultLanguage || "hi",
      defaultPlaylistId: obj.growthSettings?.defaultPlaylistId || "",
      defaultCategoryId: obj.growthSettings?.defaultCategoryId || "27",
      defaultHashtags: obj.growthSettings?.defaultHashtags || "",
      defaultUploadTime: obj.growthSettings?.defaultUploadTime || "18:00",
      madeForKids: Boolean(obj.growthSettings?.madeForKids),
      containsSyntheticMedia: obj.growthSettings?.containsSyntheticMedia ?? true,
      notifySubscribers: obj.growthSettings?.notifySubscribers ?? true,
    },
    accounts: {
      youtube: {
        connected: Boolean(yt.connected),
        channelId: yt.channelId || "",
        channelTitle: yt.channelTitle || "",
        channelHandle: yt.channelHandle || "",
        thumbnailUrl: yt.thumbnailUrl || "",
        hasRefreshToken: Boolean(yt.refreshToken),
        tokenExpiry: yt.tokenExpiry || null,
        defaultVisibility: yt.defaultVisibility || "private",
        defaultCategoryId: yt.defaultCategoryId || "27",
        lastCheckedAt: yt.lastCheckedAt || null,
        lastError: yt.lastError || "",
      },
      instagram: {
        connected: Boolean(ig.connected),
        igUserId: ig.igUserId || "",
        username: ig.username || "",
        linkedPageId: ig.linkedPageId || "",
        hasAccessToken: Boolean(ig.accessToken),
        tokenExpiry: ig.tokenExpiry || null,
        defaultVisibility: ig.defaultVisibility || "public",
        lastCheckedAt: ig.lastCheckedAt || null,
        lastError: ig.lastError || "",
      },
      facebook: {
        connected: Boolean(fb.connected),
        pageId: fb.pageId || "",
        pageName: fb.pageName || "",
        hasAccessToken: Boolean(fb.accessToken),
        tokenExpiry: fb.tokenExpiry || null,
        defaultVisibility: fb.defaultVisibility || "public",
        lastCheckedAt: fb.lastCheckedAt || null,
        lastError: fb.lastError || "",
      },
    },
  };
}

export const Profile = mongoose.model<IProfile>("Profile", ProfileSchema);
