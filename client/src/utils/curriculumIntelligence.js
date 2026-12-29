/**
 * Smart, board- & class-aware curriculum and exam filtering engine.
 * Keeps Class -> Board -> Curriculum Version -> Target Exam completely consistent
 * across PreferenceBar, Onboarding, Profile, and Practice without hardcoding
 * away custom admin-created boards or exams.
 */

export const extractId = (val) =>
  val && typeof val === "object" ? String(val._id || val.id || "") : String(val || "");

const BOARD_GRADE_RANGES = {
  WBBSE: { min: 6, max: 10, upgradeTo: "WBCHSE" },
  WBCHSE: { min: 11, max: 12, downgradeTo: "WBBSE" },
  CBSE: { min: 6, max: 12 },
  CISCE: { min: 6, max: 12 },
  ICSE: { min: 6, max: 10, upgradeTo: "ISC" },
  ISC: { min: 11, max: 12, downgradeTo: "ICSE" },
};

const SENIOR_COMPETITIVE_CODES = new Set([
  "JEE_MAIN",
  "JEE_ADV",
  "WBJEE",
  "NEET_UG",
  "CUET",
  "BITSAT",
]);

export const isDropperSelection = (classLevels = []) =>
  Array.isArray(classLevels) && classLevels.includes("11") && classLevels.includes("12");

export const getNumericClasses = (classLevels = []) =>
  (Array.isArray(classLevels) ? classLevels : [])
    .map((c) => Number(c))
    .filter((n) => Number.isFinite(n));

export const isJuniorClassSelection = (classLevels = []) => {
  const nums = getNumericClasses(classLevels);
  return nums.length > 0 && nums.every((n) => n <= 10);
};

export const extractExamClassCode = (exam) => {
  const code = String(exam?.code || "").toUpperCase();
  const match = code.match(/(?:_|-)(\d{1,2})$/);
  if (match) return match[1];
  const nameMatch = String(exam?.name || "").match(/\bClass\s*(\d{1,2})\b/i);
  if (nameMatch) return nameMatch[1];
  return null;
};

export const extractExamBoardCode = (exam, boards = []) => {
  if (exam?.boardId) {
    const bId = extractId(exam.boardId);
    const found = boards.find((b) => extractId(b) === bId);
    if (found?.code) return String(found.code).toUpperCase();
  }
  const code = String(exam?.code || "").toUpperCase();
  for (const b of boards) {
    const bCode = String(b?.code || "").toUpperCase();
    if (bCode && (code === bCode || code.startsWith(`${bCode}_`) || code.startsWith(`${bCode}-`))) {
      return bCode;
    }
  }
  if (code.startsWith("WBCHSE")) return "WBCHSE";
  if (code.startsWith("WBBSE")) return "WBBSE";
  if (code.startsWith("CBSE")) return "CBSE";
  if (code.startsWith("ICSE") || code.startsWith("ISC") || code.startsWith("CISCE")) return "CISCE";
  return null;
};

export const isBoardExam = (exam) => {
  const cat = String(exam?.category || "").toUpperCase();
  const type = String(exam?.examType || "").toUpperCase();
  return cat === "BOARD" || type === "BOARD" || type === "SCHOOL" || Boolean(exam?.isCurriculumBound);
};

/**
 * Filter boards that actually offer the selected class(es).
 * E.g. Class 6-10 hides WBCHSE (11-12 only); Class 11-12 hides WBBSE (6-10 only).
 * Any custom board with published versions for that class or unknown code stays visible.
 */
export const getEligibleBoardsForClasses = (
  boards = [],
  classLevels = [],
  publishedVersions = []
) => {
  const nums = getNumericClasses(classLevels);
  if (nums.length === 0) return boards;

  return boards.filter((board) => {
    const bId = extractId(board);
    const code = String(board?.code || "").toUpperCase();

    // If a published curriculum version explicitly exists for this board + class, always allow it
    const hasPublishedForClass = publishedVersions.some((v) => {
      const vBoardId = extractId(v.boardId);
      const vClassCode = String(v.classId?.code || "");
      return vBoardId === bId && classLevels.includes(vClassCode);
    });
    if (hasPublishedForClass) return true;

    const range = BOARD_GRADE_RANGES[code];
    if (!range) return true; // Custom admin-created boards remain visible
    return nums.some((n) => n >= range.min && n <= range.max);
  });
};

/**
 * When Class changes, automatically transition incompatible boards
 * (e.g. WBCHSE <-> WBBSE in West Bengal) instead of leaving an invalid pair.
 */
export const resolveSmartBoardOnClassChange = (
  currentBoardId,
  nextClassLevels = [],
  boards = [],
  publishedVersions = []
) => {
  if (!currentBoardId) return "";
  const eligible = getEligibleBoardsForClasses(boards, nextClassLevels, publishedVersions);
  if (eligible.some((b) => extractId(b) === String(currentBoardId))) {
    return String(currentBoardId);
  }

  const currentBoard = boards.find((b) => extractId(b) === String(currentBoardId));
  const code = String(currentBoard?.code || "").toUpperCase();
  const range = BOARD_GRADE_RANGES[code];
  const nums = getNumericClasses(nextClassLevels);

  if (range && nums.length > 0) {
    const targetCode =
      nums.every((n) => n > range.max) && range.upgradeTo
        ? range.upgradeTo
        : nums.every((n) => n < range.min) && range.downgradeTo
          ? range.downgradeTo
          : null;
    if (targetCode) {
      const replacement = eligible.find(
        (b) => String(b.code || "").toUpperCase() === targetCode
      );
      if (replacement) return extractId(replacement);
    }
  }

  return "";
};

/**
 * Filter published curriculum versions matching the selected Board + Class.
 */
export const getMatchingCurriculumVersions = (
  publishedVersions = [],
  { boardId = "", classLevels = [] } = {}
) => {
  if (!boardId) return [];
  return publishedVersions.filter((v) => {
    const vBoardId = extractId(v.boardId);
    if (vBoardId !== String(boardId)) return false;
    const vClassCode = String(v.classId?.code || "");
    if (classLevels.length > 0 && vClassCode && !classLevels.includes(vClassCode)) {
      return false;
    }
    return true;
  });
};

/**
 * Intelligently filter target exams based on selected Class and Board:
 * - Board exams only appear if they match BOTH the selected Board (when chosen) and Class.
 * - Dropper mode prioritizes Competitive exams and hides Class 11/12 school board exams.
 * - Class 6-10 hides senior 11-12 entrance exams (JEE/NEET/WBJEE) unless showAllExams is true.
 */
export const getEligibleExamsForContext = (
  exams = [],
  { classLevels = [], boardId = "", boards = [], showAllExams = false } = {}
) => {
  if (showAllExams) {
    return { eligibleExams: exams, hiddenCount: 0, modeHint: "Showing all available exams" };
  }

  const selectedBoard = boards.find((b) => extractId(b) === String(boardId));
  const selectedBoardCode = String(selectedBoard?.code || "").toUpperCase();
  const dropper = isDropperSelection(classLevels);
  const junior = isJuniorClassSelection(classLevels);

  const eligibleExams = exams.filter((exam) => {
    const code = String(exam?.code || "").toUpperCase();
    const boardExam = isBoardExam(exam);

    if (boardExam) {
      // Dropper / Passed 12 does not take Class 11/12 school board exams
      if (dropper) return false;

      // Board lock: if a board is selected, hide other boards' exams
      const examBoardCode = extractExamBoardCode(exam, boards);
      if (selectedBoardCode && examBoardCode && examBoardCode !== selectedBoardCode) {
        return false;
      }

      // Class lock: if class(es) selected, hide board exams for other classes
      const examClass = extractExamClassCode(exam);
      if (classLevels.length > 0 && examClass && !classLevels.includes(examClass)) {
        return false;
      }

      return true;
    }

    // Competitive entrance exams (JEE / NEET / WBJEE etc.)
    if (SENIOR_COMPETITIVE_CODES.has(code) || String(exam?.category || "").toUpperCase() === "COMPETITIVE") {
      if (junior && SENIOR_COMPETITIVE_CODES.has(code)) {
        return false;
      }
      return true;
    }

    return true;
  });

  // Sort: if a board is selected, put matching board exam first, then competitive exams
  const sorted = [...eligibleExams].sort((a, b) => {
    const aBoard = isBoardExam(a) ? 0 : 1;
    const bBoard = isBoardExam(b) ? 0 : 1;
    if (selectedBoardCode && aBoard !== bBoard) return aBoard - bBoard;
    return String(a.name || "").localeCompare(String(b.name || ""));
  });

  const hiddenCount = Math.max(0, exams.length - sorted.length);
  let modeHint = "";
  if (dropper) {
    modeHint = "Competitive entrance mode (Dropper / Passed 12)";
  } else if (junior) {
    modeHint = selectedBoardCode
      ? `School & Board mode (${selectedBoardCode} · Class ${classLevels.join(", ")})`
      : `School & Foundation mode (Class ${classLevels.join(", ")})`;
  } else if (selectedBoardCode) {
    modeHint = `Filtered for ${selectedBoardCode} · Class ${classLevels.join(", ")} + Competitive`;
  }

  return { eligibleExams: sorted, hiddenCount, modeHint };
};

/**
 * When Class or Board changes, keep currentExamId if still eligible;
 * otherwise auto-pick the matching board exam (if switching WBCHSE -> CBSE) or clear cleanly.
 */
export const resolveSmartExamOnContextChange = (
  currentExamId,
  eligibleExams = [],
  { boardId = "", boards = [] } = {}
) => {
  if (currentExamId && eligibleExams.some((e) => extractId(e) === String(currentExamId))) {
    return String(currentExamId);
  }
  if (boardId) {
    const selectedBoard = boards.find((b) => extractId(b) === String(boardId));
    const selectedBoardCode = String(selectedBoard?.code || "").toUpperCase();
    const matchingBoardExam = eligibleExams.find(
      (e) => isBoardExam(e) && extractExamBoardCode(e, boards) === selectedBoardCode
    );
    if (matchingBoardExam) return extractId(matchingBoardExam);
  }
  return "";
};

/**
 * Reverse intelligence: when a student picks a board exam (e.g. WBCHSE_12 or CBSE_12),
 * infer its Board ID and Class Levels automatically.
 */
export const inferBoardAndClassFromExam = (exam, boards = []) => {
  if (!exam || !isBoardExam(exam)) return null;
  const boardCode = extractExamBoardCode(exam, boards);
  const classCode = extractExamClassCode(exam);
  const matchedBoard = boardCode
    ? boards.find((b) => String(b.code || "").toUpperCase() === boardCode)
    : null;
  return {
    boardId: matchedBoard ? extractId(matchedBoard) : "",
    classLevels: classCode ? [classCode] : null,
  };
};
