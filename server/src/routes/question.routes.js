import { Router } from "express";
import * as questionController from "../controllers/question.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createQuestionSchema,
  updateQuestionSchema,
  listQuestionsSchema,
  getQuestionSchema,
  questionIdParamSchema,
  reviewQuestionSchema,
  bulkReviewQuestionsSchema,
  checkDuplicateQuestionSchema,
} from "../validators/question.validator.js";

const router = Router();
const editorRoles = [
  requireAuth,
  requireRole(ROLES.REVIEWER, ROLES.ADMIN, ROLES.SUPER_ADMIN),
];
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

// স্ট্যাটিক পাথগুলো /:id-এর আগে রাখতে হবে
router.post(
  "/check-duplicate",
  ...editorRoles,
  validate(checkDuplicateQuestionSchema),
  questionController.checkDuplicateQuestion
);
router.post(
  "/bulk-check-duplicates",
  ...editorRoles,
  questionController.bulkCheckDuplicateQuestions
);
router.patch(
  "/bulk-review",
  ...editorRoles,
  validate(bulkReviewQuestionsSchema),
  questionController.bulkReviewQuestions
);

// Question Bank is restricted to Admin / Reviewer roles only (students take tests via /tests)
router.get("/", ...editorRoles, validate(listQuestionsSchema), questionController.listQuestions);
router.get("/:id", ...editorRoles, validate(getQuestionSchema), questionController.getQuestionById);

router.post("/", ...editorRoles, validate(createQuestionSchema), questionController.createQuestion);
router.patch("/:id", ...editorRoles, validate(updateQuestionSchema), questionController.updateQuestion);
router.patch(
  "/:id/review",
  ...editorRoles,
  validate(reviewQuestionSchema),
  questionController.reviewQuestion
);
router.delete(
  "/:id",
  ...adminOnly,
  validate(questionIdParamSchema),
  questionController.deleteQuestion
);

export default router;
