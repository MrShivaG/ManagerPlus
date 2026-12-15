import mongoose, { Document, Schema, Types } from "mongoose";

export type PlatformKey = "youtube" | "instagram" | "facebook";
export type PublishStatus = "pending" | "scheduled" | "uploading" | "published" | "failed";

export interface IPlatformTarget {
  enabled: boolean;
  title: string;
  description: string;
  tags: string[];
  mediaType: string;
  categoryId?: string;
  visibility: string;
  scheduledAt: Date | null;
  publishStatus: PublishStatus;
  postId: string;
  postUrl: string;
  publishedAt: Date | null;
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

export interface IMediaAttachment {
  attached: boolean;
  kind: "none" | "video" | "image";
  originalName: string;
  storedFilename: string;
  relativePath: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date | null;
}

export interface IContentEntry extends Document {
  profileId: Types.ObjectId;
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
  media: IMediaAttachment;
  platforms: {
    youtube: IPlatformTarget;
    instagram: IPlatformTarget;
    facebook: IPlatformTarget;
  };
  overallStatus: "draft" | "ready" | "scheduled" | "partially_published" | "published" | "failed";
  createdAt: Date;
  updatedAt: Date;
}

const PlatformTargetSchema = new Schema<IPlatformTarget>(
  {
    enabled: { type: Boolean, default: true },
    title: { type: String, default: "" },
    description: { type: String, default: "" },
    tags: { type: [String], default: [] },
    mediaType: { type: String, default: "short" },
    categoryId: { type: String, default: "27" },
    visibility: { type: String, default: "private" },
    scheduledAt: { type: Date, default: null },
    publishStatus: {
      type: String,
      enum: ["pending", "scheduled", "uploading", "published", "failed"],
      default: "pending",
    },
    postId: { type: String, default: "" },
    postUrl: { type: String, default: "" },
    publishedAt: { type: Date, default: null },
    lastError: { type: String, default: "" },
    playlistId: { type: String, default: "" },
    language: { type: String, default: "hi" },
    madeForKids: { type: Boolean, default: false },
    containsSyntheticMedia: { type: Boolean, default: true },
    notifySubscribers: { type: Boolean, default: true },
    license: { type: String, enum: ["youtube", "creativeCommon"], default: "youtube" },
    embeddable: { type: Boolean, default: true },
    firstComment: { type: String, default: "" },
    shareToFeed: { type: Boolean, default: true },
    locationTag: { type: String, default: "" },
  },
  { _id: false }
);

const ContentEntrySchema = new Schema<IContentEntry>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: "Profile", required: true, index: true },
    seq: { type: Number, default: 0 },
    contentId: { type: String, default: "", index: true },
    channel: { type: String, default: "" },
    groupNum: { type: Number, default: 0 },
    groupName: { type: String, default: "" },
    subGroup: { type: String, default: "" },
    level: { type: String, default: "" },
    contentType: { type: String, default: "" },
    title: { type: String, required: true, trim: true },
    hook: { type: String, default: "" },
    description: { type: String, default: "" },
    tags: { type: [String], default: [] },
    notes: { type: String, default: "" },
    videoScript: { type: String, default: "" },
    extraMetadata: { type: Schema.Types.Mixed, default: {} },
    media: {
      attached: { type: Boolean, default: false },
      kind: { type: String, enum: ["none", "video", "image"], default: "none" },
      originalName: { type: String, default: "" },
      storedFilename: { type: String, default: "" },
      relativePath: { type: String, default: "" },
      mimeType: { type: String, default: "" },
      sizeBytes: { type: Number, default: 0 },
      uploadedAt: { type: Date, default: null },
    },
    platforms: {
      youtube: { type: PlatformTargetSchema, default: () => ({}) },
      instagram: { type: PlatformTargetSchema, default: () => ({ mediaType: "reel", visibility: "public" }) },
      facebook: { type: PlatformTargetSchema, default: () => ({ mediaType: "reel", visibility: "public" }) },
    },
    overallStatus: {
      type: String,
      enum: ["draft", "ready", "scheduled", "partially_published", "published", "failed"],
      default: "draft",
      index: true,
    },
  },
  { timestamps: true }
);

ContentEntrySchema.index({ profileId: 1, seq: 1 });
ContentEntrySchema.index({ profileId: 1, contentId: 1 });
ContentEntrySchema.index({ "platforms.youtube.publishStatus": 1, "platforms.youtube.scheduledAt": 1 });
ContentEntrySchema.index({ "platforms.instagram.publishStatus": 1, "platforms.instagram.scheduledAt": 1 });
ContentEntrySchema.index({ "platforms.facebook.publishStatus": 1, "platforms.facebook.scheduledAt": 1 });

/** Compute aggregate overallStatus cleanly from platform statuses and media readiness. */
export function computeOverallStatus(entry: Pick<IContentEntry, "platforms" | "media">): IContentEntry["overallStatus"] {
  const active = (["youtube", "instagram", "facebook"] as PlatformKey[])
    .map((k) => entry.platforms[k])
    .filter((p) => p?.enabled);

  if (active.length === 0) return "draft";
  if (active.every((p) => p.publishStatus === "published")) return "published";
  if (active.some((p) => p.publishStatus === "published")) return "partially_published";
  if (active.some((p) => p.publishStatus === "failed")) return "failed";
  if (active.some((p) => p.publishStatus === "scheduled" || p.publishStatus === "uploading")) {
    return "scheduled";
  }
  return entry.media?.attached ? "ready" : "draft";
}

export const ContentEntry = mongoose.model<IContentEntry>("ContentEntry", ContentEntrySchema);
