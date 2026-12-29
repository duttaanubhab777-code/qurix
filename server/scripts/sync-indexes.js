import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { logger } from "../src/config/logger.js";
import {
  User,
  AuthSession,
  PendingAuth,
  Board,
  GradeClass,
  AcademicSession,
  CurriculumVersion,
  CurriculumSubject,
  CurriculumChapter,
  QuestionCurriculumMapping,
  QuestionExamMapping,
  Exam,
  Subject,
  Chapter,
  Passage,
  Question,
  Blueprint,
  Test,
  TestAttempt,
  Result,
  PointTransaction,
  UploadBatch,
  UploadAsset,
  AuditLog,
  Notification,
  FunArena,
} from "../src/models/index.js";
import { AppSetting } from "../src/models/app-setting.model.js";

const MODELS = [
  User,
  AuthSession,
  PendingAuth,
  Board,
  GradeClass,
  AcademicSession,
  CurriculumVersion,
  CurriculumSubject,
  CurriculumChapter,
  QuestionCurriculumMapping,
  QuestionExamMapping,
  Exam,
  Subject,
  Chapter,
  Passage,
  Question,
  Blueprint,
  Test,
  TestAttempt,
  Result,
  PointTransaction,
  UploadBatch,
  UploadAsset,
  AuditLog,
  Notification,
  AppSetting,
  FunArena,
];

const run = async () => {
  try {
    await connectDatabase();
    let synced = 0;

    for (const Model of MODELS) {
      const dropped = await Model.syncIndexes();
      synced += 1;
      logger.info(
        { model: Model.modelName, collection: Model.collection.name, dropped },
        "Synced indexes"
      );
    }

    logger.info({ totalModels: synced }, "All MongoDB indexes synced successfully");
  } catch (err) {
    logger.error({ err }, "Index sync failed");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

run();
