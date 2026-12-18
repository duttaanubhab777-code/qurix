import { pathToFileURL } from "node:url";
import { connectDatabase, disconnectDatabase } from "../../config/database.js";
import { getSuperAdminBootstrapEmails } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { Exam } from "../../models/exam.model.js";
import { Subject } from "../../models/subject.model.js";
import { Blueprint } from "../../models/blueprint.model.js";
import { User } from "../../models/user.model.js";
import { EXAM_CATEGORIES } from "../../constants/exam.constants.js";
import {
  QUESTION_DOMAINS,
  QUESTION_TYPES,
  SCORING_STRATEGIES,
  EVALUATION_MODES,
  LANGUAGES,
} from "../../constants/question.constants.js";
import {
  BLUEPRINT_STATUSES,
  FALLBACK_STRATEGIES,
} from "../../constants/pattern.constants.js";
import { ROLES } from "../../constants/roles.constants.js";

const EXAM_SEEDS = [
  {
    name: "JEE Main",
    code: "JEE_MAIN",
    category: EXAM_CATEGORIES.COMPETITIVE,
    description: "Joint Entrance Examination (Main) for NITs, IIITs, and CFTIs",
  },
  {
    name: "JEE Advanced",
    code: "JEE_ADV",
    category: EXAM_CATEGORIES.COMPETITIVE,
    description: "Joint Entrance Examination (Advanced) for IITs",
  },
  {
    name: "WBJEE",
    code: "WBJEE",
    category: EXAM_CATEGORIES.COMPETITIVE,
    description: "West Bengal Joint Entrance Examination for Engineering & Pharmacy",
  },
  {
    name: "NEET UG",
    code: "NEET_UG",
    category: EXAM_CATEGORIES.COMPETITIVE,
    description: "National Eligibility cum Entrance Test (Undergraduate)",
  },
  {
    name: "WBCHSE Class 11",
    code: "WBCHSE_11",
    category: EXAM_CATEGORIES.BOARD,
    description: "West Bengal Council of Higher Secondary Education Class 11 Semester System",
  },
  {
    name: "WBCHSE Class 12",
    code: "WBCHSE_12",
    category: EXAM_CATEGORIES.BOARD,
    description: "West Bengal Council of Higher Secondary Education Class 12 Semester System",
  },
  {
    name: "CBSE Class 12",
    code: "CBSE_12",
    category: EXAM_CATEGORIES.BOARD,
    description: "Central Board of Secondary Education Class 12 Board Examination",
  },
  {
    name: "Fun & Trivia Arena",
    code: "FUN_QUIZ",
    category: EXAM_CATEGORIES.OTHER,
    description: "Non-academic trivia, pop culture, and general knowledge quizzes",
  },
];

const DEFAULT_DIFFICULTY_MIX = { easy: 20, medium: 40, hard: 40 };

const DEFAULT_PASSAGE_RULES = {
  allowPassages: false,
  maxPassages: 0,
  atomicGroup: true,
};

const findSeedActorId = async () => {
  const adminEmails = getSuperAdminBootstrapEmails();

  if (adminEmails.length > 0) {
    const envAdmin = await User.findOne({ email: { $in: adminEmails } })
      .select("_id")
      .lean();
    if (envAdmin) return envAdmin._id;
  }

  const anyAdmin = await User.findOne({
    role: { $in: [ROLES.SUPER_ADMIN, ROLES.ADMIN] },
  })
    .select("_id")
    .lean();

  return anyAdmin?._id || null;
};

const buildBlueprintSeeds = ({ examMap, subjectMap, actorId }) => {
  const phyId = subjectMap.get("PHY")?._id;
  const chemId = subjectMap.get("CHEM")?._id;
  const mathId = subjectMap.get("MATH")?._id;
  const funId = subjectMap.get("FUN")?._id;

  const blueprints = [];

  if (examMap.has("JEE_MAIN") && phyId && chemId && mathId) {
    blueprints.push({
      domain: QUESTION_DOMAINS.ACADEMIC,
      examId: examMap.get("JEE_MAIN")._id,
      categorySlug: null,
      term: null,
      title: "JEE Main Full Mock Test (PCM - 75 Questions)",
      classLevels: [],
      code: "JEE_MAIN_FULL_75",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 180 * 60,
      totalMarks: 300,
      sections: [
        {
          key: "PHY_SEC_A",
          title: "Physics - Section A (Single Correct)",
          order: 0,
          questionCount: 20,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "PHY_SEC_B",
          title: "Physics - Section B (Numerical)",
          order: 1,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [QUESTION_TYPES.NUMERICAL, QUESTION_TYPES.INTEGER],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.NUMERICAL_TOLERANCE,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "CHEM_SEC_A",
          title: "Chemistry - Section A (Single Correct)",
          order: 2,
          questionCount: 20,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [chemId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "CHEM_SEC_B",
          title: "Chemistry - Section B (Numerical)",
          order: 3,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [chemId],
            questionTypes: [QUESTION_TYPES.NUMERICAL, QUESTION_TYPES.INTEGER],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.NUMERICAL_TOLERANCE,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "MATH_SEC_A",
          title: "Mathematics - Section A (Single Correct)",
          order: 4,
          questionCount: 20,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [mathId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "MATH_SEC_B",
          title: "Mathematics - Section B (Numerical)",
          order: 5,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [mathId],
            questionTypes: [QUESTION_TYPES.NUMERICAL, QUESTION_TYPES.INTEGER],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 4,
            negative: 1,
            partial: 0,
            strategy: SCORING_STRATEGIES.NUMERICAL_TOLERANCE,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
      ],
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 30,
        prioritizeWeakTopics: true,
        mistakeRevisionRatio: 15,
        fallbackStrategy: FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
      },
      instructions: {
        supportedLanguages: [LANGUAGES.EN, LANGUAGES.BN],
        preserveSubjectOrder: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        allowCalculator: false,
        generalNotes: [
          "All 75 questions are compulsory (+4 for correct, -1 for incorrect).",
          "Subjects appear strictly in order: Physics, Chemistry, then Mathematics.",
        ],
      },
      publishedAt: new Date(),
      createdBy: actorId,
    });
  }

  if (examMap.has("WBJEE") && mathId) {
    blueprints.push({
      domain: QUESTION_DOMAINS.ACADEMIC,
      examId: examMap.get("WBJEE")._id,
      categorySlug: null,
      term: null,
      title: "WBJEE Paper I - Mathematics (100 Marks)",
      classLevels: [],
      code: "WBJEE_PAPER1_MATH",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 120 * 60,
      totalMarks: 100,
      sections: [
        {
          key: "MATH_CAT_1",
          title: "Category I (Single Correct, +1 / -0.25)",
          order: 0,
          questionCount: 50,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [mathId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 1,
            negative: 0.25,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "MATH_CAT_2",
          title: "Category II (Single Correct, +2 / -0.5)",
          order: 1,
          questionCount: 15,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [mathId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0.5,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "MATH_CAT_3",
          title: "Category III (One or More Correct, +2 / 0 Partial)",
          order: 2,
          questionCount: 10,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [mathId],
            questionTypes: [QUESTION_TYPES.MULTIPLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.PARTIAL_PROPORTIONAL,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
      ],
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 30,
        prioritizeWeakTopics: true,
        mistakeRevisionRatio: 15,
        fallbackStrategy: FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
      },
      instructions: {
        supportedLanguages: [LANGUAGES.EN, LANGUAGES.BN],
        preserveSubjectOrder: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        allowCalculator: false,
        generalNotes: [
          "Category III allows one or more correct options with proportional partial marking and no negative marks.",
        ],
      },
      publishedAt: new Date(),
      createdBy: actorId,
    });
  }

  if (examMap.has("WBJEE") && phyId && chemId) {
    blueprints.push({
      domain: QUESTION_DOMAINS.ACADEMIC,
      examId: examMap.get("WBJEE")._id,
      categorySlug: null,
      term: null,
      title: "WBJEE Paper II - Physics & Chemistry (100 Marks)",
      classLevels: [],
      code: "WBJEE_PAPER2_PC",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 120 * 60,
      totalMarks: 100,
      sections: [
        {
          key: "PHY_CAT_1",
          title: "Physics - Category I (+1 / -0.25)",
          order: 0,
          questionCount: 30,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 1,
            negative: 0.25,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "PHY_CAT_2",
          title: "Physics - Category II (+2 / -0.5)",
          order: 1,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0.5,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "PHY_CAT_3",
          title: "Physics - Category III (+2 / 0 Partial)",
          order: 2,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [QUESTION_TYPES.MULTIPLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.PARTIAL_PROPORTIONAL,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "CHEM_CAT_1",
          title: "Chemistry - Category I (+1 / -0.25)",
          order: 3,
          questionCount: 30,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [chemId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 1,
            negative: 0.25,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "CHEM_CAT_2",
          title: "Chemistry - Category II (+2 / -0.5)",
          order: 4,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [chemId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0.5,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
        {
          key: "CHEM_CAT_3",
          title: "Chemistry - Category III (+2 / 0 Partial)",
          order: 5,
          questionCount: 5,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [chemId],
            questionTypes: [QUESTION_TYPES.MULTIPLE_CORRECT],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 2,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.PARTIAL_PROPORTIONAL,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
      ],
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 30,
        prioritizeWeakTopics: true,
        mistakeRevisionRatio: 15,
        fallbackStrategy: FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
      },
      instructions: {
        supportedLanguages: [LANGUAGES.EN, LANGUAGES.BN],
        preserveSubjectOrder: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        allowCalculator: false,
        generalNotes: [
          "Physics appears first followed by Chemistry.",
          "Category III carries proportional partial marking with zero negative marking.",
        ],
      },
      publishedAt: new Date(),
      createdBy: actorId,
    });
  }

  if (examMap.has("WBCHSE_12") && phyId) {
    blueprints.push({
      domain: QUESTION_DOMAINS.ACADEMIC,
      examId: examMap.get("WBCHSE_12")._id,
      categorySlug: null,
      term: "SEM_3",
      title: "WBCHSE Class 12 Physics - Semester III (MCQ Pattern)",
      classLevels: ["12"],
      code: "WBCHSE_12_PHY_SEM3",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 75 * 60,
      totalMarks: 35,
      sections: [
        {
          key: "PHY_SEM3_MCQ",
          title: "Semester III Objective MCQs",
          order: 0,
          questionCount: 35,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [phyId],
            questionTypes: [
              QUESTION_TYPES.SINGLE_CORRECT,
              QUESTION_TYPES.ASSERTION_REASON,
            ],
            difficultyMix: DEFAULT_DIFFICULTY_MIX,
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 1,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
      ],
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 14,
        prioritizeWeakTopics: true,
        mistakeRevisionRatio: 10,
        fallbackStrategy: FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
      },
      instructions: {
        supportedLanguages: [LANGUAGES.EN, LANGUAGES.BN],
        preserveSubjectOrder: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        allowCalculator: false,
        generalNotes: [
          "WBCHSE Semester III OMR/MCQ pattern: 35 questions, 1 mark each, no negative marking.",
        ],
      },
      publishedAt: new Date(),
      createdBy: actorId,
    });
  }

  if (examMap.has("FUN_QUIZ") && funId) {
    blueprints.push({
      domain: QUESTION_DOMAINS.NON_ACADEMIC,
      examId: examMap.get("FUN_QUIZ")._id,
      categorySlug: "pop-culture-fun",
      term: null,
      title: "Quick Fun & Trivia Blitz (10 Questions)",
      classLevels: [],
      code: "FUN_QUIZ_BLITZ_10",
      version: 1,
      status: BLUEPRINT_STATUSES.PUBLISHED,
      durationSeconds: 10 * 60,
      totalMarks: 10,
      sections: [
        {
          key: "FUN_SEC_A",
          title: "Rapid Fire Trivia",
          order: 0,
          questionCount: 10,
          attemptLimit: null,
          selectionRules: {
            subjectIds: [funId],
            questionTypes: [QUESTION_TYPES.SINGLE_CORRECT, QUESTION_TYPES.TRUE_FALSE],
            difficultyMix: { easy: 40, medium: 40, hard: 20 },
            passageRules: DEFAULT_PASSAGE_RULES,
          },
          marking: {
            positive: 1,
            negative: 0,
            partial: 0,
            strategy: SCORING_STRATEGIES.EXACT_MATCH,
          },
          evaluationMode: EVALUATION_MODES.AUTO,
        },
      ],
      intelligencePolicy: {
        avoidRecentlyAttemptedDays: 7,
        prioritizeWeakTopics: false,
        mistakeRevisionRatio: 0,
        fallbackStrategy: FALLBACK_STRATEGIES.RELAX_REPEAT,
      },
      instructions: {
        supportedLanguages: [LANGUAGES.EN, LANGUAGES.BN],
        preserveSubjectOrder: true,
        shuffleQuestions: true,
        shuffleOptions: false,
        allowCalculator: false,
        generalNotes: ["10 quick trivia questions. No negative marking!"],
      },
      publishedAt: new Date(),
      createdBy: actorId,
    });
  }

  return blueprints;
};

export const seedExamsAndBlueprints = async ({ createdBy = null } = {}) => {
  const examMap = new Map();

  for (const item of EXAM_SEEDS) {
    const exam = await Exam.findOneAndUpdate(
      { code: item.code },
      {
        $set: {
          name: item.name,
          code: item.code,
          category: item.category,
          description: item.description,
          isActive: true,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    examMap.set(exam.code, exam);
  }

  const subjects = await Subject.find({ isActive: true }).lean();
  const subjectMap = new Map(subjects.map((s) => [s.code, s]));

  const actorId = createdBy || (await findSeedActorId());
  let blueprintsSeeded = 0;

  if (!actorId) {
    logger.warn(
      "No ADMIN/SUPER_ADMIN user found in MongoDB yet. Exams were seeded, but Blueprint seeding was skipped (register an admin email from .env SUPER_ADMIN_EMAILS first, then re-run seed:blueprints)."
    );
  } else {
    const blueprintSeeds = buildBlueprintSeeds({ examMap, subjectMap, actorId });

    for (const bp of blueprintSeeds) {
      await Blueprint.findOneAndUpdate(
        { code: bp.code, version: bp.version },
        { $set: bp },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      blueprintsSeeded += 1;
    }
  }

  logger.info(
    { examsSeeded: examMap.size, blueprintsSeeded },
    "Exams and blueprints seed step completed"
  );

  return {
    examsSeeded: examMap.size,
    blueprintsSeeded,
  };
};

const isDirectRun =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  try {
    await connectDatabase();
    await seedExamsAndBlueprints();
  } catch (err) {
    logger.error({ err }, "Failed to seed exams and blueprints");
    process.exitCode = 1;
  } finally {
    await disconnectDatabase();
  }
}
