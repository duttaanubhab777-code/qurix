import mongoose from "mongoose";
import { Test } from "../models/test.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Result } from "../models/result.model.js";
import { Question } from "../models/question.model.js";
import { UploadAsset } from "../models/upload.model.js";
import { ATTEMPT_STATES } from "../constants/status.constants.js";
import { PERMISSIONS, hasPermission } from "../constants/permissions.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { evaluateTestAttempt } from "../utils/calculate-score.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  awardAttemptPoints,
  recalculateAttemptPointsAfterGrading,
} from "./points.service.js";
import { recordAuditLog } from "../utils/audit.js";
import { notifyUser } from "./notification.service.js";
import { env } from "../config/env.js";

const PROCTORING_STRIKE_LIMIT = 3;
export const SUBMIT_GRACE_PERIOD_MS = 30 * 1000;
const SWEEP_THROTTLE_MS = 5 * 60 * 1000;
let lastGlobalSweepAt = 0;

/**
 * Strips answerSnapshot and solutionSnapshot from a test doc before sending to students.
 */
const stripTestForStudent = (testDoc) => {
  if (!testDoc) return null;
  return {
    ...testDoc,
    questionSnapshots: (testDoc.questionSnapshots || []).map((q) => {
      const { answerSnapshot, solutionSnapshot, ...safe } = q;
      return safe;
    }),
  };
};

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
      source: qSnap.sourceSnapshot || null,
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
      modelAnswer: qSnap.answerSnapshot || {},
      modelSolution: qSnap.solutionSnapshot || { hint: "", content: { text: "", assets: [] } },
      evaluation: res,
    };
  });
};

/**
 * C8: Lazily sweeps expired IN_PROGRESS attempts for a user (or globally when userId is null),
 * transitioning them to TIMED_OUT and generating their Result.
 */
export const sweepExpiredAttempts = async ({ userId = null, limit = 20 } = {}) => {
  const filter = {
    state: ATTEMPT_STATES.IN_PROGRESS,
    expiresAt: { $lte: new Date() },
  };
  if (userId) filter.userId = userId;

  const expired = await TestAttempt.find(filter)
    .select("_id userId")
    .limit(limit)
    .lean();

  let swept = 0;
  for (const item of expired) {
    try {
      await submitAttempt(item._id.toString(), item.userId.toString(), {
        isSystemSweep: true,
      });
      swept += 1;
    } catch {
      // Best-effort sweep; ignore already-transitioned or deleted tests
    }
  }
  return { swept };
};

export const maybeSweepExpiredAttempts = () => {
  if (env.isTest) return;
  const now = Date.now();
  if (now - lastGlobalSweepAt < SWEEP_THROTTLE_MS) return;
  lastGlobalSweepAt = now;
  sweepExpiredAttempts({ limit: 20 }).catch(() => {});
};

/**
 * C1: Fetch a single attempt by ID (owner or grading staff) with stripped test + serverNow.
 */
export const getAttemptById = async (attemptId, actor) => {
  const attempt = await TestAttempt.findById(attemptId).lean();
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }

  const actorId = String(actor?.id || "");
  const isOwner = attempt.userId.toString() === actorId;
  const canGrade = hasPermission(actor?.role, PERMISSIONS.GRADING_PERFORM);

  if (!isOwner && !canGrade) {
    throw ApiError.forbidden("You do not have access to this attempt");
  }

  // C8: If owner reads an expired IN_PROGRESS attempt, lazily finalize it
  let currentAttempt = attempt;
  let result = null;
  if (
    currentAttempt.state === ATTEMPT_STATES.IN_PROGRESS &&
    new Date() > new Date(currentAttempt.expiresAt)
  ) {
    const finalized = await submitAttempt(
      currentAttempt._id.toString(),
      currentAttempt.userId.toString(),
      { isSystemSweep: true }
    );
    currentAttempt = finalized.attempt;
    result = finalized.result;
  } else if (currentAttempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    result = await Result.findOne({ attemptId: currentAttempt._id }).lean();
  }

  const test = await Test.findById(currentAttempt.testId).lean();
  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  return {
    attempt: currentAttempt,
    test: stripTestForStudent(test),
    ...(result && { resultId: result._id }),
    serverNow: new Date().toISOString(),
  };
};

/**
 * C1: List current user's active (IN_PROGRESS) attempts for Dashboard "Resume test" card.
 */
export const listActiveAttempts = async (userId) => {
  await sweepExpiredAttempts({ userId, limit: 10 });
  maybeSweepExpiredAttempts();

  const now = new Date();
  const attempts = await TestAttempt.find({
    userId,
    state: ATTEMPT_STATES.IN_PROGRESS,
    expiresAt: { $gt: now },
  })
    .populate("testId", "title domain testKind durationSeconds totalMarks questionSnapshots")
    .sort({ startedAt: -1 })
    .limit(10)
    .lean();

  const activeAttempts = attempts
    .filter((a) => a.testId)
    .map((a) => ({
      attemptId: a._id,
      testId: a.testId._id,
      testTitle: a.testId.title,
      domain: a.testId.domain,
      testKind: a.testId.testKind,
      totalMarks: a.testId.totalMarks,
      totalQuestions: Array.isArray(a.testId.questionSnapshots)
        ? a.testId.questionSnapshots.length
        : 0,
      answeredCount: Array.isArray(a.responses) ? a.responses.length : 0,
      startedAt: a.startedAt,
      expiresAt: a.expiresAt,
      remainingSec: Math.max(
        0,
        Math.floor((new Date(a.expiresAt).getTime() - now.getTime()) / 1000)
      ),
    }));

  return {
    activeAttempts,
    serverNow: now.toISOString(),
  };
};

/**
 * Starts or resumes an attempt. Retries once on attemptNumber unique index race (C9).
 */
export const startAttempt = async ({ testId, platform = "WEB" }, userId) => {
  const test = await Test.findById(testId).lean();
  if (!test) {
    throw ApiError.notFound("Test not found");
  }

  if (!test.isPublic && test.createdBy.toString() !== userId) {
    throw ApiError.forbidden("You do not have access to this test");
  }

  // Sweep any expired attempt for this user first (C8)
  await sweepExpiredAttempts({ userId, limit: 5 });
  maybeSweepExpiredAttempts();

  const now = new Date();
  const existingActive = await TestAttempt.findOne({
    testId,
    userId,
    state: ATTEMPT_STATES.IN_PROGRESS,
    expiresAt: { $gt: now },
  }).lean();

  if (existingActive) {
    return {
      attempt: existingActive,
      test: stripTestForStudent(test),
      resumed: true,
      serverNow: now.toISOString(),
    };
  }

  const createOnce = async () => {
    const latest = await TestAttempt.findOne({ testId, userId })
      .sort({ attemptNumber: -1 })
      .select("attemptNumber")
      .lean();
    const nextAttemptNumber = (latest?.attemptNumber || 0) + 1;
    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + test.durationSeconds * 1000);

    return TestAttempt.create({
      testId,
      userId,
      platform,
      attemptNumber: nextAttemptNumber,
      state: ATTEMPT_STATES.IN_PROGRESS,
      startedAt,
      expiresAt,
    });
  };

  let attempt;
  try {
    attempt = await createOnce();
  } catch (err) {
    // C9: retry once on concurrent attemptNumber unique-key race
    if (err?.code === 11000) {
      attempt = await createOnce();
    } else {
      throw err;
    }
  }

  return {
    attempt: attempt.toObject(),
    test: stripTestForStudent(test),
    resumed: false,
    serverNow: new Date().toISOString(),
  };
};

/**
 * Helper: validates a response against the test's question snapshot map and performs an
 * atomic per-question upsert ($set with arrayFilters + $push fallback) with monotonic seq guard.
 */
const isResponseAttempted = (r = {}) =>
  (Array.isArray(r.selectedOptions) && r.selectedOptions.length > 0) ||
  (r.numericalAnswer !== null && r.numericalAnswer !== undefined && r.numericalAnswer !== "") ||
  Boolean(r.textAnswer && String(r.textAnswer).trim().length > 0) ||
  (Array.isArray(r.answerSheetUrls) && r.answerSheetUrls.length > 0);

const atomicUpsertSingleResponse = async ({
  attemptId,
  userId,
  qSnapMap,
  sectionMetaMap = null,
  attemptContext = null,
  payload,
  now = new Date(),
}) => {
  const qIdStr = String(payload.questionId);
  const qSnap = qSnapMap.get(qIdStr);
  if (!qSnap) {
    throw ApiError.badRequest("Question does not belong to this test");
  }

  const validOptionKeys = new Set(
    (qSnap.optionsSnapshot || []).map((o) => String(o.key).toUpperCase())
  );
  const selectedOptions = (payload.selectedOptions || []).map((k) =>
    String(k).toUpperCase()
  );

  if (validOptionKeys.size > 0 && selectedOptions.length > 0) {
    const invalidKey = selectedOptions.find((k) => !validOptionKeys.has(k));
    if (invalidKey) {
      throw ApiError.badRequest(`Invalid option key "${invalidKey}" for this question`);
    }
  }

  const qOid = new mongoose.Types.ObjectId(qIdStr);
  const incomingSeq =
    payload.seq !== undefined && payload.seq !== null && Number.isFinite(Number(payload.seq))
      ? Number(payload.seq)
      : null;

  const clientUpdatedAt = payload.clientUpdatedAt
    ? new Date(payload.clientUpdatedAt)
    : null;
  const safeClientUpdatedAt =
    clientUpdatedAt && !Number.isNaN(clientUpdatedAt.getTime())
      ? clientUpdatedAt
      : null;

  const incomingSheetUrls = Array.isArray(payload.answerSheetUrls)
    ? [...new Set(payload.answerSheetUrls.map((u) => String(u).trim()).filter(Boolean))]
    : [];
  const existingRespForQ = (attemptContext?.responses || []).find(
    (r) => String(r.questionId) === qIdStr
  );
  const existingUrlSet = new Set(
    Array.isArray(existingRespForQ?.answerSheetUrls)
      ? existingRespForQ.answerSheetUrls.map((u) => String(u).trim()).filter(Boolean)
      : []
  );

  let validSheetUrls = [];
  const itemWarnings = [];
  if (incomingSheetUrls.length > 0) {
    const ownedAssets = await UploadAsset.find({
      uploadedBy: userId,
      attemptId,
      secureUrl: { $in: incomingSheetUrls },
      publicId: { $regex: /^qurix\/answer-sheets\// },
    })
      .select("secureUrl")
      .lean();
    const ownedUrlSet = new Set(ownedAssets.map((a) => a.secureUrl));
    for (const u of incomingSheetUrls) {
      if (ownedUrlSet.has(u) || existingUrlSet.has(u)) {
        validSheetUrls.push(u);
      } else {
        itemWarnings.push(`Ignored invalid or expired answer sheet URL for question ${qIdStr}`);
      }
    }
  }

  const entry = {
    questionId: qOid,
    sectionKey: qSnap.sectionKey || payload.sectionKey || "GENERAL",
    selectedOptions,
    numericalAnswer: payload.numericalAnswer ?? null,
    textAnswer: payload.textAnswer ?? null,
    answerSheetUrls: validSheetUrls,
    markedForReview: Boolean(payload.markedForReview),
    timeSpentSec: payload.timeSpentSec ?? 0,
    seq: incomingSeq ?? 0,
    clientUpdatedAt: safeClientUpdatedAt,
    answeredAt: now,
  };

  // Bug #22: Enforce section-level attemptLimit and sectionTimeLimitSec
  const secKey = entry.sectionKey;
  const secMeta = sectionMetaMap?.get(secKey);
  if (secMeta) {
    if (secMeta.sectionTimeLimitSec && Number(secMeta.sectionTimeLimitSec) > 0) {
      const startedMap = attemptContext?.sectionStartedAt || {};
      const existingStart =
        startedMap instanceof Map ? startedMap.get(secKey) : startedMap[secKey];
      if (existingStart) {
        const startMs = new Date(existingStart).getTime();
        const deadlineMs = startMs + Number(secMeta.sectionTimeLimitSec) * 1000;
        const effectiveTimeMs =
          safeClientUpdatedAt && safeClientUpdatedAt.getTime() <= now.getTime()
            ? safeClientUpdatedAt.getTime()
            : now.getTime();
        if (effectiveTimeMs > deadlineMs) {
          throw ApiError.badRequest(`Time limit for section "${secKey}" has expired`);
        }
      } else {
        await TestAttempt.updateOne(
          {
            _id: attemptId,
            userId,
            state: ATTEMPT_STATES.IN_PROGRESS,
            [`sectionStartedAt.${secKey}`]: { $exists: false },
          },
          { $set: { [`sectionStartedAt.${secKey}`]: now } }
        );
        if (attemptContext) {
          if (!attemptContext.sectionStartedAt) attemptContext.sectionStartedAt = {};
          if (attemptContext.sectionStartedAt instanceof Map) {
            attemptContext.sectionStartedAt.set(secKey, now);
          } else {
            attemptContext.sectionStartedAt[secKey] = now;
          }
        }
      }
    }

    if (secMeta.attemptLimit && Number(secMeta.attemptLimit) > 0 && isResponseAttempted(entry)) {
      const currentResponses = attemptContext?.responses || [];
      const otherAttempted = currentResponses.filter(
        (r) =>
          (r.sectionKey || "GENERAL") === secKey &&
          String(r.questionId) !== qIdStr &&
          isResponseAttempted(r)
      ).length;
      if (otherAttempted >= Number(secMeta.attemptLimit)) {
        throw ApiError.badRequest(
          `Section "${secKey}" allows at most ${secMeta.attemptLimit} attempted question(s). Clear another answer in this section first.`
        );
      }
    }
  }

  const buildSetUpdate = () => ({
    $set: {
      "responses.$[el].sectionKey": entry.sectionKey,
      "responses.$[el].selectedOptions": entry.selectedOptions,
      "responses.$[el].numericalAnswer": entry.numericalAnswer,
      "responses.$[el].textAnswer": entry.textAnswer,
      "responses.$[el].answerSheetUrls": entry.answerSheetUrls,
      "responses.$[el].markedForReview": entry.markedForReview,
      "responses.$[el].timeSpentSec": entry.timeSpentSec,
      "responses.$[el].seq": entry.seq,
      "responses.$[el].clientUpdatedAt": entry.clientUpdatedAt,
      "responses.$[el].answeredAt": entry.answeredAt,
    },
  });

  const arrayFilter =
    incomingSeq !== null
      ? {
          $and: [
            { "el.questionId": qOid },
            {
              $or: [
                { "el.seq": { $lte: incomingSeq } },
                { "el.seq": { $exists: false } },
              ],
            },
          ],
        }
      : { "el.questionId": qOid };

  // Step 1: Atomic update if response for questionId already exists
  const updateRes = await TestAttempt.updateOne(
    {
      _id: attemptId,
      userId,
      state: ATTEMPT_STATES.IN_PROGRESS,
      "responses.questionId": qOid,
    },
    buildSetUpdate(),
    { arrayFilters: [arrayFilter] }
  );

  if (updateRes.matchedCount === 1) {
    return {
      saved: true,
      stale: incomingSeq !== null && updateRes.modifiedCount === 0,
      response: entry,
    };
  }

  // Step 2: Atomic conditional $push if questionId does not exist yet
  const pushRes = await TestAttempt.updateOne(
    {
      _id: attemptId,
      userId,
      state: ATTEMPT_STATES.IN_PROGRESS,
      "responses.questionId": { $ne: qOid },
    },
    { $push: { responses: entry } }
  );

  if (pushRes.modifiedCount === 1) {
    return { saved: true, stale: false, response: entry, warnings: itemWarnings };
  }

  // Step 3: Another concurrent request pushed this exact questionId moments ago; retry $set once
  const retryRes = await TestAttempt.updateOne(
    {
      _id: attemptId,
      userId,
      state: ATTEMPT_STATES.IN_PROGRESS,
      "responses.questionId": qOid,
    },
    buildSetUpdate(),
    { arrayFilters: [arrayFilter] }
  );

  return {
    saved: retryRes.matchedCount === 1,
    stale: incomingSeq !== null && retryRes.modifiedCount === 0,
    response: entry,
  };
};

const loadAttemptAndSnapshotMap = async (attemptId, userId) => {
  const attempt = await TestAttempt.findById(attemptId)
    .select("_id testId userId state expiresAt sectionStartedAt responses")
    .lean();

  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot modify another user's attempt");
  }
  if (attempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    throw ApiError.badRequest("Cannot save response after attempt is submitted");
  }
  if (new Date() > new Date(attempt.expiresAt)) {
    throw ApiError.badRequest("Test timer has expired; please submit the attempt");
  }

  const test = await Test.findById(attempt.testId)
    .select(
      "sections questionSnapshots.questionId questionSnapshots.sectionKey questionSnapshots.type questionSnapshots.optionsSnapshot.key"
    )
    .lean();

  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  const qSnapMap = new Map(
    (test.questionSnapshots || []).map((q) => [q.questionId.toString(), q])
  );
  const sectionMetaMap = new Map(
    (test.sections || []).map((sec) => [sec.key, sec])
  );

  return { attempt, qSnapMap, sectionMetaMap };
};

/**
 * C2: Atomic single-question autosave (zero lost answers under parallel writes).
 */
export const saveResponse = async (attemptId, userId, payload) => {
  const { attempt, qSnapMap, sectionMetaMap } = await loadAttemptAndSnapshotMap(attemptId, userId);
  const now = new Date();
  const result = await atomicUpsertSingleResponse({
    attemptId,
    userId,
    qSnapMap,
    sectionMetaMap,
    attemptContext: attempt,
    payload,
    now,
  });

  return {
    ...result,
    serverNow: now.toISOString(),
  };
};

/**
 * C2: Atomic bulk response autosave (used for outbox flush & offline sync).
 */
export const markSectionStarted = async (attemptId, userId, sectionKey) => {
  const attempt = await TestAttempt.findById(attemptId)
    .select("_id testId userId state expiresAt sectionStartedAt")
    .lean();
  if (!attempt || String(attempt.userId) !== String(userId)) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    throw ApiError.badRequest("Attempt is no longer in progress");
  }
  const secKey = String(sectionKey || "").trim().toUpperCase();
  if (!secKey) {
    throw ApiError.badRequest("sectionKey is required");
  }
  const now = new Date();
  const startedMap = attempt.sectionStartedAt || {};
  const existingStart =
    startedMap instanceof Map ? startedMap.get(secKey) : startedMap[secKey];
  if (!existingStart) {
    await TestAttempt.updateOne(
      {
        _id: attemptId,
        userId,
        state: ATTEMPT_STATES.IN_PROGRESS,
        [`sectionStartedAt.${secKey}`]: { $exists: false },
      },
      { $set: { [`sectionStartedAt.${secKey}`]: now } }
    );
  }
  const updatedMap =
    startedMap instanceof Map ? Object.fromEntries(startedMap.entries()) : { ...startedMap };
  if (!updatedMap[secKey]) updatedMap[secKey] = now;
  return {
    sectionStartedAt: updatedMap,
    serverNow: now.toISOString(),
  };
};

export const saveBulkResponses = async (attemptId, userId, responsesList = []) => {
  const { attempt, qSnapMap, sectionMetaMap } = await loadAttemptAndSnapshotMap(attemptId, userId);
  const now = new Date();
  const savedIds = [];
  const staleIds = [];
  const rejected = [];
  const warnings = [];

  for (const item of responsesList) {
    try {
      const res = await atomicUpsertSingleResponse({
        attemptId,
        userId,
        qSnapMap,
        sectionMetaMap,
        attemptContext: attempt,
        payload: item,
        now,
      });
      if (res.saved && !res.stale && res.response) {
        const idx = (attempt.responses || []).findIndex(
          (r) => String(r.questionId) === String(item.questionId)
        );
        if (idx >= 0) attempt.responses[idx] = res.response;
        else attempt.responses.push(res.response);
      }
      if (Array.isArray(res.warnings) && res.warnings.length > 0) {
        warnings.push(...res.warnings);
      }
      if (res.stale) staleIds.push(String(item.questionId));
      else if (res.saved) savedIds.push(String(item.questionId));
    } catch (err) {
      if (err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500) {
        rejected.push({
          questionId: String(item.questionId),
          seq: item.seq ?? null,
          reason: err.message || "Response rejected",
          code: err.code || "REJECTED",
        });
      } else {
        throw err;
      }
    }
  }

  return {
    savedCount: savedIds.length,
    staleCount: staleIds.length,
    rejectedCount: rejected.length,
    rejected,
    warnings,
    serverNow: now.toISOString(),
  };
};

/**
 * 3-Strike Proctoring (atomic $inc to avoid version conflicts during concurrent autosaves).
 */
const PROCTORING_EVENT_FIELDS = {
  TAB_SWITCH: "proctoring.tabSwitchCount",
  FULLSCREEN_EXIT: "proctoring.fullscreenExitCount",
  WINDOW_BLUR: "proctoring.windowBlurCount",
  SCREENSHOT_ATTEMPT: "proctoring.screenshotAttemptCount",
  SPLIT_SCREEN: "proctoring.splitScreenCount",
  FLOATING_WINDOW: "proctoring.floatingWindowCount",
  CALL_OR_BACKGROUND: "proctoring.callOrBackgroundCount",
};

const computeTotalStrikes = (p = {}) =>
  (p.tabSwitchCount || 0) +
  (p.fullscreenExitCount || 0) +
  (p.windowBlurCount || 0) +
  (p.screenshotAttemptCount || 0) +
  (p.splitScreenCount || 0) +
  (p.floatingWindowCount || 0) +
  (p.callOrBackgroundCount || 0);

export const recordProctoringEvent = async (attemptId, userId, eventType) => {
  const attempt = await TestAttempt.findById(attemptId)
    .select("_id userId state proctoring")
    .lean();
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot update another user's attempt");
  }
  if (attempt.state !== ATTEMPT_STATES.IN_PROGRESS) {
    const p = attempt.proctoring || {};
    return {
      proctoring: p,
      totalStrikes: computeTotalStrikes(p),
      strikeLimit: PROCTORING_STRIKE_LIMIT,
      serverNow: new Date().toISOString(),
    };
  }

  const incField = PROCTORING_EVENT_FIELDS[eventType] || "proctoring.windowBlurCount";

  let updated = await TestAttempt.findOneAndUpdate(
    { _id: attemptId, userId, state: ATTEMPT_STATES.IN_PROGRESS },
    { $inc: { [incField]: 1 } },
    { returnDocument: "after", projection: { proctoring: 1 } }
  ).lean();

  if (!updated) {
    updated = { proctoring: attempt.proctoring };
  }

  const p = updated.proctoring || {};
  const totalStrikes = computeTotalStrikes(p);

  if (totalStrikes >= PROCTORING_STRIKE_LIMIT && !p.isDisqualifiedFromPoints) {
    await TestAttempt.updateOne(
      { _id: attemptId },
      { $set: { "proctoring.isDisqualifiedFromPoints": true } }
    );
    p.isDisqualifiedFromPoints = true;
  }

  return {
    proctoring: p,
    totalStrikes,
    strikeLimit: PROCTORING_STRIKE_LIMIT,
    serverNow: new Date().toISOString(),
  };
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * C3: Atomic, idempotent submitAttempt.
 * Concurrent double-submits never throw 500 and always produce exactly 1 Result + 1 points award.
 */
export const submitAttempt = async (
  attemptId,
  userId,
  { responses: safetyNetResponses = null, isSystemSweep = false, autoSubmitReason = "" } = {}
) => {
  const attemptMeta = await TestAttempt.findById(attemptId)
    .select("_id testId userId state startedAt expiresAt")
    .lean();

  if (!attemptMeta) {
    throw ApiError.notFound("Attempt not found");
  }
  if (!isSystemSweep && attemptMeta.userId.toString() !== userId) {
    throw ApiError.forbidden("You cannot submit another user's attempt");
  }

  const test = await Test.findById(attemptMeta.testId)
    .select("+questionSnapshots.answerSnapshot +questionSnapshots.solutionSnapshot")
    .lean();

  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  // C2 safety net: if client included local responses with submit while still IN_PROGRESS,
  // accept them only within the short post-expiry grace period.
  const flushNow = new Date();
  const expiresAtMs = new Date(attemptMeta.expiresAt).getTime();
  const withinGracePeriod =
    Number.isFinite(expiresAtMs) && flushNow.getTime() <= expiresAtMs + SUBMIT_GRACE_PERIOD_MS;

  if (
    attemptMeta.state === ATTEMPT_STATES.IN_PROGRESS &&
    withinGracePeriod &&
    Array.isArray(safetyNetResponses) &&
    safetyNetResponses.length > 0
  ) {
    const qSnapMap = new Map(
      (test.questionSnapshots || []).map((q) => [q.questionId.toString(), q])
    );
    for (const item of safetyNetResponses) {
      if (qSnapMap.has(String(item.questionId))) {
        await atomicUpsertSingleResponse({
          attemptId,
          userId: attemptMeta.userId,
          qSnapMap,
          payload: item,
          now: flushNow,
        }).catch(() => {});
      }
    }
  }

  const now = new Date();
  const targetState =
    now > new Date(attemptMeta.expiresAt)
      ? ATTEMPT_STATES.TIMED_OUT
      : ATTEMPT_STATES.SUBMITTED;
  const totalTimeSpentSec = Math.min(
    test.durationSeconds,
    Math.max(1, Math.round((now.getTime() - new Date(attemptMeta.startedAt).getTime()) / 1000))
  );

  const submitSetFields = {
    state: targetState,
    submittedAt: now,
    totalTimeSpentSec,
  };
  const cleanAutoReason = String(autoSubmitReason || "").trim().slice(0, 120);
  if (cleanAutoReason) {
    submitSetFields["proctoring.autoSubmittedReason"] = cleanAutoReason;
  }

  // Atomic state transition: only ONE concurrent caller can win IN_PROGRESS -> SUBMITTED/TIMED_OUT
  const transitioned = await TestAttempt.findOneAndUpdate(
    { _id: attemptId, state: ATTEMPT_STATES.IN_PROGRESS },
    {
      $set: submitSetFields,
    },
    { returnDocument: "after" }
  ).lean();

  if (!transitioned) {
    // Another request already submitted this attempt — wait briefly for its Result to be committed
    let existingResult = null;
    for (let i = 0; i < 15; i += 1) {
      existingResult = await Result.findOne({ attemptId }).lean();
      if (existingResult) break;
      await wait(40);
    }

    const latestAttempt = await TestAttempt.findById(attemptId).lean();
    const evalPreview = evaluateTestAttempt({ testDoc: test, attemptDoc: latestAttempt });

    if (!existingResult) {
      // Fallback: upsert Result idempotently if winner crashed before Result write
      existingResult = await Result.findOneAndUpdate(
        { attemptId: latestAttempt._id },
        {
          $setOnInsert: {
            attemptId: latestAttempt._id,
            testId: test._id,
            userId: latestAttempt.userId,
            domain: test.domain,
            totalMarks: evalPreview.totalMarks,
            obtainedMarks: evalPreview.obtainedMarks,
            percentage: evalPreview.percentage,
            accuracyPercent: evalPreview.accuracyPercent,
            correctCount: evalPreview.correctCount,
            partialCount: evalPreview.partialCount,
            incorrectCount: evalPreview.incorrectCount,
            unansweredCount: evalPreview.unansweredCount,
            pendingManualCount: evalPreview.pendingManualCount,
            sectionBreakdown: evalPreview.sectionBreakdown,
            subjectBreakdown: evalPreview.subjectBreakdown,
            chapterBreakdown: evalPreview.chapterBreakdown,
            topicBreakdown: evalPreview.topicBreakdown,
            evaluatedAt: now,
          },
        },
        { upsert: true, returnDocument: "after" }
      ).lean();
    }

    return {
      attempt: latestAttempt,
      result: existingResult,
      reviewItems: buildReviewItems(test, latestAttempt, evalPreview.questionResults),
      serverNow: new Date().toISOString(),
    };
  }

  // Winner path: evaluate and upsert Result
  const evaluated = evaluateTestAttempt({ testDoc: test, attemptDoc: transitioned });

  let resultDoc = await Result.findOneAndUpdate(
    { attemptId: transitioned._id },
    {
      $setOnInsert: {
        attemptId: transitioned._id,
        testId: test._id,
        userId: transitioned.userId,
        domain: test.domain,
        totalMarks: evaluated.totalMarks,
        obtainedMarks: evaluated.obtainedMarks,
        percentage: evaluated.percentage,
        accuracyPercent: evaluated.accuracyPercent,
        correctCount: evaluated.correctCount,
        partialCount: evaluated.partialCount,
        incorrectCount: evaluated.incorrectCount,
        unansweredCount: evaluated.unansweredCount,
        pendingManualCount: evaluated.pendingManualCount,
        sectionBreakdown: evaluated.sectionBreakdown,
        subjectBreakdown: evaluated.subjectBreakdown,
        chapterBreakdown: evaluated.chapterBreakdown,
        topicBreakdown: evaluated.topicBreakdown,
        evaluatedAt: now,
      },
    },
    { upsert: true, returnDocument: "after" }
  ).lean();

  // Award points idempotently
  const { pointsAwarded } = await awardAttemptPoints({
    userId: transitioned.userId,
    attemptDoc: transitioned,
    resultDoc,
    now,
  });

  if (pointsAwarded > 0) {
    resultDoc = await Result.findOneAndUpdate(
      { _id: resultDoc._id },
      { $set: { pointsAwarded } },
      { returnDocument: "after" }
    ).lean();
  }

  // Update live question stats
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
    attempt: transitioned,
    result: resultDoc,
    reviewItems: buildReviewItems(test, transitioned, evaluated.questionResults),
    serverNow: new Date().toISOString(),
  };
};

const isAdminActor = (actor) =>
  actor?.role === ROLES.ADMIN || actor?.role === ROLES.SUPER_ADMIN;

export const listPendingManualGrading = async (query = {}, actor = null) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = { pendingManualCount: { $gt: 0 } };

  if (actor?.id && !isAdminActor(actor)) {
    const ownedTests = await Test.find({ createdBy: actor.id }).select("_id").lean();
    filter.testId = { $in: ownedTests.map((t) => t._id) };
    filter.userId = { $ne: actor.id };
  }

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

export const gradeManualResponses = async (
  attemptId,
  grades = [],
  auditCtx = {},
  actor = null
) => {
  const attempt = await TestAttempt.findById(attemptId);
  if (!attempt) {
    throw ApiError.notFound("Attempt not found");
  }
  if (attempt.state === ATTEMPT_STATES.IN_PROGRESS) {
    throw ApiError.badRequest("Cannot grade an attempt that is still in progress");
  }

  if (actor?.id && attempt.userId && attempt.userId.toString() === actor.id.toString()) {
    throw ApiError.forbidden("You cannot grade your own attempt");
  }

  const test = await Test.findById(attempt.testId)
    .select("+questionSnapshots.answerSnapshot +questionSnapshots.solutionSnapshot")
    .lean();
  if (!test) {
    throw ApiError.notFound("Associated test not found");
  }

  if (actor?.id && !isAdminActor(actor)) {
    const creatorId = test.createdBy?.toString?.() || null;
    if (!creatorId || creatorId !== actor.id.toString()) {
      throw ApiError.forbidden("Teachers can only grade attempts on tests they created");
    }
  }

  const maxMarksByQid = new Map(
    (test.questionSnapshots || []).map((q) => [
      q.questionId.toString(),
      Number(q.marksSnapshot?.positive ?? 0),
    ])
  );

  const gradeMap = new Map(grades.map((g) => [g.questionId.toString(), g.manualMarksAwarded]));
  let updatedResponses = 0;

  for (const resp of attempt.responses) {
    const qid = resp.questionId.toString();
    if (gradeMap.has(qid)) {
      const maxMarks = maxMarksByQid.get(qid);
      const rawAward = Number(gradeMap.get(qid));
      resp.manualMarksAwarded =
        typeof maxMarks === "number" && maxMarks >= 0
          ? Math.min(Math.max(rawAward, 0), maxMarks)
          : Math.max(rawAward, 0);
      updatedResponses += 1;
    }
  }

  if (updatedResponses === 0) {
    throw ApiError.badRequest("None of the provided questionIds matched student responses");
  }

  await attempt.save();

  const evaluated = evaluateTestAttempt({ testDoc: test, attemptDoc: attempt });
  let result = await Result.findOneAndUpdate(
    { attemptId: attempt._id },
    {
      $set: {
        obtainedMarks: evaluated.obtainedMarks,
        percentage: evaluated.percentage,
        accuracyPercent: evaluated.accuracyPercent,
        correctCount: evaluated.correctCount,
        partialCount: evaluated.partialCount,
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

  if (attempt.userId && result) {
    const pointsRes = await recalculateAttemptPointsAfterGrading({
      userId: attempt.userId,
      attemptDoc: attempt,
      resultDoc: result,
    });
    if (
      typeof pointsRes?.totalPointsAwarded === "number" &&
      pointsRes.totalPointsAwarded !== result.pointsAwarded
    ) {
      result = await Result.findOneAndUpdate(
        { _id: result._id },
        { $set: { pointsAwarded: pointsRes.totalPointsAwarded } },
        { returnDocument: "after" }
      ).lean();
    }
  }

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

  if (attempt.userId) {
    await notifyUser({
      userId: attempt.userId,
      type: "GRADING_COMPLETED",
      title: `Grading updated for ${test.title || "your test"}`,
      body: `Score: ${evaluated.obtainedMarks}/${evaluated.totalMarks} (${evaluated.percentage}%). Tap to view detailed results.`,
      link: result?._id ? `/results/${result._id}` : "/results",
      meta: {
        attemptId: attempt._id.toString(),
        resultId: result?._id?.toString() || null,
        pendingManualCount: evaluated.pendingManualCount,
      },
    });
  }

  return {
    result,
    reviewItems: buildReviewItems(test, attempt, evaluated.questionResults),
  };
};
