import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { logger } from "../../config/logger.js";
import { seedSubjectsAndChapters } from "./subjects.seed.js";
import { seedExamsAndBlueprints } from "./exam-blueprints.seed.js";

const runAllSeeds = async () => {
  logger.info("Starting Qurix database seed runner...");

  try {
    await connectDatabase();

    const subjectResult = await seedSubjectsAndChapters();
    const examResult = await seedExamsAndBlueprints();

    logger.info(
      {
        subjects: subjectResult.subjectsSeeded,
        chapters: subjectResult.chaptersSeeded,
        exams: examResult.examsSeeded,
        blueprints: examResult.blueprintsSeeded,
      },
      "Qurix database seeding finished successfully"
    );
  } catch (err) {
    logger.error({ err }, "Qurix database seeding failed");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
};

runAllSeeds();
