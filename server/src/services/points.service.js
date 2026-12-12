import { User } from "../models/user.model.js";
import { PointTransaction } from "../models/point-transaction.model.js";
import { QUESTION_DOMAINS } from "../constants/question.constants.js";
import { POINT_REASONS } from "../constants/status.constants.js";
import { logger } from "../config/logger.js";

const FUN_QUIZ_DAILY_CAP = 100;
const POINTS_PER_CORRECT = 2;
const STREAK_MILESTONE_INTERVAL = 7;

const getISTDateKey = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const getISTStartOfDayUTC = (date = new Date()) => {
  const istKey = getISTDateKey(date);
  return new Date(`${istKey}T00:00:00+05:30`);
};

const getNonAcademicDailyPointsUsed = async (userId) => {
  const startOfDay = getISTStartOfDayUTC(new Date());
  const agg = await PointTransaction.aggregate([
    {
      $match: {
        userId,
        domain: QUESTION_DOMAINS.NON_ACADEMIC,
        createdAt: { $gte: startOfDay },
        amount: { $gt: 0 },
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);

  return agg[0]?.total || 0;
};

const createTransactionIdempotent = async (txDoc) => {
  try {
    await PointTransaction.create(txDoc);
    return txDoc.amount;
  } catch (err) {
    if (err?.code === 11000) {
      // একই idempotencyKey আগে থেকেই থাকলে ডাবল পয়েন্ট দেবে না
      return 0;
    }
    throw err;
  }
};

/**
 * প্রথম অ্যাটেম্পটে ও প্রোক্টরিং ডিসকোয়ালিফাই না হলে পয়েন্ট ও ডেইলি স্ট্রিক যোগ করে।
 * - প্রতিটি সঠিক উত্তরের জন্য +2 পয়েন্ট (কোনো ফ্রি বেস পয়েন্ট নেই; ০ ঠিক করলে ০ পয়েন্ট)
 * - অন্তত ১টি সঠিক উত্তর দিলে তবেই ডেইলি স্ট্রিক কাউন্ট হবে
 * - টানা ৭ দিনের গুণিতক স্ট্রিকে বোনাস: 7 দিন -> +7, 14 দিন -> +14, 21 দিন -> +21 ...
 * - Non-Academic (Fun Quiz)-এ দৈনিক 100 পয়েন্ট ক্যাপ প্রযোজ্য।
 */
export const awardAttemptPoints = async ({ userId, attemptDoc, resultDoc }) => {
  // ফিক্সড রুল: শুধু প্রথম অ্যাটেম্পটেই পয়েন্ট; রি-অ্যাটেম্পটে প্র্যাকটিস হবে কিন্তু পয়েন্ট নয়
  if (Number(attemptDoc.attemptNumber) > 1) {
    return { pointsAwarded: 0, reason: "REATTEMPT_NO_POINTS" };
  }

  // ফিক্সড রুল: 3-Strike Proctoring-এ ডিসকোয়ালিফাই হলে পয়েন্ট নয়
  if (attemptDoc.proctoring?.isDisqualifiedFromPoints) {
    return { pointsAwarded: 0, reason: "PROCTORING_DISQUALIFIED" };
  }

  const correctCount = Math.max(0, Number(resultDoc.correctCount || 0));

  // কোনো উত্তরই সঠিক না হলে 0 পয়েন্ট এবং স্ট্রিকও কাউন্ট হবে না
  if (correctCount === 0) {
    return { pointsAwarded: 0, reason: "NO_CORRECT_ANSWERS" };
  }

  const domain = resultDoc.domain;
  const isAcademic = domain === QUESTION_DOMAINS.ACADEMIC;

  let totalCandidate = correctCount * POINTS_PER_CORRECT;

  if (!isAcademic) {
    const usedToday = await getNonAcademicDailyPointsUsed(userId);
    const remainingCap = Math.max(0, FUN_QUIZ_DAILY_CAP - usedToday);
    totalCandidate = Math.min(totalCandidate, remainingCap);
  }

  let awarded = 0;

  if (totalCandidate > 0) {
    awarded += await createTransactionIdempotent({
      userId,
      domain,
      amount: totalCandidate,
      reason: isAcademic
        ? POINT_REASONS.TEST_COMPLETED
        : POINT_REASONS.QUIZ_COMPLETED,
      refType: "TestAttempt",
      refId: attemptDoc._id,
      idempotencyKey: `attempt:${attemptDoc._id.toString()}:completion`,
      note: `${correctCount} correct answer${correctCount === 1 ? "" : "s"} (+${POINTS_PER_CORRECT} each)`,
    });
  }

  // ডেইলি স্ট্রিক আপডেট ও ৭-দিনের মাইলস্টোন বোনাস (7d -> +7, 14d -> +14, 21d -> +21...)
  const user = await User.findById(userId);
  if (!user) return { pointsAwarded: awarded };

  const todayKey = getISTDateKey(new Date());
  const yesterdayDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getISTDateKey(yesterdayDate);
  const lastActivityKey = user.gamification?.lastActivityDate
    ? getISTDateKey(user.gamification.lastActivityDate)
    : null;

  let nextStreak = user.gamification?.currentStreak || 0;
  let streakAwarded = 0;

  if (lastActivityKey !== todayKey) {
    nextStreak = lastActivityKey === yesterdayKey ? nextStreak + 1 : 1;

    if (nextStreak > 0 && nextStreak % STREAK_MILESTONE_INTERVAL === 0) {
      streakAwarded = await createTransactionIdempotent({
        userId,
        domain,
        amount: nextStreak,
        reason: POINT_REASONS.DAILY_STREAK,
        refType: "TestAttempt",
        refId: attemptDoc._id,
        idempotencyKey: `streak-milestone:${userId.toString()}:${nextStreak}:${todayKey}`,
        note: `${nextStreak}-day study streak milestone bonus (+${nextStreak} pts)`,
      });
      awarded += streakAwarded;
    }
  }

  if (awarded > 0 || lastActivityKey !== todayKey) {
    const prevTotal = user.gamification?.totalPoints || 0;
    const nextTotal = prevTotal + awarded;

    user.gamification.totalPoints = nextTotal;
    if (isAcademic) {
      user.gamification.academicPoints =
        (user.gamification.academicPoints || 0) + awarded;
    } else {
      user.gamification.nonAcademicPoints =
        (user.gamification.nonAcademicPoints || 0) + awarded;
    }
    user.gamification.weeklyPoints =
      (user.gamification.weeklyPoints || 0) + awarded;
    user.gamification.level = Math.floor(nextTotal / 250) + 1;
    user.gamification.currentStreak = nextStreak;
    user.gamification.longestStreak = Math.max(
      user.gamification.longestStreak || 0,
      nextStreak
    );
    user.gamification.lastActivityDate = new Date();

    try {
      await user.save();
    } catch (err) {
      logger.warn({ err, userId }, "Failed to update user gamification counters");
    }
  }

  return { pointsAwarded: awarded, streak: nextStreak, streakBonusAwarded: streakAwarded };
};
