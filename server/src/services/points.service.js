import { User } from "../models/user.model.js";
import { PointTransaction } from "../models/point-transaction.model.js";
import { QUESTION_DOMAINS } from "../constants/question.constants.js";
import { POINT_REASONS } from "../constants/status.constants.js";
import { logger } from "../config/logger.js";

const FUN_QUIZ_DAILY_CAP = 100;
export const POINTS_PER_CORRECT = 2;
export const POINTS_PER_PARTIAL = 1; // C10 policy: partial credit earns half of full-correct points
const STREAK_MILESTONE_INTERVAL = 7;

export const getISTDateKey = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

/**
 * C11: Returns ISO week key in IST (e.g. "2026-W50") so weekly leaderboard
 * rolls over lazily on Monday 00:00 IST with zero cron jobs.
 */
export const getISTWeekKey = (date = new Date()) => {
  const istKey = getISTDateKey(date);
  const [y, m, d] = istKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  const dayNum = utc.getUTCDay() || 7; // Mon=1 .. Sun=7
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc - yearStart) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
};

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
      return 0;
    }
    throw err;
  }
};

/**
 * Awards points and updates daily streak on first attempt (if not disqualified).
 * Policy (C10):
 * - +2 pts per fully CORRECT answer
 * - +1 pt per PARTIAL answer (JEE Advanced / WBJEE Cat III / partial manual grade)
 * - 0 pts if both correctCount and partialCount are 0 (streak does not increment)
 * - 7-day streak milestone bonus: 7d -> +7, 14d -> +14, 21d -> +21...
 * - Non-Academic daily cap: 100 pts/day (IST)
 * Atomicity (C11):
 * - Uses atomic MongoDB $inc / $max / $set updates and lazy weekKey rollover.
 */
export const awardAttemptPoints = async ({ userId, attemptDoc, resultDoc, now = new Date() }) => {
  if (Number(attemptDoc.attemptNumber) > 1) {
    return { pointsAwarded: 0, reason: "REATTEMPT_NO_POINTS" };
  }

  if (attemptDoc.proctoring?.isDisqualifiedFromPoints) {
    return { pointsAwarded: 0, reason: "PROCTORING_DISQUALIFIED" };
  }

  const correctCount = Math.max(0, Number(resultDoc.correctCount || 0));
  const partialCount = Math.max(0, Number(resultDoc.partialCount || 0));

  if (correctCount === 0 && partialCount === 0) {
    return { pointsAwarded: 0, reason: "NO_CORRECT_ANSWERS" };
  }

  const domain = resultDoc.domain;
  const isAcademic = domain === QUESTION_DOMAINS.ACADEMIC;

  let totalCandidate =
    correctCount * POINTS_PER_CORRECT + partialCount * POINTS_PER_PARTIAL;

  if (!isAcademic) {
    const usedToday = await getNonAcademicDailyPointsUsed(userId);
    const remainingCap = Math.max(0, FUN_QUIZ_DAILY_CAP - usedToday);
    totalCandidate = Math.min(totalCandidate, remainingCap);
  }

  let awarded = 0;

  if (totalCandidate > 0) {
    const noteParts = [];
    if (correctCount > 0) {
      noteParts.push(
        `${correctCount} correct (+${POINTS_PER_CORRECT} each)`
      );
    }
    if (partialCount > 0) {
      noteParts.push(
        `${partialCount} partial (+${POINTS_PER_PARTIAL} each)`
      );
    }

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
      note: noteParts.join(", "),
    });
  }

  const user = await User.findById(userId)
    .select("gamification")
    .lean();
  if (!user) return { pointsAwarded: awarded };

  const todayKey = getISTDateKey(now);
  const yesterdayKey = getISTDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const currentWeekKey = getISTWeekKey(now);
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
    try {
      // Step 1: Lazy atomic weekKey rollover — resets weeklyPoints to 0 only if weekKey changed
      await User.updateOne(
        { _id: userId, "gamification.weekKey": { $ne: currentWeekKey } },
        {
          $set: {
            "gamification.weekKey": currentWeekKey,
            "gamification.weeklyPoints": 0,
          },
        }
      );

      // Step 2: Atomic $inc + $max + $set update (no read-modify-write lost updates)
      const incPayload = {};
      if (awarded > 0) {
        incPayload["gamification.totalPoints"] = awarded;
        incPayload["gamification.weeklyPoints"] = awarded;
        if (isAcademic) {
          incPayload["gamification.academicPoints"] = awarded;
        } else {
          incPayload["gamification.nonAcademicPoints"] = awarded;
        }
      }

      const updateOps = {
        $set: {
          "gamification.currentStreak": nextStreak,
          "gamification.lastActivityDate": now,
          "gamification.weekKey": currentWeekKey,
        },
        $max: {
          "gamification.longestStreak": nextStreak,
        },
      };
      if (Object.keys(incPayload).length > 0) {
        updateOps.$inc = incPayload;
      }

      const updatedUser = await User.findOneAndUpdate(
        { _id: userId },
        updateOps,
        { returnDocument: "after", projection: { "gamification.totalPoints": 1, "gamification.level": 1 } }
      ).lean();

      if (updatedUser) {
        const nextLevel = Math.floor((updatedUser.gamification?.totalPoints || 0) / 250) + 1;
        if (nextLevel !== (updatedUser.gamification?.level || 1)) {
          await User.updateOne(
            { _id: userId },
            { $set: { "gamification.level": nextLevel } }
          );
        }
      }
    } catch (err) {
      logger.warn({ err, userId }, "Failed to update user gamification counters");
    }
  }

  return { pointsAwarded: awarded, streak: nextStreak, streakBonusAwarded: streakAwarded };
};

/**
 * Bug #23: Recalculates and applies any point delta after manual grading (or re-grading)
 * of subjective questions, without double-awarding completion points.
 */
export const recalculateAttemptPointsAfterGrading = async ({
  userId,
  attemptDoc,
  resultDoc,
  now = new Date(),
}) => {
  if (Number(attemptDoc.attemptNumber) > 1) {
    return { deltaAwarded: 0, totalPointsAwarded: resultDoc.pointsAwarded || 0 };
  }
  if (attemptDoc.proctoring?.isDisqualifiedFromPoints) {
    return { deltaAwarded: 0, totalPointsAwarded: resultDoc.pointsAwarded || 0 };
  }

  const domain = resultDoc.domain;
  const isAcademic = domain === QUESTION_DOMAINS.ACADEMIC;
  const correctCount = Math.max(0, Number(resultDoc.correctCount || 0));
  const partialCount = Math.max(0, Number(resultDoc.partialCount || 0));

  // Sum previously awarded completion/manual-grade points for this attempt
  const existingAgg = await PointTransaction.aggregate([
    {
      $match: {
        userId: attemptDoc.userId,
        refType: "TestAttempt",
        refId: attemptDoc._id,
        reason: {
          $in: [
            POINT_REASONS.TEST_COMPLETED,
            POINT_REASONS.QUIZ_COMPLETED,
          ],
        },
      },
    },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]);
  const previouslyAwarded = existingAgg[0]?.total || 0;

  // If no completion points were ever awarded and now there are correct/partial answers,
  // delegate to awardAttemptPoints so streak + milestone bonus also fire properly.
  if (previouslyAwarded === 0 && (correctCount > 0 || partialCount > 0)) {
    const res = await awardAttemptPoints({ userId, attemptDoc, resultDoc, now });
    return {
      deltaAwarded: res.pointsAwarded,
      totalPointsAwarded: res.pointsAwarded,
    };
  }

  let expectedTotal =
    correctCount * POINTS_PER_CORRECT + partialCount * POINTS_PER_PARTIAL;

  if (!isAcademic && expectedTotal > previouslyAwarded) {
    const usedToday = await getNonAcademicDailyPointsUsed(userId);
    const remainingCap = Math.max(0, FUN_QUIZ_DAILY_CAP - usedToday);
    expectedTotal = Math.min(expectedTotal, previouslyAwarded + remainingCap);
  }

  const delta = expectedTotal - previouslyAwarded;
  if (delta === 0) {
    return { deltaAwarded: 0, totalPointsAwarded: resultDoc.pointsAwarded || previouslyAwarded };
  }

  await PointTransaction.create({
    userId,
    domain,
    amount: delta,
    reason: isAcademic ? POINT_REASONS.TEST_COMPLETED : POINT_REASONS.QUIZ_COMPLETED,
    refType: "TestAttempt",
    refId: attemptDoc._id,
    idempotencyKey: `attempt:${attemptDoc._id.toString()}:manual-grade:${now.getTime()}:${expectedTotal}`,
    note: `Manual grading points adjustment (${delta > 0 ? "+" : ""}${delta} pts)`,
  });

  const currentWeekKey = getISTWeekKey(now);
  try {
    await User.updateOne(
      { _id: userId, "gamification.weekKey": { $ne: currentWeekKey } },
      {
        $set: {
          "gamification.weekKey": currentWeekKey,
          "gamification.weeklyPoints": 0,
        },
      }
    );

    const incPayload = {
      "gamification.totalPoints": delta,
      "gamification.weeklyPoints": delta,
      ...(isAcademic
        ? { "gamification.academicPoints": delta }
        : { "gamification.nonAcademicPoints": delta }),
    };

    const updatedUser = await User.findOneAndUpdate(
      { _id: userId },
      { $inc: incPayload },
      { returnDocument: "after", projection: { "gamification.totalPoints": 1, "gamification.level": 1 } }
    ).lean();

    if (updatedUser) {
      const safeTotal = Math.max(0, updatedUser.gamification?.totalPoints || 0);
      const nextLevel = Math.floor(safeTotal / 250) + 1;
      if (nextLevel !== (updatedUser.gamification?.level || 1)) {
        await User.updateOne(
          { _id: userId },
          { $set: { "gamification.level": nextLevel } }
        );
      }
    }
  } catch (err) {
    logger.warn({ err, userId }, "Failed to apply manual grading points adjustment");
  }

  const nextResultPoints = Math.max(0, (resultDoc.pointsAwarded || 0) + delta);
  return { deltaAwarded: delta, totalPointsAwarded: nextResultPoints };
};
