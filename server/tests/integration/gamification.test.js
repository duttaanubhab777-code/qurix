import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import { connectTestDb, clearTestDb, disconnectTestDb } from "../helpers/db.helper.js";
import { createAuthenticatedUser } from "../helpers/auth.helper.js";
import { User } from "../../src/models/user.model.js";
import { Result } from "../../src/models/result.model.js";
import "../../src/models/test.model.js";
import { evaluateTestAttempt } from "../../src/utils/calculate-score.js";
import {
  awardAttemptPoints,
  getISTWeekKey,
  POINTS_PER_CORRECT,
  POINTS_PER_PARTIAL,
} from "../../src/services/points.service.js";
import { getLeaderboard, getStudentOverview } from "../../src/services/analytics.service.js";
import { QUESTION_DOMAINS, QUESTION_TYPES, SCORING_STRATEGIES } from "../../src/constants/question.constants.js";
import { ROLES } from "../../src/constants/roles.constants.js";

describe("Phase 2 — Scoring Policy, Atomic Gamification & Analytics (C10–C11)", () => {
  beforeAll(async () => {
    await connectTestDb();
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  afterAll(async () => {
    await disconnectTestDb();
  });

  it("C10: tracks PARTIAL separately from CORRECT and awards +1 pt per PARTIAL and +2 pts per CORRECT", async () => {
    const testDoc = {
      totalMarks: 8,
      questionSnapshots: [
        {
          questionId: "q1",
          sectionKey: "PHY",
          type: QUESTION_TYPES.MULTIPLE_CORRECT,
          marksSnapshot: {
            positive: 4,
            negative: 2,
            partial: 1,
            strategy: SCORING_STRATEGIES.PARTIAL_PER_OPTION,
          },
          answerSnapshot: { correctOptions: ["A", "B", "C"] },
        },
        {
          questionId: "q2",
          sectionKey: "PHY",
          type: QUESTION_TYPES.SINGLE_CORRECT,
          marksSnapshot: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          answerSnapshot: { correctOptions: ["D"] },
        },
      ],
    };

    const attemptDoc = {
      responses: [
        { questionId: "q1", selectedOptions: ["A", "B"], timeSpentSec: 40 }, // PARTIAL (+2 marks)
        { questionId: "q2", selectedOptions: ["D"], timeSpentSec: 20 }, // CORRECT (+4 marks)
      ],
    };

    const evaluated = evaluateTestAttempt({ testDoc, attemptDoc });
    expect(evaluated.correctCount).toBe(1);
    expect(evaluated.partialCount).toBe(1);
    expect(evaluated.incorrectCount).toBe(0);
    expect(evaluated.obtainedMarks).toBe(6);
    expect(evaluated.sectionBreakdown[0].correct).toBe(1);
    expect(evaluated.sectionBreakdown[0].partial).toBe(1);

    const { user } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const awarded = await awardAttemptPoints({
      userId: user._id,
      attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
      resultDoc: { ...evaluated, domain: QUESTION_DOMAINS.ACADEMIC },
    });

    expect(awarded.pointsAwarded).toBe(1 * POINTS_PER_CORRECT + 1 * POINTS_PER_PARTIAL);
    expect(awarded.pointsAwarded).toBe(3);

    const freshUser = await User.findById(user._id).lean();
    expect(freshUser.gamification.totalPoints).toBe(3);
    expect(freshUser.gamification.weeklyPoints).toBe(3);
  });

  it("C11: lazily rolls over weeklyPoints when IST weekKey changes and filters stale weeks on WEEKLY leaderboard", async () => {
    const week1Date = new Date("2026-06-01T10:00:00Z"); // Week 23
    const week2Date = new Date("2026-06-10T10:00:00Z"); // Week 24
    const week1Key = getISTWeekKey(week1Date);
    const week2Key = getISTWeekKey(week2Date);
    expect(week1Key).not.toBe(week2Key);

    const { user: activeUser } = await createAuthenticatedUser({ role: ROLES.STUDENT, fullName: "Active Week User" });
    const { user: staleUser } = await createAuthenticatedUser({ role: ROLES.STUDENT, fullName: "Stale Week User" });

    // Both earn points in Week 1
    await awardAttemptPoints({
      userId: activeUser._id,
      attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
      resultDoc: { domain: QUESTION_DOMAINS.ACADEMIC, correctCount: 5, partialCount: 0 },
      now: week1Date,
    });
    await awardAttemptPoints({
      userId: staleUser._id,
      attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
      resultDoc: { domain: QUESTION_DOMAINS.ACADEMIC, correctCount: 20, partialCount: 0 },
      now: week1Date,
    });

    // In Week 2, only activeUser earns 2 points -> their weeklyPoints resets to 2 (not 10 + 2)
    await awardAttemptPoints({
      userId: activeUser._id,
      attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
      resultDoc: { domain: QUESTION_DOMAINS.ACADEMIC, correctCount: 1, partialCount: 0 },
      now: week2Date,
    });

    const freshActive = await User.findById(activeUser._id).lean();
    expect(freshActive.gamification.weekKey).toBe(week2Key);
    expect(freshActive.gamification.weeklyPoints).toBe(2);
    expect(freshActive.gamification.totalPoints).toBe(12);

    // WEEKLY leaderboard in Week 2 must exclude staleUser (who has week1Key)
    const weeklyBoard = await getLeaderboard({ board: "WEEKLY", limit: 20 }, activeUser._id, week2Date);
    expect(weeklyBoard.entries).toHaveLength(1);
    expect(String(weeklyBoard.entries[0].userId)).toBe(String(activeUser._id));
    expect(weeklyBoard.entries[0].points).toBe(2);

    // OVERALL leaderboard includes both
    const allTimeBoard = await getLeaderboard({ board: "OVERALL", limit: 20 }, activeUser._id, week2Date);
    expect(allTimeBoard.entries).toHaveLength(2);
    expect(String(allTimeBoard.entries[0].userId)).toBe(String(staleUser._id));
  });

  it("C11: getStudentOverview counts totalTests > 50 accurately via countDocuments", async () => {
    const { user } = await createAuthenticatedUser({ role: ROLES.STUDENT });

    // Insert 55 results
    const docs = Array.from({ length: 55 }, (_, i) => ({
      attemptId: new mongoose.Types.ObjectId(),
      testId: new mongoose.Types.ObjectId(),
      userId: user._id,
      domain: QUESTION_DOMAINS.ACADEMIC,
      totalMarks: 100,
      obtainedMarks: 80,
      percentage: 80,
      accuracyPercent: 80,
      correctCount: 8,
      partialCount: 0,
      incorrectCount: 2,
      unattemptedCount: 0,
      pendingManualCount: i < 3 ? 1 : 0,
      totalTimeSec: 120,
    }));
    await Result.insertMany(docs);

    const overview = await getStudentOverview(user._id);
    expect(overview.summary.totalTests).toBe(55);
    expect(overview.summary.pendingManualTests).toBe(3);
    expect(overview.recentResults).toHaveLength(10);
  });

  it("C11: concurrent awardAttemptPoints calls use atomic $inc without losing points", async () => {
    const { user } = await createAuthenticatedUser({ role: ROLES.STUDENT });
    const now = new Date("2026-06-15T10:00:00Z");

    // Seed weekKey first so all 10 concurrent calls are same-week increments
    await awardAttemptPoints({
      userId: user._id,
      attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
      resultDoc: { domain: QUESTION_DOMAINS.ACADEMIC, correctCount: 1, partialCount: 0 },
      now,
    });

    await Promise.all(
      Array.from({ length: 10 }, () =>
        awardAttemptPoints({
          userId: user._id,
          attemptDoc: { _id: new mongoose.Types.ObjectId(), attemptNumber: 1 },
          resultDoc: { domain: QUESTION_DOMAINS.ACADEMIC, correctCount: 2, partialCount: 1 }, // +5 pts each
          now,
        })
      )
    );

    const freshUser = await User.findById(user._id).lean();
    expect(freshUser.gamification.totalPoints).toBe(2 + 10 * 5);
    expect(freshUser.gamification.weeklyPoints).toBe(2 + 10 * 5);
  });
});
