import { Router } from "express";
import * as subjectController from "../controllers/subject.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createSubjectSchema,
  updateSubjectSchema,
  listSubjectsSchema,
  subjectIdParamSchema,
} from "../validators/subject.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get("/", validate(listSubjectsSchema), subjectController.listSubjects);
router.get("/:id", validate(subjectIdParamSchema), subjectController.getSubjectById);

router.post("/", ...adminOnly, validate(createSubjectSchema), subjectController.createSubject);
router.patch("/:id", ...adminOnly, validate(updateSubjectSchema), subjectController.updateSubject);
router.delete("/:id", ...adminOnly, validate(subjectIdParamSchema), subjectController.deleteSubject);

export default router;
