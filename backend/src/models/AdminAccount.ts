import mongoose, { Document, Schema } from "mongoose";

export interface IAdminAccount extends Document {
  singletonKey: string;
  username: string;
  passwordHash: string;
  jwtSecret: string;
  tokenVersion: number;
  metaUserAccessToken?: string;
  metaUserTokenExpiresAt?: Date | null;
  metaUserUpdatedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AdminAccountSchema = new Schema<IAdminAccount>(
  {
    singletonKey: { type: String, required: true, unique: true, default: "SINGLE_ADMIN" },
    username: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    jwtSecret: { type: String, required: true },
    tokenVersion: { type: Number, default: 1 },
    metaUserAccessToken: { type: String, default: "" },
    metaUserTokenExpiresAt: { type: Date, default: null },
    metaUserUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const AdminAccount = mongoose.model<IAdminAccount>("AdminAccount", AdminAccountSchema);
