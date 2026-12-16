import { User } from "../models/user.model.js";
import { Result } from "../models/result.model.js";
import { Test } from "../models/test.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { evaluateTestAttempt } from "../utils/calculate-score.js";
import { ApiError } from "../utils/ApiError.js";
import { PointTransaction } from "../models/point-transaction.model.js";
import { Subject } from "../models/subject.model.js";
import {
  ROLES,
  STAFF_ROLES,
  USER_STATUSES,
  isStaffRole,
  normalizeRole,
} from "../constants/roles.constants.js";
import { getAppSettings } from "../models/app-setting.model.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { getISTWeekKey } from "./points.service.js";

const BOARD_FIELD_MAP = {
  TOTAL: "gamification.totalPoints",
  ACADEMIC: "gamification.academicPoints",
  NON_ACADEMIC: "gamification.nonAcademicPoints",
  WEEKLY: "gamification.weeklyPoints",
};

const getNestedPoints = (user, board, currentWeekKey) => {
  const g = user?.gamification || {};
  if (board === "ACADEMIC") return g.academicPoints || 0;
  if (board === "NON_ACADEMIC") return g.nonAcademicPoints || 0;
  if (board === "WEEKLY") {
    return g.weekKey === currentWeekKey ? g.weeklyPoints || 0 : 0;
  }
  return g.totalPoints || 0;
};

/**
 * Leaderboards (TOTAL, ACADEMIC, NON_ACADEMIC, WEEKLY) across STUDENT or STAFF scope.
 * - STUDENT scope: public student rankings (excludes staff and opted-out students).
 * - STAFF scope: private staff-only rankings (only staff roles may view and compete).
 * C11: WEEKLY board filters by current IST weekKey so stale weeklyPoints reset lazily.
 */
export const getLeaderboard = async (query = {}, currentUserId = null, now = new Date()) => {
  const board = query.board || "TOTAL";
  const scope = query.scope === "STAFF" ? "STAFF" : "STUDENT";
  const isStaffScope = scope === "STAFF";
  const sortField = BOARD_FIELD_MAP[board] || BOARD_FIELD_MAP.TOTAL;
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 25 });
  const currentWeekKey = getISTWeekKey(now);

  const me = currentUserId
    ? await User.findById(currentUserId)
        .select("fullName username avatarUrl gamification role status leaderboardOptOut createdAt")
        .lean()
    : null;

  if (isStaffScope) {
    if (!currentUserId || !me) {
      throw ApiError.unauthorized("Authentication required to view the staff leaderboard");
    }
    if (!isStaffRole(me.role)) {
      throw ApiError.forbidden("Only staff accounts can view the staff leaderboard");
    }
  }

  const roleFilter = isStaffScope ? { $in: STAFF_ROLES } : ROLES.STUDENT;

  const filter = {
    status: USER_STATUSES.ACTIVE,
    role: roleFilter,
    leaderboardOptOut: { $ne: true },
  };
  if (board === "WEEKLY") {
    filter["gamification.weekKey"] = currentWeekKey;
    filter["gamification.weeklyPoints"] = { $gt: 0 };
  }

  const settings = await getAppSettings();

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("fullName username avatarUrl gamification role")
      .sort({ [sortField]: -1, createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const entries = users.map((u, idx) => ({
    rank: skip + idx + 1,
    userId: u._id.toString(),
    fullName:
      !isStaffScope && settings.hideLeaderboardNames ? `@${u.username}` : u.fullName,
    username: u.username,
    avatarUrl: u.avatarUrl,
    ...(isStaffScope && { role: normalizeRole(u.role) }),
    points: getNestedPoints(u, board, currentWeekKey),
    level: u.gamification?.level || 1,
    currentStreak: u.gamification?.currentStreak || 0,
  }));

  let myRank = null;
  if (me) {
    const myPoints = getNestedPoints(me, board, currentWeekKey);

    // Each board only ranks active, opted-in members of its scope (STUDENT or STAFF).
    // A viewer outside that set must NOT be given a rank computed against the list.
    let notRankedReason = null;
    if (!isStaffScope && me.role !== ROLES.STUDENT) {
      notRankedReason = "STAFF";
    } else if (me.status !== USER_STATUSES.ACTIVE) {
      notRankedReason = "INACTIVE";
    } else if (me.leaderboardOptOut === true) {
      notRankedReason = "OPTED_OUT";
    } else if (
      board === "WEEKLY" &&
      (me.gamification?.weekKey !== currentWeekKey || myPoints <= 0)
    ) {
      notRankedReason = "NO_POINTS_THIS_WEEK";
    }

    let rank = null;
    if (!notRankedReason) {
      // Same ordering as the list: points desc, then createdAt asc.
      // Ties are broken by createdAt so the rank always matches the row.
      const higherFilter = {
        status: USER_STATUSES.ACTIVE,
        role: roleFilter,
        leaderboardOptOut: { $ne: true },
        $or: [
          { [sortField]: { $gt: myPoints } },
          { [sortField]: myPoints, createdAt: { $lt: me.createdAt } },
        ],
      };
      if (board === "WEEKLY") {
        higherFilter["gamification.weekKey"] = currentWeekKey;
      }
      rank = (await User.countDocuments(higherFilter)) + 1;
    }

    myRank = {
      rank,
      ranked: rank !== null,
      notRankedReason,
      userId: me._id.toString(),
      fullName: me.fullName,
      username: me.username,
      ...(isStaffScope && { role: normalizeRole(me.role) }),
      points: myPoints,
      level: me.gamification?.level || 1,
      currentStreak: me.gamification?.currentStreak || 0,
    };
  }

  return {
    board,
    scope,
    ...(board === "WEEKLY" && { weekKey: currentWeekKey }),
    entries,
    myRank,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

/**
 * Student analytics overview.
 * C11: Uses countDocuments for true totalTests and pendingManualTests (not capped at 50).
 */
export const getStudentOverview = async (userId, now = new Date()) => {
  const currentWeekKey = getISTWeekKey(now);
  const [user, results, totalTests, pendingManualTests, recentPoints, subjects] =
    await Promise.all([
      User.findById(userId)
        .select("fullName username gamification classLevels targetExamIds")
        .lean(),
      Result.find({ userId })
        .populate("testId", "title domain testKind")
        .sort({ evaluatedAt: -1 })
        .limit(50)
        .lean(),
      Result.countDocuments({ userId }),
      Result.countDocuments({ userId, pendingManualCount: { $gt: 0 } }),
      PointTransaction.find({ userId })
        .sort({ createdAt: -1 })
        .limit(15)
        .lean(),
      Subject.find({ isActive: true }).select("_id name code slug").lean(),
    ]);

  const subjectNameMap = new Map(subjects.map((s) => [s._id.toString(), s.name]));

  const sampleSize = results.length;
  const avgAccuracy =
    sampleSize > 0
      ? Math.round(
          (results.reduce((sum, r) => sum + (r.accuracyPercent || 0), 0) / sampleSize) * 100
        ) / 100
      : 0;
  const avgPercentage =
    sampleSize > 0
      ? Math.round(
          (results.reduce((sum, r) => sum + (r.percentage || 0), 0) / sampleSize) * 100
        ) / 100
      : 0;

  const subjectAgg = new Map();
  const topicAgg = new Map();

  for (const res of results) {
    for (const sb of res.subjectBreakdown || []) {
      const prev = subjectAgg.get(sb.key) || {
        subjectId: sb.key,
        subjectName: subjectNameMap.get(sb.key) || sb.label || sb.key,
        correct: 0,
        partial: 0,
        incorrect: 0,
        totalQuestions: 0,
        timeSpentSec: 0,
      };
      prev.correct += sb.correct || 0;
      prev.partial += sb.partial || 0;
      prev.incorrect += sb.incorrect || 0;
      prev.totalQuestions += sb.totalQuestions || 0;
      prev.timeSpentSec += sb.timeSpentSec || 0;
      subjectAgg.set(sb.key, prev);
    }

    for (const tb of res.topicBreakdown || []) {
      const prev = topicAgg.get(tb.key) || {
        topicSlug: tb.key,
        correct: 0,
        partial: 0,
        incorrect: 0,
        totalQuestions: 0,
      };
      prev.correct += tb.correct || 0;
      prev.partial += tb.partial || 0;
      prev.incorrect += tb.incorrect || 0;
      prev.totalQuestions += tb.totalQuestions || 0;
      topicAgg.set(tb.key, prev);
    }
  }

  const subjectPerformance = [...subjectAgg.values()].map((s) => {
    const evaluated = s.correct + s.partial + s.incorrect;
    return {
      ...s,
      accuracyPercent:
        evaluated > 0 ? Math.round((s.correct / evaluated) * 10000) / 100 : 0,
    };
  });

  const topicsWithAccuracy = [...topicAgg.values()]
    .map((t) => {
      const evaluated = t.correct + t.partial + t.incorrect;
      return {
        ...t,
        accuracyPercent:
          evaluated > 0 ? Math.round((t.correct / evaluated) * 10000) / 100 : 0,
      };
    })
    .filter((t) => t.correct + t.partial + t.incorrect >= 1);

  const weakTopics = [...topicsWithAccuracy]
    .filter((t) => t.accuracyPercent < 60)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
    .slice(0, 8);

  const strongTopics = [...topicsWithAccuracy]
    .filter((t) => t.accuracyPercent >= 75)
    .sort((a, b) => b.accuracyPercent - a.accuracyPercent)
    .slice(0, 8);

  const rawGam = user?.gamification || {};
  const gamification = {
    ...rawGam,
    weeklyPoints: rawGam.weekKey === currentWeekKey ? rawGam.weeklyPoints || 0 : 0,
    weekKey: currentWeekKey,
  };

  return {
    gamification,
    summary: {
      totalTests,
      avgAccuracy,
      avgPercentage,
      pendingManualTests,
    },
    subjectPerformance,
    weakTopics,
    strongTopics,
    recentResults: results.slice(0, 10).map((r) => ({
      resultId: r._id,
      testTitle: r.testId?.title || "Test",
      domain: r.domain,
      obtainedMarks: r.obtainedMarks,
      totalMarks: r.totalMarks,
      percentage: r.percentage,
      accuracyPercent: r.accuracyPercent,
      pendingManualCount: r.pendingManualCount,
      pointsAwarded: r.pointsAwarded,
      evaluatedAt: r.evaluatedAt,
    })),
    recentPoints,
  };
};


export const getTestAnalytics = async (testId, actor = null) => {
  const test = await Test.findById(testId)
    .select("+questionSnapshots.answerSnapshot")
    .lean();
  if (!test) {
    throw ApiError.notFound("Test not found");
  }

  if (actor && normalizeRole(actor.role) === ROLES.TEACHER) {
    const ownerId = test.createdBy?.toString();
    const actorId = (actor.id || actor._id || "").toString();
    if (!ownerId || ownerId !== actorId) {
      throw ApiError.forbidden("Teachers can only view analytics for tests they created");
    }
  }

  const results = await Result.find({ testId })
    .select("attemptId obtainedMarks totalMarks percentage accuracyPercent")
    .lean();

  const totalAttempts = results.length;
  if (totalAttempts === 0) {
    return {
      testId: test._id.toString(),
      title: test.title,
      testKind: test.testKind,
      mode: test.testKind,
      totalMarks: test.totalMarks,
      totalAttempts: 0,
      avgScore: 0,
      avgPercentage: 0,
      avgAccuracy: 0,
      highestScore: 0,
      lowestScore: 0,
      hardestQuestions: [],
    };
  }

  let sumScore = 0;
  let sumPct = 0;
  let sumAcc = 0;
  let highestScore = -Infinity;
  let lowestScore = Infinity;

  for (const r of results) {
    const sc = Number(r.obtainedMarks) || 0;
    sumScore += sc;
    sumPct += Number(r.percentage) || 0;
    sumAcc += Number(r.accuracyPercent) || 0;
    if (sc > highestScore) highestScore = sc;
    if (sc < lowestScore) lowestScore = sc;
  }

  const qMap = new Map();
  const attemptIds = results.map((r) => r.attemptId).filter(Boolean);
  if (attemptIds.length > 0 && Array.isArray(test.questionSnapshots) && test.questionSnapshots.length > 0) {
    const attempts = await TestAttempt.find({ _id: { $in: attemptIds } })
      .select("responses")
      .lean();
    for (const attempt of attempts) {
      const evaluated = evaluateTestAttempt({ testDoc: test, attemptDoc: attempt });
      for (const qr of evaluated.questionResults || []) {
        if (qr.status === "UNANSWERED") continue;
        const qid = qr.questionId?.toString();
        if (!qid) continue;
        const entry = qMap.get(qid) || {
          questionId: qid,
          position: qr.position ?? null,
          attempts: 0,
          correct: 0,
        };
        entry.attempts += 1;
        if (qr.status === "CORRECT") entry.correct += 1;
        qMap.set(qid, entry);
      }
    }
  }

  const hardestQuestions = [...qMap.values()]
    .map((q) => ({
      ...q,
      accuracy: q.attempts > 0 ? Math.round((q.correct / q.attempts) * 100) : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy || (a.position ?? 0) - (b.position ?? 0))
    .slice(0, 5);

  return {
    testId: test._id.toString(),
    title: test.title,
    testKind: test.testKind,
    mode: test.testKind,
    totalMarks: test.totalMarks,
    totalAttempts,
    avgScore: Number((sumScore / totalAttempts).toFixed(2)),
    avgPercentage: Number((sumPct / totalAttempts).toFixed(2)),
    avgAccuracy: Number((sumAcc / totalAttempts).toFixed(2)),
    highestScore,
    lowestScore,
    hardestQuestions,
  };
};
