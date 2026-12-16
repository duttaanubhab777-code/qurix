import { DIFFICULTY_LEVELS } from "../constants/question.constants.js";
import { FALLBACK_STRATEGIES } from "../constants/pattern.constants.js";
import { ApiError } from "./ApiError.js";

const DIFFICULTY_PRIORITY = [
  DIFFICULTY_LEVELS.HARD,
  DIFFICULTY_LEVELS.MEDIUM,
  DIFFICULTY_LEVELS.EASY,
];

const CASCADE_ORDER = {
  [DIFFICULTY_LEVELS.HARD]: [DIFFICULTY_LEVELS.MEDIUM, DIFFICULTY_LEVELS.EASY],
  [DIFFICULTY_LEVELS.MEDIUM]: [DIFFICULTY_LEVELS.HARD, DIFFICULTY_LEVELS.EASY],
  [DIFFICULTY_LEVELS.EASY]: [DIFFICULTY_LEVELS.MEDIUM, DIFFICULTY_LEVELS.HARD],
};

/**
 * Unbiased Fisher-Yates shuffle (মূল অ্যারে মিউটেট করে না)।
 */
export const shuffleArray = (items = []) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

/**
 * Largest Remainder Method (Hamilton Method) দিয়ে 40/40/20 (বা কাস্টম) অনুপাতকে পূর্ণসংখ্যায় ভাগ করে।
 * টাই-ব্রেকার অর্ডার: HARD > MEDIUM > EASY।
 */
export const allocateDifficultyCounts = (
  totalCount,
  difficultyMix = { easy: 20, medium: 40, hard: 40 }
) => {
  if (!Number.isInteger(totalCount) || totalCount <= 0) {
    return { EASY: 0, MEDIUM: 0, HARD: 0 };
  }

  const weights = {
    [DIFFICULTY_LEVELS.HARD]: Number(difficultyMix?.hard ?? 40),
    [DIFFICULTY_LEVELS.MEDIUM]: Number(difficultyMix?.medium ?? 40),
    [DIFFICULTY_LEVELS.EASY]: Number(difficultyMix?.easy ?? 20),
  };

  const sumWeights = weights.HARD + weights.MEDIUM + weights.EASY;
  const safeSum = sumWeights > 0 ? sumWeights : 100;

  const quotas = DIFFICULTY_PRIORITY.map((level, priorityIndex) => {
    const exact = (totalCount * weights[level]) / safeSum;
    const base = Math.floor(exact);
    return {
      level,
      base,
      remainder: exact - base,
      priorityIndex, // 0 = HARD, 1 = MEDIUM, 2 = EASY
    };
  });

  const allocated = { EASY: 0, MEDIUM: 0, HARD: 0 };
  let assigned = 0;

  for (const q of quotas) {
    allocated[q.level] = q.base;
    assigned += q.base;
  }

  let leftover = totalCount - assigned;
  const sortedByRemainder = [...quotas].sort((a, b) => {
    if (Math.abs(b.remainder - a.remainder) > 1e-9) {
      return b.remainder - a.remainder;
    }
    return a.priorityIndex - b.priorityIndex;
  });

  for (let i = 0; i < leftover; i += 1) {
    allocated[sortedByRemainder[i % sortedByRemainder.length].level] += 1;
  }

  return allocated;
};

const getChapterIdStr = (q) => (q.chapterId ? q.chapterId.toString() : null);

const prioritizeCandidates = (
  list,
  { recentlyAttemptedSet, weakTopicSet, prioritizeWeakTopics = true }
) => {
  const unseenWeak = [];
  const unseenRegular = [];
  const recentPool = [];

  for (const q of list) {
    const idStr = q._id.toString();
    const isRecent = recentlyAttemptedSet.has(idStr);
    const isWeak =
      prioritizeWeakTopics && q.topicSlug && weakTopicSet.has(q.topicSlug);

    if (isRecent) {
      recentPool.push(q);
    } else if (isWeak) {
      unseenWeak.push(q);
    } else {
      unseenRegular.push(q);
    }
  }

  return {
    unseen: [...shuffleArray(unseenWeak), ...shuffleArray(unseenRegular)],
    recent: shuffleArray(recentPool),
  };
};

/**
 * একটি সেকশনের জন্য ইন্টেলিজেন্ট প্রশ্ন নির্বাচন:
 * - Atomic Passage Grouping (প্যাসেজ কখনো ভাঙবে না, খালি প্যাসেজ উঠবে না)
 * - 40% Hard / 40% Medium / 20% Easy (Largest Remainder)
 * - Smart Cascade (Hard কম → Medium → Easy)
 * - Chapter Weightage & maxPerChapter
 * - Weak Topic prioritization + Recently Attempted avoidance
 */
/**
 * Deduplicates candidates sharing the same non-empty translationGroupId
 * (used when language === "ALL" so EN & BN copies of one question never appear together).
 */
export const deduplicateByTranslationGroup = (candidates = [], preferredLanguage = "EN") => {
  const byGroup = new Map();
  const result = [];
  for (const q of candidates) {
    const gid = q.translationGroupId ? String(q.translationGroupId).trim() : "";
    if (!gid) {
      result.push(q);
      continue;
    }
    const existing = byGroup.get(gid);
    if (!existing) {
      byGroup.set(gid, q);
    } else if (q.language === preferredLanguage && existing.language !== preferredLanguage) {
      byGroup.set(gid, q);
    }
  }
  return [...result, ...byGroup.values()];
};

export const selectQuestionsForSection = ({
  sectionKey = "SECTION",
  candidates = [],
  questionCount,
  difficultyMix = { easy: 20, medium: 40, hard: 40 },
  chapterRules = {},
  passageRules = { allowPassages: false, maxPassages: 0, atomicGroup: true },
  pyqMix = null,
  recentlyAttemptedIds = [],
  mistakeQuestionIds = [],
  mistakeRevisionRatio = 0,
  weakTopicSlugs = [],
  prioritizeWeakTopics = true,
  shuffleQuestions = true,
  fallbackStrategy = FALLBACK_STRATEGIES.RELAX_DIFFICULTY,
}) => {
  if (!Number.isInteger(questionCount) || questionCount < 1) {
    throw ApiError.badRequest(`Section ${sectionKey} requires at least 1 question`);
  }

  const recentlyAttemptedSet = new Set(recentlyAttemptedIds.map(String));
  const weakTopicSet = new Set(weakTopicSlugs.map((s) => String(s).toLowerCase()));

  const allowPassages = Boolean(passageRules?.allowPassages);
  const maxPassages = Number(passageRules?.maxPassages ?? 0);
  const maxPerChapter = chapterRules?.maxPerChapter
    ? Number(chapterRules.maxPerChapter)
    : null;

  const chapterMaxMap = new Map();
  const chapterMinList = [];
  for (const w of chapterRules?.weightages || []) {
    const cid = w.chapterId?.toString();
    if (!cid) continue;
    if (w.maxCount) chapterMaxMap.set(cid, Number(w.maxCount));
    if (w.minCount && Number(w.minCount) > 0) {
      chapterMinList.push({ chapterId: cid, minCount: Number(w.minCount) });
    }
  }

  const selectedIds = new Set();
  const chapterCounts = new Map();
  const selectedBlocks = []; // প্রতিটি ব্লক = [singleQuestion] অথবা [passageQ1, passageQ2, ...]
  let selectedTotal = 0;

  const canPickChapter = (q, enforceCap = true) => {
    if (!enforceCap) return true;
    const cid = getChapterIdStr(q);
    if (!cid) return true;
    const current = chapterCounts.get(cid) || 0;
    const specificMax = chapterMaxMap.get(cid);
    const limit = specificMax ?? maxPerChapter;
    return limit ? current < limit : true;
  };

  const markPicked = (q) => {
    selectedIds.add(q._id.toString());
    const cid = getChapterIdStr(q);
    if (cid) {
      chapterCounts.set(cid, (chapterCounts.get(cid) || 0) + 1);
    }
    selectedTotal += 1;
  };

  // ১. প্যাসেজ প্রশ্ন আলাদা করা (atomicGroup: true — পুরো প্যাসেজ একসাথে আসবে)
  const standaloneCandidates = [];
  const passageGroupsMap = new Map();

  for (const q of candidates) {
    if (q.passageId) {
      if (!allowPassages) continue;
      const pid = q.passageId.toString();
      if (!passageGroupsMap.has(pid)) passageGroupsMap.set(pid, []);
      passageGroupsMap.get(pid).push(q);
    } else {
      standaloneCandidates.push(q);
    }
  }

  if (allowPassages && maxPassages > 0 && passageGroupsMap.size > 0) {
    const passageGroups = shuffleArray([...passageGroupsMap.values()])
      .map((group) =>
        [...group].sort((a, b) => (a.passageOrder ?? 999) - (b.passageOrder ?? 999))
      )
      .filter((group) => group.length > 0 && group.length <= questionCount);

    let passagesPicked = 0;
    for (const group of passageGroups) {
      if (passagesPicked >= maxPassages) break;
      if (selectedTotal + group.length > questionCount) continue;

      const anyRecent = group.some((q) => recentlyAttemptedSet.has(q._id.toString()));
      if (anyRecent && fallbackStrategy !== FALLBACK_STRATEGIES.RELAX_REPEAT) {
        continue;
      }

      for (const q of group) markPicked(q);
      selectedBlocks.push(group);
      passagesPicked += 1;
    }
  }

  // ২. চ্যাপ্টার minCount ওয়েটেজ আগে পূরণ করা
  const remainingStandalone = () =>
    standaloneCandidates.filter((q) => !selectedIds.has(q._id.toString()));

  if (chapterMinList.length > 0 && selectedTotal < questionCount) {
    for (const { chapterId, minCount } of chapterMinList) {
      const current = chapterCounts.get(chapterId) || 0;
      let needed = Math.min(minCount - current, questionCount - selectedTotal);
      if (needed <= 0) continue;

      const chapterPool = remainingStandalone().filter(
        (q) => getChapterIdStr(q) === chapterId
      );
      const { unseen, recent } = prioritizeCandidates(chapterPool, {
        recentlyAttemptedSet,
        weakTopicSet,
        prioritizeWeakTopics,
      });

      const ordered =
        fallbackStrategy === FALLBACK_STRATEGIES.RELAX_REPEAT
          ? [...unseen, ...recent]
          : unseen;

      for (const q of ordered) {
        if (needed <= 0 || selectedTotal >= questionCount) break;
        if (!canPickChapter(q, true)) continue;
        markPicked(q);
        selectedBlocks.push([q]);
        needed -= 1;
      }
    }
  }

  // ২.৫ Mistake Revision Ratio: prioritize previously wrong questions up to configured %
  const mistakeSet = new Set((mistakeQuestionIds || []).map((id) => id.toString()));
  const safeMistakeRatio = Math.max(0, Math.min(50, Number(mistakeRevisionRatio || 0)));
  if (safeMistakeRatio > 0 && mistakeSet.size > 0 && selectedTotal < questionCount) {
    const targetMistakes = Math.min(
      questionCount - selectedTotal,
      Math.max(1, Math.round((safeMistakeRatio / 100) * questionCount))
    );
    const mistakePool = shuffleArray(
      remainingStandalone().filter((q) => mistakeSet.has(q._id.toString()))
    );
    let pickedMistakes = 0;
    for (const q of mistakePool) {
      if (pickedMistakes >= targetMistakes || selectedTotal >= questionCount) break;
      if (!canPickChapter(q, true)) continue;
      markPicked(q);
      selectedBlocks.push([q]);
      pickedMistakes += 1;
    }
  }

  // ২.৭ PYQ Mix (pyqRatio, minYear, maxYear)
  const hasPyqRatio =
    pyqMix &&
    pyqMix.pyqRatio !== null &&
    pyqMix.pyqRatio !== undefined &&
    Number.isFinite(Number(pyqMix.pyqRatio));
  const minYear = pyqMix?.minYear != null ? Number(pyqMix.minYear) : null;
  const maxYear = pyqMix?.maxYear != null ? Number(pyqMix.maxYear) : null;

  const isEligiblePyq = (q) => {
    if (!q.source?.isPyq) return false;
    const yr = q.source?.year != null ? Number(q.source.year) : null;
    if (minYear !== null && (yr === null || yr < minYear)) return false;
    if (maxYear !== null && (yr === null || yr > maxYear)) return false;
    return true;
  };

  if (hasPyqRatio && selectedTotal < questionCount) {
    const slotsForMix = questionCount - selectedTotal;
    const ratio = Math.max(0, Math.min(100, Number(pyqMix.pyqRatio)));
    const targetPyq = Math.round((ratio / 100) * slotsForMix);
    const targetNonPyq = slotsForMix - targetPyq;

    const poolNow = remainingStandalone();
    const pyqPool = prioritizeCandidates(poolNow.filter(isEligiblePyq), {
      recentlyAttemptedSet,
      weakTopicSet,
      prioritizeWeakTopics,
    });
    const nonPyqPool = prioritizeCandidates(
      poolNow.filter((q) => !q.source?.isPyq),
      { recentlyAttemptedSet, weakTopicSet, prioritizeWeakTopics }
    );

    const pickFromList = (list, count, enforceCap) => {
      let got = 0;
      for (const q of list) {
        if (got >= count || selectedTotal >= questionCount) break;
        if (selectedIds.has(q._id.toString())) continue;
        if (!canPickChapter(q, enforceCap)) continue;
        markPicked(q);
        selectedBlocks.push([q]);
        got += 1;
      }
      return got;
    };

    const pyqOrdered =
      fallbackStrategy !== FALLBACK_STRATEGIES.STRICT
        ? [...pyqPool.unseen, ...pyqPool.recent]
        : pyqPool.unseen;
    const nonPyqOrdered =
      fallbackStrategy !== FALLBACK_STRATEGIES.STRICT
        ? [...nonPyqPool.unseen, ...nonPyqPool.recent]
        : nonPyqPool.unseen;

    pickFromList(pyqOrdered, targetPyq, true);
    pickFromList(nonPyqOrdered, targetNonPyq, true);
  }

  // ৩. বাকি স্লটগুলোর জন্য 40/40/20 (Largest Remainder) + Smart Cascade
  const remainingSlots = questionCount - selectedTotal;
  if (remainingSlots > 0) {
    const targets = allocateDifficultyCounts(remainingSlots, difficultyMix);

    const buildBuckets = (pool, includeRecent) => {
      const buckets = {
        [DIFFICULTY_LEVELS.HARD]: [],
        [DIFFICULTY_LEVELS.MEDIUM]: [],
        [DIFFICULTY_LEVELS.EASY]: [],
      };
      for (const level of DIFFICULTY_PRIORITY) {
        const levelItems = pool.filter((q) => q.difficulty === level);
        const { unseen, recent } = prioritizeCandidates(levelItems, {
          recentlyAttemptedSet,
          weakTopicSet,
          prioritizeWeakTopics,
        });
        buckets[level] = includeRecent ? [...unseen, ...recent] : unseen;
      }
      return buckets;
    };

    const pickFromBucket = (bucket, count, enforceCap) => {
      let picked = 0;
      for (const q of bucket) {
        if (picked >= count || selectedTotal >= questionCount) break;
        if (selectedIds.has(q._id.toString())) continue;
        if (!canPickChapter(q, enforceCap)) continue;
        markPicked(q);
        selectedBlocks.push([q]);
        picked += 1;
      }
      return picked;
    };

    const unseenBuckets = buildBuckets(remainingStandalone(), false);
    const deficits = { HARD: 0, MEDIUM: 0, EASY: 0 };

    // পাস A: নিজের টার্গেট ডিফিকাল্টি থেকে Unseen প্রশ্ন তোলা
    for (const level of DIFFICULTY_PRIORITY) {
      const got = pickFromBucket(unseenBuckets[level], targets[level], true);
      deficits[level] = targets[level] - got;
    }

    // পাস B: Smart Cascade (Hard কম → Medium → Easy) — STRICT না হলে
    if (fallbackStrategy !== FALLBACK_STRATEGIES.STRICT) {
      for (const level of DIFFICULTY_PRIORITY) {
        let missing = deficits[level];
        if (missing <= 0) continue;

        for (const cascadeLevel of CASCADE_ORDER[level]) {
          if (missing <= 0) break;
          const got = pickFromBucket(unseenBuckets[cascadeLevel], missing, true);
          missing -= got;
        }
        deficits[level] = missing;
      }

      // পাস C: চ্যাপ্টার ক্যাপ হালকা করে Unseen থেকে বাকি ঘাটতি পূরণ
      if (selectedTotal < questionCount) {
        for (const level of DIFFICULTY_PRIORITY) {
          if (selectedTotal >= questionCount) break;
          pickFromBucket(unseenBuckets[level], questionCount - selectedTotal, false);
        }
      }

      // পাস D: RELAX_REPEAT হলে (অথবা একদমই প্রশ্ন কম থাকলে) Recently Attempted থেকে পূরণ
      if (
        selectedTotal < questionCount &&
        fallbackStrategy !== FALLBACK_STRATEGIES.STRICT
      ) {
        const allBuckets = buildBuckets(remainingStandalone(), true);
        for (const level of DIFFICULTY_PRIORITY) {
          if (selectedTotal >= questionCount) break;
          pickFromBucket(allBuckets[level], questionCount - selectedTotal, false);
        }
      }
    }
  }

  if (selectedTotal < questionCount) {
    throw ApiError.badRequest(
      `Insufficient approved questions for section "${sectionKey}": required ${questionCount}, found ${selectedTotal}`
    );
  }

  // সেকশনের ভেতরে শাফেল (প্যাসেজ ব্লক অটুট থাকবে)
  const finalBlocks = shuffleQuestions ? shuffleArray(selectedBlocks) : selectedBlocks;
  return finalBlocks.flat();
};
