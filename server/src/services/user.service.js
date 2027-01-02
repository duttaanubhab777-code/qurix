import { Blueprint } from "../models/blueprint.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { BLUEPRINT_STATUSES } from "../constants/pattern.constants.js";
import { ATTEMPT_STATES } from "../constants/status.constants.js";
import bcrypt from "bcryptjs";
import { User } from "../models/user.model.js";
import { Board } from "../models/board.model.js";
import { GradeClass } from "../models/grade-class.model.js";
import { AcademicSession } from "../models/academic-session.model.js";
import { CurriculumVersion } from "../models/curriculum-version.model.js";
import {
  BOARD_STATUSES,
  ACADEMIC_SESSION_STATUSES,
  CURRICULUM_VERSION_STATUSES,
} from "../constants/curriculum.constants.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { getPermissionsForRole } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { revokeAllUserSessions } from "./auth.service.js";

export const getUserProfile = async (userId) => {
  const user = await User.findById(userId)
    .populate("targetExamIds", "name code slug domain category")
    .populate("curriculumProfile.boardId", "name shortName code boardType")
    .populate("curriculumProfile.classId", "name code level")
    .populate("curriculumProfile.academicSessionId", "name code isDefault status")
    .populate("curriculumProfile.curriculumVersionId", "version versionLabel status publishedAt")
    .lean();
  if (!user) throw ApiError.notFound("User not found");
  const canonicalRole = normalizeRole(user.role);
  return {
    ...user,
    id: user._id.toString(),
    role: canonicalRole,
    permissions: getPermissionsForRole(canonicalRole),
    onboarding: {
      completedAt: user.onboarding?.completedAt || null,
      version: user.onboarding?.version ?? 1,
    },
  };
};

export const updateUserProfile = async (userId, payload) => {
  const updates = {};
  if (payload.fullName !== undefined) updates.fullName = payload.fullName;
  if (payload.phone !== undefined) updates.phone = payload.phone || null;
  if (payload.avatarUrl !== undefined) updates.avatarUrl = payload.avatarUrl || null;
  if (payload.classLevels !== undefined) updates.classLevels = payload.classLevels;
  if (payload.targetExamIds !== undefined) updates.targetExamIds = payload.targetExamIds;
  if (payload.curriculumProfile !== undefined) {
    const cp = payload.curriculumProfile || {};
    if (cp.curriculumVersionId) {
      const cv = await CurriculumVersion.findById(cp.curriculumVersionId)
        .select("boardId classId academicSessionId status")
        .lean();
      if (!cv) {
        throw ApiError.notFound("Selected curriculum version not found");
      }
      if (cv.status !== CURRICULUM_VERSION_STATUSES.PUBLISHED) {
        throw ApiError.badRequest("Selected curriculum version is not published");
      }
      // Enforce strict internal consistency between board, class, academic session, and curriculum version
      if (cp.boardId && String(cp.boardId) !== String(cv.boardId)) {
        throw ApiError.badRequest(
          "Selected board does not match the selected curriculum version's board"
        );
      }
      if (cp.classId && String(cp.classId) !== String(cv.classId)) {
        throw ApiError.badRequest(
          "Selected class does not match the selected curriculum version's class"
        );
      }
      if (cp.academicSessionId && String(cp.academicSessionId) !== String(cv.academicSessionId)) {
        throw ApiError.badRequest(
          "Selected academic session does not match the selected curriculum version's academic session"
        );
      }
      updates["curriculumProfile.curriculumVersionId"] = cv._id;
      updates["curriculumProfile.boardId"] = cv.boardId;
      updates["curriculumProfile.classId"] = cv.classId;
      updates["curriculumProfile.academicSessionId"] = cv.academicSessionId;
      updates["curriculumProfile.assignedAt"] = new Date();
    } else {
      const [existingUser, boardExists, classExists, sessionExists] = await Promise.all([
        User.findById(userId).select("curriculumProfile").lean(),
        cp.boardId ? Board.exists({ _id: cp.boardId, status: BOARD_STATUSES.ACTIVE }) : Promise.resolve(true),
        cp.classId ? GradeClass.exists({ _id: cp.classId, status: BOARD_STATUSES.ACTIVE }) : Promise.resolve(true),
        cp.academicSessionId
          ? AcademicSession.exists({
              _id: cp.academicSessionId,
              status: { $in: [ACADEMIC_SESSION_STATUSES.ACTIVE, ACADEMIC_SESSION_STATUSES.UPCOMING] },
            })
          : Promise.resolve(true),
      ]);
      if (!boardExists) throw ApiError.notFound("Selected board not found");
      if (!classExists) throw ApiError.notFound("Selected class not found");
      if (!sessionExists) throw ApiError.notFound("Selected academic session not found");

      const nextBoardId =
        cp.boardId !== undefined
          ? cp.boardId || null
          : existingUser?.curriculumProfile?.boardId || null;
      const nextClassId =
        cp.classId !== undefined
          ? cp.classId || null
          : existingUser?.curriculumProfile?.classId || null;
      const nextSessionId =
        cp.academicSessionId !== undefined
          ? cp.academicSessionId || null
          : existingUser?.curriculumProfile?.academicSessionId || null;

      if (cp.boardId !== undefined) updates["curriculumProfile.boardId"] = nextBoardId;
      if (cp.classId !== undefined) updates["curriculumProfile.classId"] = nextClassId;
      if (cp.academicSessionId !== undefined) updates["curriculumProfile.academicSessionId"] = nextSessionId;

      if (cp.curriculumVersionId === null) {
        updates["curriculumProfile.curriculumVersionId"] = null;
      } else if (existingUser?.curriculumProfile?.curriculumVersionId) {
        // Never silently retain a stale curriculumVersionId after board/class/session changes
        const prevCv = await CurriculumVersion.findById(
          existingUser.curriculumProfile.curriculumVersionId
        )
          .select("boardId classId academicSessionId status")
          .lean();
        const stillMatches =
          prevCv &&
          prevCv.status === CURRICULUM_VERSION_STATUSES.PUBLISHED &&
          (!nextBoardId || String(prevCv.boardId) === String(nextBoardId)) &&
          (!nextClassId || String(prevCv.classId) === String(nextClassId)) &&
          (!nextSessionId || String(prevCv.academicSessionId) === String(nextSessionId));
        if (!stillMatches) {
          updates["curriculumProfile.curriculumVersionId"] = null;
        }
      }
      updates["curriculumProfile.assignedAt"] = new Date();
    }
  }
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

  if (payload.onboarding?.complete === true) {
    const existing = await User.findById(userId)
      .select("role classLevels targetExamIds preferences onboarding")
      .lean();
    if (!existing) throw ApiError.notFound("User not found");

    const role = normalizeRole(existing.role);
    const effectiveClasses =
      payload.classLevels !== undefined ? payload.classLevels : existing.classLevels || [];
    const effectiveExams =
      payload.targetExamIds !== undefined ? payload.targetExamIds : existing.targetExamIds || [];
    const effectiveLanguage =
      payload.preferences?.language
        ? String(payload.preferences.language).toUpperCase()
        : existing.preferences?.language;

    if (role === ROLES.STUDENT) {
      if (!effectiveClasses.length || !effectiveExams.length || !effectiveLanguage) {
        throw ApiError.badRequest(
          "Select at least one class, one target exam, and a preferred language to complete onboarding"
        );
      }
    }

    updates["onboarding.completedAt"] = existing.onboarding?.completedAt || new Date();
    updates["onboarding.version"] = existing.onboarding?.version || 1;
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  )
    .populate("targetExamIds", "name code slug domain category")
    .populate("curriculumProfile.boardId", "name shortName code boardType")
    .populate("curriculumProfile.classId", "name code level")
    .populate("curriculumProfile.academicSessionId", "name code isDefault status")
    .populate("curriculumProfile.curriculumVersionId", "version versionLabel status publishedAt")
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


export const getUserRecommendations = async (userId) => {
  const user = await User.findById(userId)
    .select("classLevels targetExamIds preferences")
    .lean();
  if (!user) throw ApiError.notFound("User not found");

  const bpFilter = { status: BLUEPRINT_STATUSES.PUBLISHED };
  if (Array.isArray(user.targetExamIds) && user.targetExamIds.length > 0) {
    bpFilter.examId = { $in: user.targetExamIds };
  }
  if (Array.isArray(user.classLevels) && user.classLevels.length > 0) {
    bpFilter.$or = [
      { classLevels: { $size: 0 } },
      { classLevels: { $exists: false } },
      { classLevels: { $in: user.classLevels } },
    ];
  }

  const [blueprints, resumeAttempt, recentResults] = await Promise.all([
    Blueprint.find(bpFilter)
      .populate("examId", "name code category")
      .sort({ publishedAt: -1, createdAt: -1 })
      .limit(6)
      .lean(),
    TestAttempt.findOne({ userId, state: ATTEMPT_STATES.IN_PROGRESS })
      .sort({ updatedAt: -1 })
      .populate("testId", "title domain durationSeconds totalMarks")
      .lean(),
    Result.find({ userId })
      .sort({ evaluatedAt: -1 })
      .limit(25)
      .select("topicBreakdown chapterBreakdown")
      .lean(),
  ]);

  const topicAgg = new Map();
  for (const res of recentResults) {
    const items =
      Array.isArray(res.chapterBreakdown) && res.chapterBreakdown.length > 0
        ? res.chapterBreakdown
        : res.topicBreakdown || [];
    for (const item of items) {
      const key = item.key;
      if (!key) continue;
      const prev = topicAgg.get(key) || {
        key,
        label: item.label || key,
        correct: 0,
        partial: 0,
        incorrect: 0,
        totalQuestions: 0,
      };
      prev.correct += item.correct || 0;
      prev.partial += item.partial || 0;
      prev.incorrect += item.incorrect || 0;
      prev.totalQuestions += item.totalQuestions || 0;
      topicAgg.set(key, prev);
    }
  }

  const weakChapters = [...topicAgg.values()]
    .map((entry) => {
      const evaluated = entry.correct + entry.partial + entry.incorrect;
      return {
        ...entry,
        accuracyPercent:
          evaluated > 0 ? Math.round((entry.correct / evaluated) * 10000) / 100 : 0,
      };
    })
    .filter((entry) => entry.correct + entry.partial + entry.incorrect >= 1 && entry.accuracyPercent < 65)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
    .slice(0, 5);

  return {
    blueprints,
    weakChapters,
    resumeAttempt: resumeAttempt || null,
  };
};
