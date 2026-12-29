import { ROLES, normalizeRole } from "./roles.constants.js";

export const PERMISSIONS = Object.freeze({
  // Student core
  PRACTICE_USE: "practice.use",
  TEST_TAKE: "test.take",
  RESULT_VIEW_OWN: "result.view_own",
  LEADERBOARD_VIEW: "leaderboard.view",

  // Questions
  QUESTION_VIEW: "question.view",
  QUESTION_CREATE: "question.create",
  QUESTION_EDIT_OWN: "question.edit_own",
  QUESTION_EDIT_ANY: "question.edit_any",
  QUESTION_SUBMIT_REVIEW: "question.submit_review",
  QUESTION_APPROVE: "question.approve",
  QUESTION_PUBLISH_DIRECT: "question.publish_direct",
  QUESTION_ARCHIVE_OWN: "question.archive_own",
  QUESTION_ARCHIVE_ANY: "question.archive_any",
  QUESTION_DELETE_OWN_DRAFT: "question.delete_own_draft",
  QUESTION_DELETE_SOFT: "question.delete_soft",
  QUESTION_DELETE_HARD: "question.delete_hard",

  // Uploads / assets
  ASSET_UPLOAD: "asset.upload",
  ASSET_DELETE_OWN: "asset.delete_own",
  ASSET_DELETE_ANY: "asset.delete_any",

  // Catalogue & Multi-Board Curriculum
  SUBJECT_MANAGE: "subject.manage",
  SUBJECT_DELETE: "subject.delete",
  CHAPTER_CREATE: "chapter.create",
  CHAPTER_MANAGE: "chapter.manage",
  SYLLABUS_SYNC: "syllabus.sync",
  CURRICULUM_MANAGE: "curriculum.manage",
  CURRICULUM_PUBLISH: "curriculum.publish",
  QUESTION_MAP: "question.map",
  QUESTION_MAP_VERIFY: "question.map_verify",

  // Passages
  PASSAGE_CREATE: "passage.create",
  PASSAGE_EDIT_OWN: "passage.edit_own",
  PASSAGE_MANAGE_ANY: "passage.manage_any",

  // Exams, Blueprints, Tests
  EXAM_MANAGE: "exam.manage",
  BLUEPRINT_MANAGE: "blueprint.manage",
  TEST_CREATE_DRAFT: "test.create_draft",
  TEST_MANAGE_ANY: "test.manage_any",

  // Grading & Results
  GRADING_PERFORM: "grading.perform",
  RESULT_VIEW_OWN_TESTS: "result.view_own_tests",
  RESULT_VIEW_ALL: "result.view_all",

  // Admin & Users
  ADMIN_OVERVIEW: "admin.overview",
  USER_LIST: "user.list",
  USER_MANAGE_LOWER: "user.manage_lower",
  USER_MANAGE_ALL: "user.manage_all",
  AUDIT_VIEW_OWN: "audit.view_own",
  AUDIT_VIEW_ALL: "audit.view_all",
  AUDIT_EXPORT: "audit.export",
  SETTINGS_MANAGE: "settings.manage",
});

const STUDENT_PERMS = [
  PERMISSIONS.PRACTICE_USE,
  PERMISSIONS.TEST_TAKE,
  PERMISSIONS.RESULT_VIEW_OWN,
  PERMISSIONS.LEADERBOARD_VIEW,
];

const TEACHER_PERMS = [
  ...STUDENT_PERMS,
  PERMISSIONS.ADMIN_OVERVIEW,
  PERMISSIONS.QUESTION_VIEW,
  PERMISSIONS.QUESTION_CREATE,
  PERMISSIONS.QUESTION_EDIT_OWN,
  PERMISSIONS.QUESTION_SUBMIT_REVIEW,
  PERMISSIONS.QUESTION_ARCHIVE_OWN,
  PERMISSIONS.QUESTION_DELETE_OWN_DRAFT,
  PERMISSIONS.ASSET_UPLOAD,
  PERMISSIONS.ASSET_DELETE_OWN,
  PERMISSIONS.CHAPTER_CREATE,
  PERMISSIONS.QUESTION_MAP,
  PERMISSIONS.PASSAGE_CREATE,
  PERMISSIONS.PASSAGE_EDIT_OWN,
  PERMISSIONS.TEST_CREATE_DRAFT,
  PERMISSIONS.GRADING_PERFORM,
  PERMISSIONS.RESULT_VIEW_OWN_TESTS,
  PERMISSIONS.AUDIT_VIEW_OWN,
];

const ADMIN_PERMS = [
  ...TEACHER_PERMS,
  PERMISSIONS.QUESTION_EDIT_ANY,
  PERMISSIONS.QUESTION_APPROVE,
  PERMISSIONS.QUESTION_PUBLISH_DIRECT,
  PERMISSIONS.QUESTION_ARCHIVE_ANY,
  PERMISSIONS.QUESTION_DELETE_SOFT,
  PERMISSIONS.ASSET_DELETE_ANY,
  PERMISSIONS.SUBJECT_MANAGE,
  PERMISSIONS.CHAPTER_MANAGE,
  PERMISSIONS.SYLLABUS_SYNC,
  PERMISSIONS.CURRICULUM_MANAGE,
  PERMISSIONS.CURRICULUM_PUBLISH,
  PERMISSIONS.QUESTION_MAP_VERIFY,
  PERMISSIONS.PASSAGE_MANAGE_ANY,
  PERMISSIONS.EXAM_MANAGE,
  PERMISSIONS.BLUEPRINT_MANAGE,
  PERMISSIONS.TEST_MANAGE_ANY,
  PERMISSIONS.RESULT_VIEW_ALL,
  PERMISSIONS.USER_LIST,
  PERMISSIONS.USER_MANAGE_LOWER,
  PERMISSIONS.AUDIT_VIEW_ALL,
];

const SUPER_ADMIN_PERMS = [
  ...ADMIN_PERMS,
  PERMISSIONS.QUESTION_DELETE_HARD,
  PERMISSIONS.SUBJECT_DELETE,
  PERMISSIONS.USER_MANAGE_ALL,
  PERMISSIONS.AUDIT_EXPORT,
  PERMISSIONS.SETTINGS_MANAGE,
];

export const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.STUDENT]: Object.freeze([...new Set(STUDENT_PERMS)]),
  [ROLES.TEACHER]: Object.freeze([...new Set(TEACHER_PERMS)]),
  [ROLES.ADMIN]: Object.freeze([...new Set(ADMIN_PERMS)]),
  [ROLES.SUPER_ADMIN]: Object.freeze([...new Set(SUPER_ADMIN_PERMS)]),
});

export const getPermissionsForRole = (role) => {
  const canonical = normalizeRole(role);
  return ROLE_PERMISSIONS[canonical] || ROLE_PERMISSIONS[ROLES.STUDENT];
};

export const hasPermission = (role, permission) => {
  const perms = getPermissionsForRole(role);
  return perms.includes(permission);
};
