import bcrypt from "bcryptjs";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/ApiError.js";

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
  if (payload.classLevels !== undefined) updates.classLevels = payload.classLevels;
  if (payload.targetExamIds !== undefined) updates.targetExamIds = payload.targetExamIds;
  if (payload.preferences?.language) {
    updates["preferences.language"] = payload.preferences.language;
  }
  if (payload.preferences?.theme) {
    updates["preferences.theme"] = payload.preferences.theme;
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
  return { updated: true };
};
