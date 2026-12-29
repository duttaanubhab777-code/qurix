import { ApiResponse } from "../utils/ApiResponse.js";
import { extractAuditContext } from "../utils/audit.js";
import * as curriculumService from "../services/curriculum.service.js";
import * as mappingService from "../services/question-mapping.service.js";

// --- Student Catalog ---
export const getStudentCatalog = async (_req, res) => {
  const catalog = await curriculumService.getStudentCurriculumCatalog();
  return ApiResponse.send(res, 200, "Curriculum catalog fetched", catalog);
};

// --- Boards ---
export const listBoards = async (req, res) => {
  const result = await curriculumService.listBoards(req.validated?.query || req.query);
  return ApiResponse.send(res, 200, "Boards fetched", { boards: result.boards }, result.meta);
};

export const createBoard = async (req, res) => {
  const board = await curriculumService.createBoard(
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Board created", { board });
};

export const updateBoard = async (req, res) => {
  const board = await curriculumService.updateBoard(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Board updated", { board });
};

// --- Classes ---
export const listClasses = async (req, res) => {
  const result = await curriculumService.listGradeClasses(req.query);
  return ApiResponse.send(res, 200, "Classes fetched", result);
};

export const createClass = async (req, res) => {
  const gradeClass = await curriculumService.createGradeClass(
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Class created", { gradeClass });
};

export const updateClass = async (req, res) => {
  const gradeClass = await curriculumService.updateGradeClass(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Class updated", { gradeClass });
};

// --- Academic Sessions ---
export const listSessions = async (req, res) => {
  const result = await curriculumService.listAcademicSessions(req.query);
  return ApiResponse.send(res, 200, "Academic sessions fetched", result);
};

export const createSession = async (req, res) => {
  const session = await curriculumService.createAcademicSession(
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Academic session created", { session });
};

export const updateSession = async (req, res) => {
  const session = await curriculumService.updateAcademicSession(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Academic session updated", { session });
};

// --- Curriculum Versions ---
export const listVersions = async (req, res) => {
  const result = await curriculumService.listCurriculumVersions(
    req.validated?.query || req.query,
    req.user || null
  );
  return ApiResponse.send(res, 200, "Curriculum versions fetched", { versions: result.versions }, result.meta);
};

export const getVersionDetail = async (req, res) => {
  const detail = await curriculumService.getCurriculumVersionDetail(
    req.validated.params.id,
    req.user || null
  );
  return ApiResponse.send(res, 200, "Curriculum version fetched", detail);
};

export const createVersion = async (req, res) => {
  const result = await curriculumService.createCurriculumVersion(
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Curriculum draft version created", result);
};

export const updateVersion = async (req, res) => {
  const version = await curriculumService.updateCurriculumVersion(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Curriculum version updated", { version });
};

export const transitionVersionStatus = async (req, res) => {
  const version = await curriculumService.transitionCurriculumVersionStatus(
    req.validated.params.id,
    req.validated.body.status,
    { reviewNotes: req.validated.body.reviewNotes },
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, `Curriculum version marked ${version.status}`, { version });
};

export const compareVersions = async (req, res) => {
  const diff = await curriculumService.compareCurriculumVersions(
    req.validated.query.baseVersionId,
    req.validated.query.targetVersionId
  );
  return ApiResponse.send(res, 200, "Curriculum versions compared", { diff });
};

// --- Curriculum Subjects & Chapters ---
export const listVersionSubjects = async (req, res) => {
  const result = await curriculumService.listCurriculumSubjects(
    req.validated.params.id,
    req.user || null
  );
  return ApiResponse.send(res, 200, "Curriculum subjects fetched", result);
};

export const createVersionSubject = async (req, res) => {
  const subject = await curriculumService.createCurriculumSubject(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Curriculum subject created", { subject });
};

export const listVersionChapters = async (req, res) => {
  const result = await curriculumService.listCurriculumChapters(
    req.validated.params.id,
    req.validated.query,
    req.user || null
  );
  return ApiResponse.send(res, 200, "Curriculum chapters fetched", result);
};

export const createVersionChapter = async (req, res) => {
  const chapter = await curriculumService.createCurriculumChapter(
    req.validated.params.id,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Curriculum chapter created", { chapter });
};

export const updateVersionChapter = async (req, res) => {
  const chapter = await curriculumService.updateCurriculumChapter(
    req.validated.params.chapterId,
    req.validated.body,
    req.user.id,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Curriculum chapter updated", { chapter });
};

// --- Question-Curriculum Mappings ---
export const listQuestionCurriculumMappings = async (req, res) => {
  const result = await mappingService.listQuestionCurriculumMappings(
    req.validated?.query || req.query
  );
  return ApiResponse.send(res, 200, "Question curriculum mappings fetched", { mappings: result.mappings }, result.meta);
};

export const mapQuestionToCurriculum = async (req, res) => {
  const mapping = await mappingService.mapQuestionToCurriculum(
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Question mapped to curriculum", { mapping });
};

export const bulkMapQuestionsToCurriculum = async (req, res) => {
  const result = await mappingService.bulkMapQuestionsToCurriculum(
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Bulk curriculum mapping completed", result);
};

export const updateQuestionCurriculumMapping = async (req, res) => {
  const mapping = await mappingService.updateQuestionCurriculumMapping(
    req.validated.params.mappingId,
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Question curriculum mapping updated", { mapping });
};

export const unmapQuestionFromCurriculum = async (req, res) => {
  const result = await mappingService.unmapQuestionFromCurriculum(
    req.validated.params.mappingId,
    req.user,
    extractAuditContext(req),
    { reason: req.body?.reason || req.query?.reason || "" }
  );
  return ApiResponse.send(
    res,
    200,
    "Question mapping archived (canonical question and mapping history preserved)",
    result
  );
};

export const restoreQuestionCurriculumMapping = async (req, res) => {
  const mapping = await mappingService.restoreQuestionCurriculumMapping(
    req.validated.params.mappingId,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Question curriculum mapping restored", { mapping });
};

// --- Question-Exam Mappings ---
export const listQuestionExamMappings = async (req, res) => {
  const result = await mappingService.listQuestionExamMappings(
    req.validated?.query || req.query
  );
  return ApiResponse.send(res, 200, "Question exam mappings fetched", { mappings: result.mappings }, result.meta);
};

export const mapQuestionToExam = async (req, res) => {
  const mapping = await mappingService.mapQuestionToExam(
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 201, "Question mapped to exam", { mapping });
};

export const updateQuestionExamMapping = async (req, res) => {
  const mapping = await mappingService.updateQuestionExamMapping(
    req.validated.params.mappingId,
    req.validated.body,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Question exam mapping updated", { mapping });
};

export const unmapQuestionFromExam = async (req, res) => {
  const result = await mappingService.unmapQuestionFromExam(
    req.validated.params.mappingId,
    req.user,
    extractAuditContext(req),
    { reason: req.body?.reason || req.query?.reason || "" }
  );
  return ApiResponse.send(
    res,
    200,
    "Question exam mapping archived (canonical question and mapping history preserved)",
    result
  );
};

export const restoreQuestionExamMapping = async (req, res) => {
  const mapping = await mappingService.restoreQuestionExamMapping(
    req.validated.params.mappingId,
    req.user,
    extractAuditContext(req)
  );
  return ApiResponse.send(res, 200, "Question exam mapping restored", { mapping });
};
