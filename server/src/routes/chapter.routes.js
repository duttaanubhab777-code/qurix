import { Router } from "express";
import * as chapterController from "../controllers/chapter.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/role.middleware.js";
import { ROLES } from "../constants/roles.constants.js";
import {
  createChapterSchema,
  updateChapterSchema,
  listChaptersSchema,
  chapterIdParamSchema,
  addChapterTopicSchema,
  removeChapterTopicSchema,
} from "../validators/chapter.validator.js";

const router = Router();
const adminOnly = [requireAuth, requireRole(ROLES.ADMIN, ROLES.SUPER_ADMIN)];

router.get("/", validate(listChaptersSchema), chapterController.listChapters);
router.get("/:id", validate(chapterIdParamSchema), chapterController.getChapterById);

router.post("/", ...adminOnly, validate(createChapterSchema), chapterController.createChapter);
router.patch("/:id", ...adminOnly, validate(updateChapterSchema), chapterController.updateChapter);
router.delete("/:id", ...adminOnly, validate(chapterIdParamSchema), chapterController.deleteChapter);

router.post(
  "/:id/topics",
  ...adminOnly,
  validate(addChapterTopicSchema),
  chapterController.addChapterTopic
);
router.delete(
  "/:id/topics/:topicSlug",
  ...adminOnly,
  validate(removeChapterTopicSchema),
  chapterController.removeChapterTopic
);

export default router;
