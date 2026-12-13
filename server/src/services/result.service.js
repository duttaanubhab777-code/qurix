import { Result } from "../models/result.model.js";
import { TestAttempt } from "../models/attempt.model.js";
import { Test } from "../models/test.model.js";
import { ROLES, normalizeRole } from "../constants/roles.constants.js";
import { ApiError } from "../utils/ApiError.js";
import { parsePagination, buildPaginationMeta } from "../utils/pagination.js";
import { evaluateTestAttempt } from "../utils/calculate-score.js";

const isAdminRole = (user) =>
  Boolean(
    user &&
      [ROLES.ADMIN, ROLES.SUPER_ADMIN].includes(normalizeRole(user.role))
  );

export const listMyResults = async (userId, query = {}) => {
  const { page, limit, skip } = parsePagination(query);
  const filter = { userId };
  if (query.domain) filter.domain = query.domain;

  const [items, total] = await Promise.all([
    Result.find(filter)
      .populate("testId", "title domain testKind language totalMarks durationSeconds")
      .sort({ evaluatedAt: -1 })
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

export const getResultById = async (resultId, user) => {
  const result = await Result.findById(resultId)
    .populate("testId", "title domain testKind language totalMarks durationSeconds createdBy")
    .lean();

  if (!result) {
    throw ApiError.notFound("Result not found");
  }

  const isOwner = result.userId.toString() === user.id;
  const isTeacherOfTest =
    normalizeRole(user?.role) === ROLES.TEACHER &&
    result.testId?.createdBy &&
    result.testId.createdBy.toString() === user.id;

  // E3: Teachers may view results only for their own attempts or tests they created
  if (!isOwner && !isAdminRole(user) && !isTeacherOfTest) {
    throw ApiError.forbidden("You do not have access to this result");
  }

  const [attempt, fullTest] = await Promise.all([
    TestAttempt.findById(result.attemptId).lean(),
    Test.findById(result.testId._id || result.testId)
      .select("+questionSnapshots.answerSnapshot +questionSnapshots.solutionSnapshot")
      .lean(),
  ]);

  let reviewItems = [];
  if (attempt && fullTest) {
    const evaluated = evaluateTestAttempt({ testDoc: fullTest, attemptDoc: attempt });
    const scoreMap = new Map(evaluated.questionResults.map((r) => [r.questionId, r]));
    const respMap = new Map(
      (attempt.responses || []).map((r) => [r.questionId.toString(), r])
    );

    reviewItems = (fullTest.questionSnapshots || []).map((qSnap) => {
      const qId = qSnap.questionId.toString();
      const resp = respMap.get(qId) || null;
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
        evaluation: scoreMap.get(qId) || null,
      };
    });
  }

  return {
    result,
    attempt: attempt
      ? {
          id: attempt._id,
          attemptNumber: attempt.attemptNumber,
          state: attempt.state,
          startedAt: attempt.startedAt,
          submittedAt: attempt.submittedAt,
          totalTimeSpentSec: attempt.totalTimeSpentSec,
          proctoring: attempt.proctoring,
        }
      : null,
    passages: fullTest?.passageSnapshots || [],
    reviewItems,
  };
};
