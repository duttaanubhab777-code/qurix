import { Router } from "express";
import * as chapterController from "../controllers/chapter.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  createChapterSchema,
  updateChapterSchema,
  listChaptersSchema,
  chapterIdParamSchema,
  addChapterTopicSchema,
  removeChapterTopicSchema,
  mergeChapterSchema,
} from "../validators/chapter.validator.js";

const router = Router();
const canCreateChapter = [requireAuth, requirePermission(PERMISSIONS.CHAPTER_CREATE)];
const canManageChapter = [requireAuth, requirePermission(PERMISSIONS.CHAPTER_MANAGE)];

router.get("/", validate(listChaptersSchema), chapterController.listChapters);
router.get("/:id", validate(chapterIdParamSchema), chapterController.getChapterById);

// A6: Teachers can add chapters & topics (rename/delete remain ADMIN+)
router.post("/", ...canCreateChapter, validate(createChapterSchema), chapterController.createChapter);
router.patch("/:id", ...canManageChapter, validate(updateChapterSchema), chapterController.updateChapter);
router.delete("/:id", ...canManageChapter, validate(chapterIdParamSchema), chapterController.deleteChapter);
router.post("/:id/merge", ...canManageChapter, validate(mergeChapterSchema), chapterController.mergeChapter);

router.post(
  "/:id/topics",
  ...canCreateChapter,
  validate(addChapterTopicSchema),
  chapterController.addChapterTopic
);
router.delete(
  "/:id/topics/:topicSlug",
  ...canManageChapter,
  validate(removeChapterTopicSchema),
  chapterController.removeChapterTopic
);

export default router;
