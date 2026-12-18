import { Router } from "express";
import * as questionController from "../controllers/question.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  createQuestionSchema,
  bulkCreateQuestionsSchema,
  updateQuestionSchema,
  listQuestionsSchema,
  getQuestionSchema,
  questionIdParamSchema,
  reviewQuestionSchema,
  bulkReviewQuestionsSchema,
  checkDuplicateQuestionSchema,
  bulkAssignSpotlightSchema,
} from "../validators/question.validator.js";

const router = Router();
const canEdit = [requireAuth, requirePermission(PERMISSIONS.QUESTION_CREATE)];
const canApprove = [requireAuth, requirePermission(PERMISSIONS.QUESTION_APPROVE)];
const canDelete = [
  requireAuth,
  requirePermission(
    PERMISSIONS.QUESTION_DELETE_OWN_DRAFT,
    PERMISSIONS.QUESTION_DELETE_SOFT,
    PERMISSIONS.QUESTION_DELETE_HARD
  ),
];

// Static paths must precede /:id
router.post(
  "/check-duplicate",
  ...canEdit,
  validate(checkDuplicateQuestionSchema),
  questionController.checkDuplicateQuestion
);
router.post(
  "/bulk-check-duplicates",
  ...canEdit,
  questionController.bulkCheckDuplicateQuestions
);
router.post(
  "/bulk",
  ...canEdit,
  validate(bulkCreateQuestionsSchema),
  questionController.bulkCreateQuestions
);
router.post(
  "/bulk-assign-spotlight",
  ...canEdit,
  validate(bulkAssignSpotlightSchema),
  questionController.bulkAssignSpotlight
);
router.patch(
  "/bulk-review",
  ...canApprove,
  validate(bulkReviewQuestionsSchema),
  questionController.bulkReviewQuestions
);

router.get(
  "/",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_VIEW),
  validate(listQuestionsSchema),
  questionController.listQuestions
);
router.get(
  "/:id/revisions",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_VIEW),
  validate(questionIdParamSchema),
  questionController.getQuestionRevisions
);
router.get(
  "/:id",
  requireAuth,
  requirePermission(PERMISSIONS.QUESTION_VIEW),
  validate(getQuestionSchema),
  questionController.getQuestionById
);

router.post(
  "/",
  ...canEdit,
  validate(createQuestionSchema),
  questionController.createQuestion
);
router.patch(
  "/:id",
  ...canEdit,
  validate(updateQuestionSchema),
  questionController.updateQuestion
);
router.patch(
  "/:id/review",
  ...canEdit,
  validate(reviewQuestionSchema),
  questionController.reviewQuestion
);
router.delete(
  "/:id",
  ...canDelete,
  validate(questionIdParamSchema),
  questionController.deleteQuestion
);

export default router;
