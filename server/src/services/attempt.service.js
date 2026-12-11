import { Test } from "../models/test.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { Question } from "../models/question.model.js";
import { ATTEMPT_STATES } from "../constants/status.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { evaluateTestAttempt } from "../utils/calculate-score.js";
import { awardAttemptPoints } from "./points.service.js";
import { recordAuditLog } from "../utils/audit.js";

const PROCTORING_STRIKE_LIMIT = 3;

const buildReviewItems = (testDoc, attemptDoc, questionResults = []) => {
  const resultMap = new Map(questionResults.map((r) => [r.questionId, r]));
  const responseMap = new Map(
    (attemptDoc.responses || []).map((r) => [r.questionId.toString(), r])
  );

  return (testDoc.questionSnapshots || []).map((qSnap) => {
    const qId = qSnap.questionId.toString();
    const res = resultMap.get(qId) || null;
    const resp = responseMap.get(qId) || null;

    return {
      questionId: qId,
      position: qSnap.position,
      sectionKey: qSnap.sectionKey,
      type: qSnap.type,
      difficulty: qSnap.difficulty,
      content: qSnap.contentSnapshot,
      options: qSnap.optionsSnapshot,
      marks: qSnap.marksSnapshot,
      studentResponse: resp
        ? {
            selectedOptions: resp.selectedOptions,
            numericalAnswer: resp.numericalAnswer,
            textAnswer: resp.textAnswer,
            answerSheetUrls: resp.answerSheetUrls,
            manualMarksAwarded: resp.manualMarksAwarded,
            timeSpentSec: resp.timeSpentSec,
          }
        : null,
      // সাবমিটের সাথে সাথেই মডেল উত্তর ও সলিউশন চলে আসবে
      modelAnswer: qSnap.answerSnapshot || {},
      modelSolution: qSnap.solutionSnapshot || { hint: "", content: { text: "", assets: [] } },
      evaluation: res,
    };
  });
};

export const startAttempt = async ({ testId, platform = "WEB" }, userId) => {
  const test = await Test.findById(testId).lean();
  if (!test) {
    throw ApiError.notFound("Test not found");
  }

  if (!test.isPublic && test.createdBy.toString() !== userId) {
    throw ApiError.forbidden("You do not have access to this test");
  }

  // একই টেস্টে আগে থেকে IN_PROGRESS অ্যাটেম্পট থাকলে সেটাই রিজিউম করবে
  const existingActive = await TestAttempt.findOne({
    testId,
    userId,
    state: ATTEMPT_STATES.IN_PROGRESS,
    expiresAt: { $gt: new Date() },
  }).lean();

  if (existingActive) {
    return { attempt: existingActive, test, resumed: true };
  }

  const prevCount = await TestAttempt.countDocuments({ testId, userId });
  const startedAt = new Date();
  const expiresAt = new Date(startedAt.getTime() + test.durationSeconds * 1000);

  const attempt = await TestAttempt.create({
    testId,
    userId,
    platform,
    attemptNumber: prevCount + 1,
    state: ATTEMPT_STATES.IN_PROGRESS,
    startedAt,
    expiresAt,
  });

  return { attempt: attempt.toObject(), test, resumed: false };
};

export const saveResponse = async (attemptId, userId, payload) => {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot modify another user's attempt");
  }
  if (attempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    throw ApiError.badRequest("Cannot save response after attempt is submitted");
  }
  if (new Date() > attempt.expiresAt) {
    throw ApiError.badRequest("Test timer has expired; please submit the attempt");
  }

  const existingIdx = attempt.responses.findIndex(
    (r) => r.questionId.toString() === payload.questionId
  );

  const entry = {
    questionId: payload.questionId,
    sectionKey: payload.sectionKey,
    selectedOptions: payload.selectedOptions || [],
    numericalAnswer: payload.numericalAnswer ?? null,
    textAnswer: payload.textAnswer ?? null,
    answerSheetUrls: payload.answerSheetUrls || [],
    markedForReview: Boolean(payload.markedForReview),
    timeSpentSec: payload.timeSpentSec ?? 0,
    answeredAt: new Date(),
  };

  if (existingIdx >= 0) {
    attempt.responses[existingIdx] = {
      ...attempt.responses[existingIdx].toObject(),
      ...entry,
    };
  } else {
    attempt.responses.push(entry);
  }

  await attempt.save();
  return { saved: true, response: entry };
};

/**
 * 3-Strike Proctoring: মোট ভায়োলেশন ৩ হলে পয়েন্ট থেকে ডিসকোয়ালিফাই হবে।
 */
export const recordProctoringEvent = async (attemptId, userId, eventType) => {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot update another user's attempt");
  }
  if (attempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    return { proctoring: attempt.proctoring, totalStrikes: 0 };
  }

  if (eventType === "TAB_SWITCH") attempt.proctoring.tabSwitchCount += 1;
  else if (eventType === "FULLSCREEN_EXIT") attempt.proctoring.fullscreenExitCount += 1;
  else if (eventType === "WINDOW_BLUR") attempt.proctoring.windowBlurCount += 1;

  const totalStrikes =
    attempt.proctoring.tabSwitchCount +
    attempt.proctoring.fullscreenExitCount +
    attempt.proctoring.windowBlurCount;

  if (totalStrikes >= PROCTORING_STRIKE_LIMIT) {
    attempt.proctoring.isDisqualifiedFromPoints = true;
  }

  await attempt.save();

  return {
    proctoring: attempt.proctoring.toObject(),
    totalStrikes,
    strikeLimit: PROCTORING_STRIKE_LIMIT,
  };
};

export const submitAttempt = async (attemptId, userId) => {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot submit another user's attempt");
  }

  const test = await Test.findById(attempt.testId)
    .select("+questionSnapshots.answerSnapshot +questionSnapshots.solutionSnapshot")
    .lean();

  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  // আগে থেকেই সাবমিট হয়ে থাকলে ইডেমপোটেন্টলি আগের রেজাল্ট + মডেল উত্তর ফেরত দেবে
  const existingResult = await Result.findOne({ attemptId: attempt._id }).lean();
  if (existingResult) {
    const evalPreview = evaluateTestAttempt({ testDoc: test, attemptDoc: attempt });
    return {
      attempt: attempt.toObject(),
      result: existingResult,
      reviewItems: buildReviewItems(test, attempt, evalPreview.questionResults),
    };
  }

  const now = new Date();
  attempt.state =
    now > attempt.expiresAt ? ATTEMPT_STATES.TIMED_OUT : ATTEMPT_STATES.SUBMITTED;
  attempt.submittedAt = now;
  attempt.totalTimeSpentSec = Math.min(
    test.durationSeconds,
    Math.max(1, Math.round((now.getTime() - attempt.startedAt.getTime()) / 1000))
  );
  await attempt.save();

  const evaluated = evaluateTestAttempt({ testDoc: test, attemptDoc: attempt });

  const resultDoc = await Result.create({
    attemptId: attempt._id,
    testId: test._id,
    userId: attempt.userId,
    domain: test.domain,
    totalMarks: evaluated.totalMarks,
    obtainedMarks: evaluated.obtainedMarks,
    percentage: evaluated.percentage,
    accuracyPercent: evaluated.accuracyPercent,
    correctCount: evaluated.correctCount,
    incorrectCount: evaluated.incorrectCount,
    unansweredCount: evaluated.unansweredCount,
    pendingManualCount: evaluated.pendingManualCount,
    sectionBreakdown: evaluated.sectionBreakdown,
    subjectBreakdown: evaluated.subjectBreakdown,
    chapterBreakdown: evaluated.chapterBreakdown,
    topicBreakdown: evaluated.topicBreakdown,
    evaluatedAt: now,
  });

  // প্রথম অ্যাটেম্পটে ও ডিসকোয়ালিফাই না হলে পয়েন্ট যোগ করা
  const { pointsAwarded } = await awardAttemptPoints({
    userId: attempt.userId,
    attemptDoc: attempt,
    resultDoc,
  });

  if (pointsAwarded > 0) {
    resultDoc.pointsAwarded = pointsAwarded;
    await resultDoc.save();
  }

  // প্রশ্নগুলোর লাইভ স্ট্যাটস আপডেট (অ্যাসিঙ্ক bulkWrite)
  const statOps = evaluated.questionResults
    .filter((qr) => qr.status !== "UNANSWERED" && qr.status !== "PENDING_MANUAL")
    .map((qr) => ({
      updateOne: {
        filter: { _id: qr.questionId },
        update: {
          $inc: {
            "stats.attemptCount": 1,
            "stats.correctCount": qr.status === "CORRECT" ? 1 : 0,
          },
        },
      },
    }));

  if (statOps.length > 0) {
    await Question.bulkWrite(statOps, { ordered: false }).catch(() => {});
  }

  return {
    attempt: attempt.toObject(),
    result: resultDoc.toObject(),
    reviewItems: buildReviewItems(test, attempt, evaluated.questionResults),
  };
};

/**
 * অ্যাডমিন/রিভিউয়ারের জন্য পেন্ডিং ম্যানুয়াল গ্রেডিং (বোর্ডের বড় প্রশ্ন) তালিকা
 */
export const listPendingManualGrading = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = { pendingManualCount: { $gt: 0 } };

  const [items, total] = await Promise.all([
    Result.find(filter)
      .populate("userId", "fullName username email")
      .populate("testId", "title domain testKind totalMarks")
      .sort({ evaluatedAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Result.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
};

/**
 * টিচার/অ্যাডমিন বড় প্রশ্নের খাতা দেখে নম্বর (manualMarksAwarded) দিলে রেজাল্ট রিক্যালকুলেট হবে
 */
export const gradeManualResponses = async (attemptId, grades = [], auditCtx = {}) => {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.state === ATTEMPT_STATES.IN_PROGRESS) {
    throw ApiError.badRequest("Cannot grade an attempt that is still in progress");
  }

  const test = await Test.findById(attempt.testId)
    .select("+questionSnapshots.answerSnapshot +questionSnapshots.solutionSnapshot")
    .lean();
  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  const gradeMap = new Map(grades.map((g) => [g.questionId.toString(), g.manualMarksAwarded]));
  let updatedResponses = 0;

  for (const resp of attempt.responses) {
    const qid = resp.questionId.toString();
    if (gradeMap.has(qid)) {
      resp.manualMarksAwarded = gradeMap.get(qid);
      updatedResponses += 1;
    }
  }

  if (updatedResponses === 0) {
    throw ApiError.badRequest("None of the provided questionIds matched student responses");
  }

  await attempt.save();

  const evaluated = evaluateTestAttempt({ testDoc: test, attemptDoc: attempt });
  const result = await Result.findOneAndUpdate(
    { attemptId: attempt._id },
    {
      $set: {
        obtainedMarks: evaluated.obtainedMarks,
        percentage: evaluated.percentage,
        accuracyPercent: evaluated.accuracyPercent,
        correctCount: evaluated.correctCount,
        incorrectCount: evaluated.incorrectCount,
        unansweredCount: evaluated.unansweredCount,
        pendingManualCount: evaluated.pendingManualCount,
        sectionBreakdown: evaluated.sectionBreakdown,
        subjectBreakdown: evaluated.subjectBreakdown,
        chapterBreakdown: evaluated.chapterBreakdown,
        topicBreakdown: evaluated.topicBreakdown,
        evaluatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  await recordAuditLog({
    ...auditCtx,
    action: "ATTEMPT_MANUALLY_GRADED",
    resourceType: "TestAttempt",
    resourceId: attempt._id,
    metadata: {
      gradedCount: updatedResponses,
      pendingManualCount: evaluated.pendingManualCount,
      obtainedMarks: evaluated.obtainedMarks,
    },
  });

  return {
    result,
    reviewItems: buildReviewItems(test, attempt, evaluated.questionResults),
  };
};
