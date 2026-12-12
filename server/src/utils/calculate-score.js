import {
  SCORING_STRATEGIES,
  EVALUATION_MODES,
} from "../constants/question.constants.js";
import { NUMERIC_TYPES, SUBJECTIVE_TYPES } from "./question-rules.js";
import {
  normalizeOptionKeys,
  normalizeNumericInput,
  isResponseAttempted,
} from "./normalize-answer.js";

const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

/**
 * Evaluates a single question response and returns { status, marksAwarded, maxMarks }.
 */
export const scoreSingleQuestion = ({
  questionSnapshot,
  response,
  evaluationMode = EVALUATION_MODES.AUTO,
}) => {
  const marking = questionSnapshot.marksSnapshot || {
    positive: 4,
    negative: 0,
    partial: 0,
    strategy: SCORING_STRATEGIES.EXACT_MATCH,
  };

  const positive = Number(marking.positive ?? 4);
  const negative = Number(marking.negative ?? 0);
  const partial = Number(marking.partial ?? 0);
  const strategy = marking.strategy || SCORING_STRATEGIES.EXACT_MATCH;

  const attempted = isResponseAttempted(questionSnapshot.type, response);
  if (!attempted) {
    return {
      status: "UNANSWERED",
      marksAwarded: 0,
      maxMarks: positive,
    };
  }

  const isManual =
    strategy === SCORING_STRATEGIES.MANUAL ||
    SUBJECTIVE_TYPES.has(questionSnapshot.type) ||
    evaluationMode !== EVALUATION_MODES.AUTO;

  if (isManual) {
    if (
      response?.manualMarksAwarded !== null &&
      response?.manualMarksAwarded !== undefined
    ) {
      const clamped = round2(
        Math.min(Math.max(Number(response.manualMarksAwarded), 0), positive)
      );
      let status = "INCORRECT";
      if (clamped >= positive && positive > 0) status = "CORRECT";
      else if (clamped > 0) status = "PARTIAL";

      return { status, marksAwarded: clamped, maxMarks: positive };
    }

    return {
      status: "PENDING_MANUAL",
      marksAwarded: 0,
      maxMarks: positive,
    };
  }

  const answer = questionSnapshot.answerSnapshot || {};

  // Numerical Tolerance
  if (
    strategy === SCORING_STRATEGIES.NUMERICAL_TOLERANCE ||
    NUMERIC_TYPES.has(questionSnapshot.type)
  ) {
    const userVal = normalizeNumericInput(response.numericalAnswer);
    if (userVal === null) {
      return { status: "UNANSWERED", marksAwarded: 0, maxMarks: positive };
    }

    let isCorrect = false;
    const min = answer?.numericRange?.min;
    const max = answer?.numericRange?.max;

    if (typeof min === "number" && typeof max === "number") {
      isCorrect = userVal >= min && userVal <= max;
    } else if (typeof answer?.numericValue === "number") {
      const tolerance = Number(answer.tolerance ?? 0);
      isCorrect = Math.abs(userVal - answer.numericValue) <= tolerance + 1e-9;
    }

    return {
      status: isCorrect ? "CORRECT" : "INCORRECT",
      marksAwarded: isCorrect ? round2(positive) : round2(-negative),
      maxMarks: positive,
    };
  }

  // Option-based strategies (EXACT_MATCH, PARTIAL_PROPORTIONAL, PARTIAL_PER_OPTION)
  const selected = normalizeOptionKeys(response.selectedOptions);
  const correct = normalizeOptionKeys(answer.correctOptions);
  const correctSet = new Set(correct);

  const hasWrongOption = selected.some((k) => !correctSet.has(k));
  const isExactMatch =
    !hasWrongOption &&
    selected.length === correct.length &&
    correct.length > 0;

  if (strategy === SCORING_STRATEGIES.EXACT_MATCH) {
    return {
      status: isExactMatch ? "CORRECT" : "INCORRECT",
      marksAwarded: isExactMatch ? round2(positive) : round2(-negative),
      maxMarks: positive,
    };
  }

  // WBJEE Category III: any wrong option -> 0 (or -negative); exact -> full; subset -> proportional
  if (strategy === SCORING_STRATEGIES.PARTIAL_PROPORTIONAL) {
    if (hasWrongOption) {
      return {
        status: "INCORRECT",
        marksAwarded: negative > 0 ? round2(-negative) : 0,
        maxMarks: positive,
      };
    }
    if (isExactMatch) {
      return {
        status: "CORRECT",
        marksAwarded: round2(positive),
        maxMarks: positive,
      };
    }
    const proportional =
      correct.length > 0 ? round2(positive * (selected.length / correct.length)) : 0;
    return {
      status: "PARTIAL",
      marksAwarded: proportional,
      maxMarks: positive,
    };
  }

  // JEE Advanced: +partial per correct option (default 1), any wrong option -> -negative
  if (strategy === SCORING_STRATEGIES.PARTIAL_PER_OPTION) {
    if (hasWrongOption) {
      return {
        status: "INCORRECT",
        marksAwarded: round2(-negative),
        maxMarks: positive,
      };
    }
    if (isExactMatch) {
      return {
        status: "CORRECT",
        marksAwarded: round2(positive),
        maxMarks: positive,
      };
    }
    const perOption = partial > 0 ? partial : 1;
    const partialMarks = round2(Math.min(perOption * selected.length, positive));
    return {
      status: "PARTIAL",
      marksAwarded: partialMarks,
      maxMarks: positive,
    };
  }

  return {
    status: isExactMatch ? "CORRECT" : "INCORRECT",
    marksAwarded: isExactMatch ? round2(positive) : round2(-negative),
    maxMarks: positive,
  };
};

/**
 * C10 Policy: PARTIAL answers are tracked separately from full CORRECT answers
 * so accuracy and points can distinguish full mastery from partial credit.
 */
const addToBreakdown = (map, key, label, item) => {
  if (!key) return;
  const k = String(key);
  if (!map.has(k)) {
    map.set(k, {
      key: k,
      label: label || k,
      totalQuestions: 0,
      correct: 0,
      partial: 0,
      incorrect: 0,
      unanswered: 0,
      obtainedMarks: 0,
      maxMarks: 0,
      accuracyPercent: 0,
      timeSpentSec: 0,
    });
  }
  const entry = map.get(k);
  entry.totalQuestions += 1;
  entry.maxMarks = round2(entry.maxMarks + item.maxMarks);
  entry.obtainedMarks = round2(entry.obtainedMarks + item.marksAwarded);
  entry.timeSpentSec += Number(item.timeSpentSec || 0);

  if (item.status === "CORRECT") {
    entry.correct += 1;
  } else if (item.status === "PARTIAL") {
    entry.partial += 1;
  } else if (item.status === "INCORRECT") {
    entry.incorrect += 1;
  } else if (item.status === "UNANSWERED") {
    entry.unanswered += 1;
  }
};

const finalizeBreakdown = (map) =>
  [...map.values()].map((entry) => {
    const evaluated = entry.correct + entry.partial + entry.incorrect;
    return {
      ...entry,
      accuracyPercent:
        evaluated > 0 ? round2((entry.correct / evaluated) * 100) : 0,
    };
  });

/**
 * Evaluates a full TestAttempt and returns aggregate score + per-question breakdown.
 */
export const evaluateTestAttempt = ({ testDoc, attemptDoc }) => {
  const sectionMap = new Map(
    (testDoc.sections || []).map((s) => [s.key, s])
  );
  const responseMap = new Map(
    (attemptDoc.responses || []).map((r) => [r.questionId.toString(), r])
  );

  const sectionAttemptedCounter = new Map();
  const sectionBreakdownMap = new Map();
  const subjectBreakdownMap = new Map();
  const chapterBreakdownMap = new Map();
  const topicBreakdownMap = new Map();

  let obtainedMarks = 0;
  let correctCount = 0;
  let partialCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let pendingManualCount = 0;

  const questionResults = [];

  for (const qSnap of testDoc.questionSnapshots || []) {
    const qIdStr = qSnap.questionId.toString();
    const response = responseMap.get(qIdStr) || null;
    const section = sectionMap.get(qSnap.sectionKey) || {};
    const evaluationMode = section.evaluationMode || EVALUATION_MODES.AUTO;
    const attemptLimit = section.attemptLimit ?? null;

    const attempted = isResponseAttempted(qSnap.type, response);
    const currentSecAttempted = sectionAttemptedCounter.get(qSnap.sectionKey) || 0;

    let score;
    if (attempted && attemptLimit !== null && currentSecAttempted >= attemptLimit) {
      score = {
        status: "UNANSWERED",
        marksAwarded: 0,
        maxMarks: Number(qSnap.marksSnapshot?.positive ?? 0),
        ignoredDueToAttemptLimit: true,
      };
    } else {
      if (attempted) {
        sectionAttemptedCounter.set(qSnap.sectionKey, currentSecAttempted + 1);
      }
      score = scoreSingleQuestion({
        questionSnapshot: qSnap,
        response,
        evaluationMode,
      });
    }

    obtainedMarks = round2(obtainedMarks + score.marksAwarded);

    if (score.status === "CORRECT") {
      correctCount += 1;
    } else if (score.status === "PARTIAL") {
      partialCount += 1;
    } else if (score.status === "INCORRECT") {
      incorrectCount += 1;
    } else if (score.status === "PENDING_MANUAL") {
      pendingManualCount += 1;
    } else {
      unansweredCount += 1;
    }

    const breakdownPayload = {
      status: score.status,
      marksAwarded: score.marksAwarded,
      maxMarks: score.maxMarks,
      timeSpentSec: response?.timeSpentSec || 0,
    };

    addToBreakdown(
      sectionBreakdownMap,
      qSnap.sectionKey,
      section.title || qSnap.sectionKey,
      breakdownPayload
    );
    if (qSnap.subjectId) {
      addToBreakdown(
        subjectBreakdownMap,
        qSnap.subjectId.toString(),
        qSnap.subjectId.toString(),
        breakdownPayload
      );
    }
    if (qSnap.chapterId) {
      addToBreakdown(
        chapterBreakdownMap,
        qSnap.chapterId.toString(),
        qSnap.chapterId.toString(),
        breakdownPayload
      );
    }
    if (qSnap.topicSlug) {
      addToBreakdown(
        topicBreakdownMap,
        qSnap.topicSlug,
        qSnap.topicSlug,
        breakdownPayload
      );
    }

    questionResults.push({
      questionId: qIdStr,
      position: qSnap.position,
      sectionKey: qSnap.sectionKey,
      status: score.status,
      marksAwarded: score.marksAwarded,
      maxMarks: score.maxMarks,
      timeSpentSec: response?.timeSpentSec || 0,
      ...(score.ignoredDueToAttemptLimit && { ignoredDueToAttemptLimit: true }),
    });
  }

  const totalMarks = Number(testDoc.totalMarks || 1);
  const percentage = totalMarks > 0 ? round2((obtainedMarks / totalMarks) * 100) : 0;
  const evaluatedAutoCount = correctCount + partialCount + incorrectCount;
  const accuracyPercent =
    evaluatedAutoCount > 0 ? round2((correctCount / evaluatedAutoCount) * 100) : 0;

  return {
    totalMarks,
    obtainedMarks,
    percentage,
    accuracyPercent,
    correctCount,
    partialCount,
    incorrectCount,
    unansweredCount,
    pendingManualCount,
    sectionBreakdown: finalizeBreakdown(sectionBreakdownMap),
    subjectBreakdown: finalizeBreakdown(subjectBreakdownMap),
    chapterBreakdown: finalizeBreakdown(chapterBreakdownMap),
    topicBreakdown: finalizeBreakdown(topicBreakdownMap),
    questionResults,
  };
};
