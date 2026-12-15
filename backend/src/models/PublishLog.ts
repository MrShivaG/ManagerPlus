import mongoose, { Document, Schema, Types } from "mongoose";
import type { PlatformKey } from "./ContentEntry.js";

export interface IPublishLog extends Document {
  profileId: Types.ObjectId;
  entryId: Types.ObjectId;
  contentId: string;
  entryTitle: string;
  platform: PlatformKey;
  mode: "manual" | "scheduled";
  status: "success" | "failed";
  message: string;
  postUrl: string;
  createdAt: Date;
}

const PublishLogSchema = new Schema<IPublishLog>(
  {
    profileId: { type: Schema.Types.ObjectId, ref: "Profile", required: true, index: true },
    entryId: { type: Schema.Types.ObjectId, ref: "ContentEntry", required: true },
    contentId: { type: String, default: "" },
    entryTitle: { type: String, default: "" },
    platform: { type: String, enum: ["youtube", "instagram", "facebook"], required: true },
    mode: { type: String, enum: ["manual", "scheduled"], required: true },
    status: { type: String, enum: ["success", "failed"], required: true },
    message: { type: String, default: "" },
    postUrl: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

PublishLogSchema.index({ createdAt: -1 });

export const PublishLog = mongoose.model<IPublishLog>("PublishLog", PublishLogSchema);
