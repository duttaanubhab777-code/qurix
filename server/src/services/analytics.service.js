import { User } from "../models/user.model.js";
import { Result } from "../models/result.model.js";
import { PointTransaction } from "../models/point-transaction.model.js";
import { Subject } from "../models/subject.model.js";
import { ROLES, USER_STATUSES } from "../constants/roles.constants.js";
import { getAppSettings } from "../models/app-setting.model.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";

const BOARD_FIELD_MAP = {
  TOTAL: "gamification.totalPoints",
  ACADEMIC: "gamification.academicPoints",
  NON_ACADEMIC: "gamification.nonAcademicPoints",
  WEEKLY: "gamification.weeklyPoints",
};

const getNestedPoints = (user, board) => {
  const g = user?.gamification || {};
  if (board === "ACADEMIC") return g.academicPoints || 0;
  if (board === "NON_ACADEMIC") return g.nonAcademicPoints || 0;
  if (board === "WEEKLY") return g.weeklyPoints || 0;
  return g.totalPoints || 0;
};

/**
 * ৩টি মূল লিডারবোর্ড (TOTAL, ACADEMIC, NON_ACADEMIC) + WEEKLY
 */
export const getLeaderboard = async (query = {}, currentUserId = null) => {
  const board = query.board || "TOTAL";
  const sortField = BOARD_FIELD_MAP[board] || BOARD_FIELD_MAP.TOTAL;
  const { page, limit, skip } = parsePagination(query, { defaultLimit: 25 });

  const filter = {
    status: USER_STATUSES.ACTIVE,
    role: ROLES.STUDENT,
    leaderboardOptOut: { $ne: true },
  };
  const settings = await getAppSettings();

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("fullName username avatarUrl gamification")
      .sort({ [sortField]: -1, createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const entries = users.map((u, idx) => ({
    rank: skip + idx + 1,
    userId: u._id.toString(),
    fullName: settings.hideLeaderboardNames ? `@${u.username}` : u.fullName,
    username: u.username,
    avatarUrl: u.avatarUrl,
    points: getNestedPoints(u, board),
    level: u.gamification?.level || 1,
    currentStreak: u.gamification?.currentStreak || 0,
  }));

  let myRank = null;
  if (currentUserId) {
    const me = await User.findById(currentUserId)
      .select("fullName username avatarUrl gamification")
      .lean();
    if (me) {
      const myPoints = getNestedPoints(me, board);
      const higherCount = await User.countDocuments({
        status: USER_STATUSES.ACTIVE,
        role: ROLES.STUDENT,
        leaderboardOptOut: { $ne: true },
        [sortField]: { $gt: myPoints },
      });
      myRank = {
        rank: higherCount + 1,
        userId: me._id.toString(),
        fullName: me.fullName,
        username: me.username,
        points: myPoints,
        level: me.gamification?.level || 1,
        currentStreak: me.gamification?.currentStreak || 0,
      };
    }
  }

  return {
    board,
    entries,
    myRank,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

/**
 * স্টুডেন্ট অ্যানালিটিক্স ড্যাশবোর্ড: সামগ্রিক পারফরম্যান্স, সাবজেক্ট ও টপিক স্ট্রেংথ/উইকনেস, সাম্প্রতিক পয়েন্ট
 */
export const getStudentOverview = async (userId) => {
  const [user, results, recentPoints, subjects] = await Promise.all([
    User.findById(userId).select("fullName username gamification classLevels targetExamIds").lean(),
    Result.find({ userId })
      .populate("testId", "title domain testKind")
      .sort({ evaluatedAt: -1 })
      .limit(50)
      .lean(),
    PointTransaction.find({ userId })
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    Subject.find({ isActive: true }).select("_id name code slug").lean(),
  ]);

  const subjectNameMap = new Map(subjects.map((s) => [s._id.toString(), s.name]));

  const totalTests = results.length;
  const avgAccuracy =
    totalTests > 0
      ? Math.round(
          (results.reduce((sum, r) => sum + (r.accuracyPercent || 0), 0) / totalTests) * 100
        ) / 100
      : 0;
  const avgPercentage =
    totalTests > 0
      ? Math.round(
          (results.reduce((sum, r) => sum + (r.percentage || 0), 0) / totalTests) * 100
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
        incorrect: 0,
        totalQuestions: 0,
        timeSpentSec: 0,
      };
      prev.correct += sb.correct || 0;
      prev.incorrect += sb.incorrect || 0;
      prev.totalQuestions += sb.totalQuestions || 0;
      prev.timeSpentSec += sb.timeSpentSec || 0;
      subjectAgg.set(sb.key, prev);
    }

    for (const tb of res.topicBreakdown || []) {
      const prev = topicAgg.get(tb.key) || {
        topicSlug: tb.key,
        correct: 0,
        incorrect: 0,
        totalQuestions: 0,
      };
      prev.correct += tb.correct || 0;
      prev.incorrect += tb.incorrect || 0;
      prev.totalQuestions += tb.totalQuestions || 0;
      topicAgg.set(tb.key, prev);
    }
  }

  const subjectPerformance = [...subjectAgg.values()].map((s) => {
    const evaluated = s.correct + s.incorrect;
    return {
      ...s,
      accuracyPercent:
        evaluated > 0 ? Math.round((s.correct / evaluated) * 10000) / 100 : 0,
    };
  });

  const topicsWithAccuracy = [...topicAgg.values()]
    .map((t) => {
      const evaluated = t.correct + t.incorrect;
      return {
        ...t,
        accuracyPercent:
          evaluated > 0 ? Math.round((t.correct / evaluated) * 10000) / 100 : 0,
      };
    })
    .filter((t) => t.correct + t.incorrect >= 1);

  const weakTopics = [...topicsWithAccuracy]
    .filter((t) => t.accuracyPercent < 60)
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent)
    .slice(0, 8);

  const strongTopics = [...topicsWithAccuracy]
    .filter((t) => t.accuracyPercent >= 75)
    .sort((a, b) => b.accuracyPercent - a.accuracyPercent)
    .slice(0, 8);

  return {
    gamification: user?.gamification || {},
    summary: {
      totalTests,
      avgAccuracy,
      avgPercentage,
      pendingManualTests: results.filter((r) => (r.pendingManualCount || 0) > 0).length,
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
