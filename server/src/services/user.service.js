import bcrypt from "bcryptjs";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";
import { revokeAllUserSessions } from "./auth.service.js";

export const getUserProfile = async (userId) => {
  const user = await User.findById(userId)
    .populate("targetExamIds", "name code slug domain")
    .lean();
  if (!user) throw ApiError.notFound("User not found");
  return user;
};

export const updateUserProfile = async (userId, payload) => {
  const updates = {};
  if (payload.fullName !== undefined) updates.fullName = payload.fullName;
  if (payload.phone !== undefined) updates.phone = payload.phone || null;
  if (payload.avatarUrl !== undefined) updates.avatarUrl = payload.avatarUrl || null;
  if (payload.classLevels !== undefined) updates.classLevels = payload.classLevels;
  if (payload.targetExamIds !== undefined) updates.targetExamIds = payload.targetExamIds;
  if (payload.leaderboardOptOut !== undefined) {
    updates.leaderboardOptOut = Boolean(payload.leaderboardOptOut);
  }
  if (payload.preferences?.language) {
    updates["preferences.language"] = String(payload.preferences.language).toUpperCase();
  }
  if (payload.preferences?.theme) {
    updates["preferences.theme"] = String(payload.preferences.theme).toLowerCase();
  }
  if (payload.preferences?.motion) {
    updates["preferences.motion"] = String(payload.preferences.motion).toLowerCase();
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  )
    .populate("targetExamIds", "name code slug domain")
    .lean();

  if (!user) throw ApiError.notFound("User not found");
  return user;
};

export const changeUserPassword = async (userId, { currentPassword, newPassword }) => {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) throw ApiError.notFound("User not found");

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw ApiError.badRequest("Current password is incorrect");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  // A7: Revoke all existing sessions & bump tokenVersion on password change
  await revokeAllUserSessions(user._id);

  return { updated: true };
};
