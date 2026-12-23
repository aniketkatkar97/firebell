import { model, Schema } from "mongoose";
import type { UserMongo } from "../types/user.types.ts";

const userSchema = new Schema<UserMongo>(
  {
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    displayName: { type: String },
    middleName: { type: String },
    teams: [{ type: Schema.Types.ObjectId, ref: "Team" }],
  },
  { timestamps: true },
);

export const User = model<UserMongo>("User", userSchema);
