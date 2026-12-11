import { Router } from "express";
import * as examController from "../controllers/exam.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createExamSchema,
  updateExamSchema,
  listExamsSchema,
  examIdParamSchema,
} from "../validators/exam.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get("/", validate(listExamsSchema), examController.listExams);
router.get("/:id", validate(examIdParamSchema), examController.getExamById);

router.post("/", ...adminOnly, validate(createExamSchema), examController.createExam);
router.patch("/:id", ...adminOnly, validate(updateExamSchema), examController.updateExam);
router.delete("/:id", ...adminOnly, validate(examIdParamSchema), examController.deleteExam);

export default router;
