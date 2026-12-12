const NUMERIC_TYPES = new Set(["NUMERICAL", "INTEGER"]);

export const getAttemptCacheKey = (attemptId) => `qurix_attempt_cache_${attemptId}`;
export const getAttemptOutboxKey = (attemptId) => `qurix_attempt_outbox_${attemptId}`;

export const computeServerOffsetMs = (serverNow, localNowMs = Date.now()) => {
  if (!serverNow) return 0;
  const parsed = new Date(serverNow).getTime();
  if (Number.isNaN(parsed)) return 0;
  return parsed - localNowMs;
};

export const computeRemainingSec = (expiresAt, serverOffsetMs = 0, localNowMs = Date.now()) => {
  if (!expiresAt) return 0;
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return 0;
  return Math.max(0, Math.floor((expMs - (localNowMs + serverOffsetMs)) / 1000));
};

export const buildResponsePayload = (question, resp, seq = 1) => {
  const rawNum = resp?.numericalAnswer;
  const numericVal =
    NUMERIC_TYPES.has(question.type) &&
    rawNum !== "" &&
    rawNum !== "-" &&
    rawNum !== "." &&
    rawNum !== "-." &&
    rawNum !== null &&
    rawNum !== undefined &&
    Number.isFinite(Number(rawNum))
      ? Number(rawNum)
      : null;

  const validUrls = (resp?.answerSheetUrls || []).filter((u) =>
    /^https?:\/\//i.test(u)
  );

  return {
    questionId: String(question.questionId),
    sectionKey: question.sectionKey || "GENERAL",
    selectedOptions: resp?.selectedOptions || [],
    numericalAnswer: numericVal,
    textAnswer: resp?.textAnswer?.trim() ? resp.textAnswer : null,
    answerSheetUrls: validUrls,
    markedForReview: Boolean(resp?.markedForReview),
    timeSpentSec: Math.max(0, Math.round(resp?.timeSpentSec || 0)),
    seq,
    clientUpdatedAt: new Date().toISOString(),
  };
};

export const readSessionJson = (key, fallback = null) => {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const writeSessionJson = (key, value) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
};

export const clearAttemptSessionStorage = (attemptId) => {
  if (!attemptId) return;
  try {
    sessionStorage.removeItem(getAttemptCacheKey(attemptId));
    sessionStorage.removeItem(getAttemptOutboxKey(attemptId));
  } catch {
    // ignore
  }
};
