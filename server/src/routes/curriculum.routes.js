import { Router } from "express";
import * as curriculumController from "../controllers/curriculum.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { requireAuth, optionalAuth } from "../middleware/auth.middleware.js";
import { requirePermission } from "../middleware/role.middleware.js";
import { PERMISSIONS } from "../constants/permissions.constants.js";
import {
  listBoardsSchema,
  createBoardSchema,
  updateBoardSchema,
  createClassSchema,
  updateClassSchema,
  createSessionSchema,
  updateSessionSchema,
  listCurriculumVersionsSchema,
  curriculumVersionIdParamSchema,
  createCurriculumVersionSchema,
  updateCurriculumVersionSchema,
  transitionVersionStatusSchema,
  compareVersionsSchema,
  createCurriculumSubjectSchema,
  listCurriculumChaptersSchema,
  createCurriculumChapterSchema,
  updateCurriculumChapterSchema,
  mapQuestionCurriculumSchema,
  bulkMapQuestionCurriculumSchema,
  listQuestionCurriculumMappingsSchema,
  updateQuestionCurriculumMappingSchema,
  mappingIdParamSchema,
  mapQuestionExamSchema,
  listQuestionExamMappingsSchema,
  updateQuestionExamMappingSchema,
} from "../validators/curriculum.validator.js";

const router = Router();

const manageCurriculum = [requireAuth, requirePermission(PERMISSIONS.CURRICULUM_MANAGE)];
const publishCurriculum = [requireAuth, requirePermission(PERMISSIONS.CURRICULUM_PUBLISH)];
const mapQuestions = [requireAuth, requirePermission(PERMISSIONS.QUESTION_MAP)];
const verifyMappings = [requireAuth, requirePermission(PERMISSIONS.QUESTION_MAP_VERIFY)];

// Student-safe published curriculum catalog
router.get("/catalog", curriculumController.getStudentCatalog);

// Boards
router.get("/boards", validate(listBoardsSchema), curriculumController.listBoards);
router.post("/boards", ...manageCurriculum, validate(createBoardSchema), curriculumController.createBoard);
router.patch("/boards/:id", ...manageCurriculum, validate(updateBoardSchema), curriculumController.updateBoard);

// Classes (Grade 6-12+)
router.get("/classes", curriculumController.listClasses);
router.post("/classes", ...manageCurriculum, validate(createClassSchema), curriculumController.createClass);
router.patch("/classes/:id", ...manageCurriculum, validate(updateClassSchema), curriculumController.updateClass);

// Academic Sessions
router.get("/sessions", curriculumController.listSessions);
router.post("/sessions", ...manageCurriculum, validate(createSessionSchema), curriculumController.createSession);
router.patch("/sessions/:id", ...manageCurriculum, validate(updateSessionSchema), curriculumController.updateSession);

// Curriculum Versions & Diffing
router.get(
  "/versions",
  optionalAuth,
  validate(listCurriculumVersionsSchema),
  curriculumController.listVersions
);
router.get(
  "/versions/compare",
  ...manageCurriculum,
  validate(compareVersionsSchema),
  curriculumController.compareVersions
);
router.get(
  "/versions/:id",
  optionalAuth,
  validate(curriculumVersionIdParamSchema),
  curriculumController.getVersionDetail
);
router.post(
  "/versions",
  ...manageCurriculum,
  validate(createCurriculumVersionSchema),
  curriculumController.createVersion
);
router.patch(
  "/versions/:id",
  ...manageCurriculum,
  validate(updateCurriculumVersionSchema),
  curriculumController.updateVersion
);
router.post(
  "/versions/:id/status",
  ...publishCurriculum,
  validate(transitionVersionStatusSchema),
  curriculumController.transitionVersionStatus
);

// Curriculum Subjects & Chapters
router.get(
  "/versions/:id/subjects",
  optionalAuth,
  validate(curriculumVersionIdParamSchema),
  curriculumController.listVersionSubjects
);
router.post(
  "/versions/:id/subjects",
  ...manageCurriculum,
  validate(createCurriculumSubjectSchema),
  curriculumController.createVersionSubject
);
router.get(
  "/versions/:id/chapters",
  optionalAuth,
  validate(listCurriculumChaptersSchema),
  curriculumController.listVersionChapters
);
router.post(
  "/versions/:id/chapters",
  ...manageCurriculum,
  validate(createCurriculumChapterSchema),
  curriculumController.createVersionChapter
);
router.patch(
  "/chapters/:chapterId",
  ...manageCurriculum,
  validate(updateCurriculumChapterSchema),
  curriculumController.updateVersionChapter
);

// Question <-> Curriculum Mappings
router.get(
  "/mappings/questions",
  ...mapQuestions,
  validate(listQuestionCurriculumMappingsSchema),
  curriculumController.listQuestionCurriculumMappings
);
router.post(
  "/mappings/questions",
  ...mapQuestions,
  validate(mapQuestionCurriculumSchema),
  curriculumController.mapQuestionToCurriculum
);
router.post(
  "/mappings/questions/bulk",
  ...mapQuestions,
  validate(bulkMapQuestionCurriculumSchema),
  curriculumController.bulkMapQuestionsToCurriculum
);
router.patch(
  "/mappings/questions/:mappingId",
  ...verifyMappings,
  validate(updateQuestionCurriculumMappingSchema),
  curriculumController.updateQuestionCurriculumMapping
);
router.delete(
  "/mappings/questions/:mappingId",
  ...mapQuestions,
  validate(mappingIdParamSchema),
  curriculumController.unmapQuestionFromCurriculum
);
router.post(
  "/mappings/questions/:mappingId/restore",
  ...mapQuestions,
  validate(mappingIdParamSchema),
  curriculumController.restoreQuestionCurriculumMapping
);

// Question <-> Exam Mappings
router.get(
  "/mappings/exams",
  ...mapQuestions,
  validate(listQuestionExamMappingsSchema),
  curriculumController.listQuestionExamMappings
);
router.post(
  "/mappings/exams",
  ...mapQuestions,
  validate(mapQuestionExamSchema),
  curriculumController.mapQuestionToExam
);
router.patch(
  "/mappings/exams/:mappingId",
  ...verifyMappings,
  validate(updateQuestionExamMappingSchema),
  curriculumController.updateQuestionExamMapping
);
router.delete(
  "/mappings/exams/:mappingId",
  ...mapQuestions,
  validate(mappingIdParamSchema),
  curriculumController.unmapQuestionFromExam
);
router.post(
  "/mappings/exams/:mappingId/restore",
  ...mapQuestions,
  validate(mappingIdParamSchema),
  curriculumController.restoreQuestionExamMapping
);

export default router;
