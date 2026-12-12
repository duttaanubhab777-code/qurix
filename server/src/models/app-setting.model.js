import mongoose from "mongoose";

export const DEFAULT_APP_SETTINGS = Object.freeze({
  registrationOpen: true,
  maintenanceMode: false,
  maintenanceMessage: "Qurix is undergoing scheduled maintenance. Please check back shortly.",
  requireReviewForTeachers: true,
  allowSelfApprove: false,
  hideLeaderboardNames: false,
});

const appSettingSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: "platform",
      unique: true,
      immutable: true,
    },
    registrationOpen: { type: Boolean, default: true },
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: {
      type: String,
      default: DEFAULT_APP_SETTINGS.maintenanceMessage,
      maxlength: 300,
    },
    requireReviewForTeachers: { type: Boolean, default: true },
    allowSelfApprove: { type: Boolean, default: false },
    hideLeaderboardNames: { type: Boolean, default: false },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true }
);

export const AppSetting =
  mongoose.models.AppSetting || mongoose.model("AppSetting", appSettingSchema);

/**
 * Fetches the singleton platform settings document with defaults.
 * Fails open with defaults when MongoDB is not connected (e.g., health probes or unit tests).
 */
export const getAppSettings = async () => {
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_APP_SETTINGS };
  }
  const doc = await AppSetting.findOne({ singletonKey: "platform" }).lean();
  if (!doc) {
    return { ...DEFAULT_APP_SETTINGS };
  }
  return {
    registrationOpen: doc.registrationOpen ?? DEFAULT_APP_SETTINGS.registrationOpen,
    maintenanceMode: doc.maintenanceMode ?? DEFAULT_APP_SETTINGS.maintenanceMode,
    maintenanceMessage: doc.maintenanceMessage || DEFAULT_APP_SETTINGS.maintenanceMessage,
    requireReviewForTeachers:
      doc.requireReviewForTeachers ?? DEFAULT_APP_SETTINGS.requireReviewForTeachers,
    allowSelfApprove: doc.allowSelfApprove ?? DEFAULT_APP_SETTINGS.allowSelfApprove,
    hideLeaderboardNames:
      doc.hideLeaderboardNames ?? DEFAULT_APP_SETTINGS.hideLeaderboardNames,
    updatedAt: doc.updatedAt || null,
  };
};
