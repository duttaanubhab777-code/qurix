import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { testApi } from "../../services/test.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import MathText from "../../components/common/MathText.jsx";
import CameraCaptureModal from "../../components/common/CameraCaptureModal.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import qurixIcon from "../../assets/images/qurix-icon.png";
import {
  buildResponsePayload,
  clearAttemptSessionStorage,
  computeRemainingSec,
  computeServerOffsetMs,
  getAttemptCacheKey,
  getAttemptOutboxKey,
  readSessionJson,
  writeSessionJson,
} from "./attemptOutbox.js";
import {
  ClockIcon,
  ShieldCheckIcon,
  AlertTriangleIcon,
  FlagIcon,
  CameraIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  TrashIcon,
  CloseIcon,
} from "../../components/ui/Icons.jsx";

const NUMERIC_TYPES = new Set(["NUMERICAL", "INTEGER"]);
const SUBJECTIVE_TYPES = new Set(["SHORT_ANSWER", "LONG_ANSWER"]);
const AUTO_SUBMIT_BACKOFF_MS = [2000, 5000, 10000];
const OUTBOX_BACKOFF_MS = [1000, 2000, 4000, 8000];

const initResponseMap = (responses = []) => {
  const map = {};
  for (const r of responses) {
    const qId = String(r.questionId);
    map[qId] = {
      selectedOptions: r.selectedOptions || [],
      numericalAnswer: r.numericalAnswer ?? "",
      textAnswer: r.textAnswer ?? "",
      answerSheetUrls: r.answerSheetUrls || [],
      localSnapshots: [],
      markedForReview: Boolean(r.markedForReview),
      timeSpentSec: r.timeSpentSec || 0,
      seq: r.seq || 0,
    };
  }
  return map;
};

const hasAnswer = (resp, type) => {
  if (!resp) return false;
  if (NUMERIC_TYPES.has(type)) {
    const val = resp.numericalAnswer;
    return val !== "" && val !== "-" && val !== "." && val !== "-." && val !== null && val !== undefined;
  }
  if (SUBJECTIVE_TYPES.has(type)) {
    return Boolean(
      (resp.textAnswer && resp.textAnswer.trim()) ||
        (resp.answerSheetUrls && resp.answerSheetUrls.length > 0) ||
        (resp.localSnapshots && resp.localSnapshots.length > 0)
    );
  }
  return Array.isArray(resp.selectedOptions) && resp.selectedOptions.length > 0;
};

export default function TestRunnerPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const cachedSession = useMemo(
    () => (attemptId ? readSessionJson(getAttemptCacheKey(attemptId), null) : null),
    [attemptId]
  );

  const [attempt, setAttempt] = useState(
    () => location.state?.attempt || cachedSession?.attempt || null
  );
  const [test, setTest] = useState(
    () => location.state?.test || cachedSession?.test || null
  );
  const [bootstrapping, setBootstrapping] = useState(
    () => Boolean(attemptId && !(location.state?.attempt && location.state?.test))
  );
  const [bootstrapError, setBootstrapError] = useState("");

  const [responses, setResponses] = useState(() => {
    const serverMap = initResponseMap(
      location.state?.attempt?.responses || cachedSession?.attempt?.responses || []
    );
    const pendingOutbox = attemptId
      ? readSessionJson(getAttemptOutboxKey(attemptId), {})
      : {};
    for (const [qId, item] of Object.entries(pendingOutbox || {})) {
      serverMap[qId] = {
        ...(serverMap[qId] || { localSnapshots: [] }),
        selectedOptions: item.selectedOptions || [],
        numericalAnswer: item.numericalAnswer ?? "",
        textAnswer: item.textAnswer ?? "",
        answerSheetUrls: item.answerSheetUrls || [],
        markedForReview: Boolean(item.markedForReview),
        timeSpentSec: item.timeSpentSec || 0,
        seq: item.seq || 0,
      };
    }
    return serverMap;
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const serverOffsetRef = useRef(
    computeServerOffsetMs(location.state?.serverNow || cachedSession?.serverNow)
  );
  const [remainingSec, setRemainingSec] = useState(() =>
    computeRemainingSec(
      location.state?.attempt?.expiresAt || cachedSession?.attempt?.expiresAt,
      serverOffsetRef.current
    )
  );

  const [strikes, setStrikes] = useState(() => {
    const p = location.state?.attempt?.proctoring || cachedSession?.attempt?.proctoring;
    if (!p) return 0;
    return (p.tabSwitchCount || 0) + (p.fullscreenExitCount || 0) + (p.windowBlurCount || 0);
  });
  const [disqualified, setDisqualified] = useState(
    Boolean(
      location.state?.attempt?.proctoring?.isDisqualifiedFromPoints ||
        cachedSession?.attempt?.proctoring?.isDisqualifiedFromPoints
    )
  );
  const [proctoringBanner, setProctoringBanner] = useState("");
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | unsynced | error
  const [unsyncedCount, setUnsyncedCount] = useState(0);
  const [error, setError] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const questionStartRef = useRef(Date.now());
  const submittedRef = useRef(false);
  const lastProctorRef = useRef(0);
  const cameraOpenRef = useRef(false);
  const cameraGraceUntilRef = useRef(0);
  const strikesRef = useRef(strikes);
  const seqRef = useRef(
    Math.max(
      1,
      ...Object.values(
        attemptId ? readSessionJson(getAttemptOutboxKey(attemptId), {}) : {}
      ).map((r) => Number(r?.seq || 0))
    )
  );
  const outboxRef = useRef(
    attemptId ? readSessionJson(getAttemptOutboxKey(attemptId), {}) || {} : {}
  );
  const flushingRef = useRef(false);
  const retryTimerRef = useRef(null);
  const retryCountRef = useRef(0);
  const autoSubmitRetryRef = useRef(0);
  const autoSubmitTimerRef = useRef(null);
  const responsesRef = useRef(responses);

  useEffect(() => {
    responsesRef.current = responses;
  }, [responses]);

  useEffect(() => {
    strikesRef.current = strikes;
  }, [strikes]);

  // C5: Suppress proctoring while camera is open + 2s grace after close
  useEffect(() => {
    if (cameraOpenRef.current && !cameraOpen) {
      cameraGraceUntilRef.current = Date.now() + 2000;
    }
    cameraOpenRef.current = cameraOpen;
  }, [cameraOpen]);

  // C1: Reload recovery via GET /api/v1/attempts/:id
  useEffect(() => {
    if (!attemptId) return;
    if (location.state?.attempt && location.state?.test) {
      writeSessionJson(getAttemptCacheKey(attemptId), {
        attempt: location.state.attempt,
        test: location.state.test,
        serverNow: location.state.serverNow || new Date().toISOString(),
      });
      setBootstrapping(false);
      return;
    }

    let cancelled = false;
    setBootstrapping(true);
    setBootstrapError("");

    testApi
      .getAttemptById(attemptId)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data;
        if (!data?.attempt || !data?.test) {
          setBootstrapError("Test session could not be restored.");
          return;
        }
        if (data.attempt.state !== "IN_PROGRESS") {
          clearAttemptSessionStorage(attemptId);
          if (data.resultId) {
            navigate(`/results/${data.resultId}`, { replace: true });
          } else {
            navigate("/results", { replace: true });
          }
          return;
        }

        if (data.serverNow) {
          serverOffsetRef.current = computeServerOffsetMs(data.serverNow);
        }
        setAttempt(data.attempt);
        setTest(data.test);
        setRemainingSec(computeRemainingSec(data.attempt.expiresAt, serverOffsetRef.current));

        const p = data.attempt.proctoring || {};
        setStrikes((p.tabSwitchCount || 0) + (p.fullscreenExitCount || 0) + (p.windowBlurCount || 0));
        setDisqualified(Boolean(p.isDisqualifiedFromPoints));

        // Merge server responses with any unsynced local outbox entries
        const merged = initResponseMap(data.attempt.responses || []);
        const localOutbox = outboxRef.current || {};
        for (const [qId, item] of Object.entries(localOutbox)) {
          const srvSeq = merged[qId]?.seq || 0;
          if ((item.seq || 0) >= srvSeq) {
            merged[qId] = {
              ...(merged[qId] || { localSnapshots: [] }),
              selectedOptions: item.selectedOptions || [],
              numericalAnswer: item.numericalAnswer ?? "",
              textAnswer: item.textAnswer ?? "",
              answerSheetUrls: item.answerSheetUrls || [],
              markedForReview: Boolean(item.markedForReview),
              timeSpentSec: item.timeSpentSec || 0,
              seq: item.seq || 0,
            };
          }
        }
        setResponses(merged);

        writeSessionJson(getAttemptCacheKey(attemptId), {
          attempt: data.attempt,
          test: data.test,
          serverNow: data.serverNow,
        });
      })
      .catch((err) => {
        if (!cancelled && !attempt) {
          setBootstrapError(getErrorMessage(err, "Could not restore test session"));
        }
      })
      .finally(() => {
        if (!cancelled) setBootstrapping(false);
      });

    return () => {
      cancelled = true;
    };
  }, [attemptId, location.state, navigate]);

  const questions = useMemo(() => test?.questionSnapshots || [], [test]);
  const passagesById = useMemo(() => {
    const map = new Map();
    for (const p of test?.passageSnapshots || []) {
      map.set(String(p.passageId), p);
    }
    return map;
  }, [test]);

  const sections = useMemo(() => {
    if (test?.sections?.length) {
      return [...test.sections].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    const seen = new Map();
    for (const q of questions) {
      if (!seen.has(q.sectionKey)) {
        seen.set(q.sectionKey, { key: q.sectionKey, title: q.sectionKey });
      }
    }
    return [...seen.values()];
  }, [test, questions]);

  const currentQuestion = questions[activeIndex] || null;
  const currentQId = currentQuestion ? String(currentQuestion.questionId) : "";
  const currentResp = responses[currentQId] || {
    selectedOptions: [],
    numericalAnswer: "",
    textAnswer: "",
    answerSheetUrls: [],
    localSnapshots: [],
    markedForReview: false,
    timeSpentSec: 0,
  };
  const currentPassage = currentQuestion?.passageId
    ? passagesById.get(String(currentQuestion.passageId))
    : null;

  // C2: Sequential outbox drainer with exponential backoff & online listener
  const flushOutbox = useCallback(async () => {
    if (!attemptId || submittedRef.current || flushingRef.current) return true;
    const entries = Object.values(outboxRef.current || {});
    if (entries.length === 0) {
      setUnsyncedCount(0);
      return true;
    }

    flushingRef.current = true;
    setSaveState("saving");
    try {
      const snapshotSeqs = new Map(entries.map((e) => [e.questionId, e.seq]));
      let res;
      if (entries.length === 1) {
        res = await testApi.saveResponse(attemptId, entries[0]);
      } else {
        res = await testApi.saveBulkResponses(attemptId, entries);
      }
      if (res?.data?.serverNow) {
        serverOffsetRef.current = computeServerOffsetMs(res.data.serverNow);
      }

      // Remove only entries whose seq has not been superseded while in flight
      for (const [qId, sentSeq] of snapshotSeqs.entries()) {
        if (outboxRef.current[qId]?.seq === sentSeq) {
          delete outboxRef.current[qId];
        }
      }
      writeSessionJson(getAttemptOutboxKey(attemptId), outboxRef.current);
      const remaining = Object.keys(outboxRef.current).length;
      setUnsyncedCount(remaining);
      retryCountRef.current = 0;
      setSaveState(remaining > 0 ? "unsynced" : "saved");
      setError("");
      flushingRef.current = false;

      if (remaining > 0) {
        return flushOutbox();
      }
      return true;
    } catch (err) {
      flushingRef.current = false;
      const remaining = Object.keys(outboxRef.current).length;
      setUnsyncedCount(remaining);
      setSaveState("error");
      setError(getErrorMessage(err, "Offline or network issue — answers queued locally"));

      const delay =
        OUTBOX_BACKOFF_MS[Math.min(retryCountRef.current, OUTBOX_BACKOFF_MS.length - 1)];
      retryCountRef.current += 1;
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => {
        flushOutbox();
      }, delay);
      return false;
    }
  }, [attemptId]);

  useEffect(() => {
    const onOnline = () => {
      retryCountRef.current = 0;
      flushOutbox();
    };
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      clearTimeout(retryTimerRef.current);
      clearTimeout(autoSubmitTimerRef.current);
    };
  }, [flushOutbox]);

  // C2 + C7: Enqueue response into outbox and accumulate timeSpentSec in local state
  const persistResponse = useCallback(
    async (question, nextResp) => {
      if (!attemptId || !question || submittedRef.current) return;
      const elapsed = Math.max(0, Math.round((Date.now() - questionStartRef.current) / 1000));
      questionStartRef.current = Date.now();

      const totalSpent = (nextResp.timeSpentSec || 0) + elapsed;
      const qId = String(question.questionId);
      const nextSeq = seqRef.current + 1;
      seqRef.current = nextSeq;

      // C7: persist accumulated timeSpentSec back to local state
      if (elapsed > 0) {
        setResponses((prev) => ({
          ...prev,
          [qId]: { ...(prev[qId] || nextResp), timeSpentSec: totalSpent, seq: nextSeq },
        }));
      }

      const payload = buildResponsePayload(
        question,
        { ...nextResp, timeSpentSec: totalSpent },
        nextSeq
      );
      outboxRef.current[qId] = payload;
      writeSessionJson(getAttemptOutboxKey(attemptId), outboxRef.current);
      setUnsyncedCount(Object.keys(outboxRef.current).length);

      return flushOutbox();
    },
    [attemptId, flushOutbox]
  );

  // C2 + C3 + C4: Flush outbox + send full local response map as safety net on submit
  const handleSubmit = useCallback(
    async ({ isAutoSubmit = false } = {}) => {
      if (submittedRef.current || !attemptId) return;
      submittedRef.current = true;
      setSubmitting(true);
      setError("");
      try {
        if (currentQuestion) {
          await persistResponse(currentQuestion, currentResp).catch(() => {});
        }
        await flushOutbox().catch(() => {});

        // C2 safety net: send all locally known responses with submit
        const safetyNetPayloads = questions
          .map((q) => {
            const r = responsesRef.current[String(q.questionId)];
            if (!r) return null;
            return buildResponsePayload(q, r, (r.seq || seqRef.current) + 1);
          })
          .filter(Boolean);

        const res = await testApi.submitAttempt(attemptId, {
          responses: safetyNetPayloads,
        });
        clearAttemptSessionStorage(attemptId);
        const resultId = res?.data?.result?._id;
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        if (resultId) {
          navigate(`/results/${resultId}`, { replace: true });
        } else {
          navigate("/results", { replace: true });
        }
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        setError(getErrorMessage(err, "Could not submit attempt — retrying shortly"));
        if (isAutoSubmit) {
          // C4: Backoff auto-submit retry (2s, 5s, 10s) instead of 1s hammering
          const delay =
            AUTO_SUBMIT_BACKOFF_MS[
              Math.min(autoSubmitRetryRef.current, AUTO_SUBMIT_BACKOFF_MS.length - 1)
            ];
          autoSubmitRetryRef.current += 1;
          clearTimeout(autoSubmitTimerRef.current);
          autoSubmitTimerRef.current = setTimeout(() => {
            handleSubmit({ isAutoSubmit: true });
          }, delay);
        }
      }
    },
    [attemptId, currentQuestion, currentResp, flushOutbox, navigate, persistResponse, questions]
  );

  // C4: Server-offset countdown timer + single auto-submit trigger
  useEffect(() => {
    if (!attempt?.expiresAt) return undefined;
    let autoTriggered = false;
    const tick = () => {
      const diff = computeRemainingSec(attempt.expiresAt, serverOffsetRef.current);
      setRemainingSec(diff);
      if (diff <= 0 && !submittedRef.current && !autoTriggered) {
        autoTriggered = true;
        handleSubmit({ isAutoSubmit: true });
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [attempt?.expiresAt, handleSubmit]);

  // C5: Mobile-aware proctoring — suppressed during camera + 2s grace, never re-registered on strikes
  useEffect(() => {
    if (!attemptId || !test) return undefined;

    const triggerProctoring = async (eventType, label) => {
      if (submittedRef.current) return;
      if (cameraOpenRef.current || Date.now() < cameraGraceUntilRef.current) return;
      const now = Date.now();
      if (now - lastProctorRef.current < 2000) return;
      lastProctorRef.current = now;

      try {
        const res = await testApi.recordProctoring(attemptId, eventType);
        const total = res?.data?.totalStrikes ?? strikesRef.current + 1;
        const disq = Boolean(res?.data?.proctoring?.isDisqualifiedFromPoints);
        setStrikes(total);
        setDisqualified(disq);
        setProctoringBanner(
          disq
            ? `Strike ${total}/3 (${label}): Leaderboard points disqualified for this attempt.`
            : total === 1
              ? `Warning (1/3): ${label} detected. Please stay on the test screen.`
              : `Proctoring Warning (${total}/3): ${label} detected. Avoid leaving the test screen.`
        );
      } catch {
        // Silent fallback if network drops briefly
      }
    };

    const onVisibility = () => {
      if (document.hidden) triggerProctoring("TAB_SWITCH", "Tab switch");
    };
    const onBlur = () => {
      // Ignore blur caused by inputs/file pickers or camera modal
      const activeTag = document.activeElement?.tagName;
      if (activeTag === "INPUT" || activeTag === "TEXTAREA") return;
      if (!document.hidden) triggerProctoring("WINDOW_BLUR", "Window focus lost");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
    };
  }, [attemptId, test]);

  const goToQuestion = (nextIdx) => {
    if (nextIdx < 0 || nextIdx >= questions.length) return;
    if (currentQuestion) {
      persistResponse(currentQuestion, currentResp);
    }
    questionStartRef.current = Date.now();
    setActiveIndex(nextIdx);
    setPaletteOpen(false);
  };

  const updateCurrentResp = (patch, immediateSave = false) => {
    if (!currentQuestion) return;
    const qId = String(currentQuestion.questionId);
    const next = { ...currentResp, ...patch };
    setResponses((prev) => ({ ...prev, [qId]: next }));
    if (immediateSave) {
      persistResponse(currentQuestion, next);
    }
  };

  const handleOptionClick = (optKey) => {
    if (!currentQuestion) return;
    if (
      currentQuestion.type === "MULTIPLE_CORRECT" ||
      currentQuestion.type === "MATRIX_MATCH"
    ) {
      const exists = currentResp.selectedOptions.includes(optKey);
      const nextOpts = exists
        ? currentResp.selectedOptions.filter((k) => k !== optKey)
        : [...currentResp.selectedOptions, optKey];
      updateCurrentResp({ selectedOptions: nextOpts }, true);
    } else {
      updateCurrentResp({ selectedOptions: [optKey] }, true);
    }
  };

  const handleNumericChange = (raw) => {
    if (!currentQuestion) return;
    const isInteger = currentQuestion.type === "INTEGER";
    const cfg = currentQuestion.numericConfig || {
      allowDecimal: !isInteger,
      allowNegative: true,
    };
    if (raw === "") {
      updateCurrentResp({ numericalAnswer: "" }, false);
      return;
    }
    const allowDec = !isInteger && Boolean(cfg.allowDecimal);
    const pattern = allowDec ? /^-?\d*\.?\d*$/ : /^-?\d*$/;

    if (pattern.test(raw)) {
      updateCurrentResp({ numericalAnswer: raw }, false);
    }
  };

  const toggleNumericSign = () => {
    const val = String(currentResp.numericalAnswer ?? "");
    const next = val.startsWith("-") ? val.slice(1) : `-${val}`;
    updateCurrentResp({ numericalAnswer: next }, false);
  };

  // C6: Capture targetQuestion and targetQId at invocation time so navigating away never attaches photo to wrong question
  const handleCameraCapture = async (dataUrl) => {
    if (!currentQuestion) return;
    const targetQuestion = currentQuestion;
    const targetQId = String(targetQuestion.questionId);

    setResponses((prev) => {
      const existing = prev[targetQId] || {
        selectedOptions: [],
        numericalAnswer: "",
        textAnswer: "",
        answerSheetUrls: [],
        localSnapshots: [],
        markedForReview: false,
        timeSpentSec: 0,
      };
      return {
        ...prev,
        [targetQId]: {
          ...existing,
          localSnapshots: [...(existing.localSnapshots || []), dataUrl],
        },
      };
    });

    try {
      const uploaded = await uploadApi.uploadAnswerSheetFromDataUrl(dataUrl, {
        attemptId,
        questionId: targetQId,
      });
      const url = uploaded?.data?.asset?.secureUrl || uploaded?.data?.asset?.url;
      if (url) {
        let updatedForSave = null;
        setResponses((prev) => {
          const existing = prev[targetQId] || {
            selectedOptions: [],
            numericalAnswer: "",
            textAnswer: "",
            answerSheetUrls: [],
            localSnapshots: [],
            markedForReview: false,
            timeSpentSec: 0,
          };
          const nextEntry = {
            ...existing,
            answerSheetUrls: [...(existing.answerSheetUrls || []), url],
          };
          updatedForSave = nextEntry;
          return { ...prev, [targetQId]: nextEntry };
        });
        if (updatedForSave) {
          persistResponse(targetQuestion, updatedForSave);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err, "Answer sheet saved locally; upload will retry"));
    }
  };

  const removeSnapshot = (idx) => {
    const nextSnapshots = (currentResp.localSnapshots || []).filter((_, i) => i !== idx);
    updateCurrentResp({ localSnapshots: nextSnapshots }, false);
  };

  const stats = useMemo(() => {
    let answered = 0;
    let marked = 0;
    for (const q of questions) {
      const r = responses[String(q.questionId)];
      if (hasAnswer(r, q.type)) answered += 1;
      if (r?.markedForReview) marked += 1;
    }
    return { answered, marked, unanswered: Math.max(0, questions.length - answered) };
  }, [questions, responses]);

  if (bootstrapping) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-blue-600 border-t-transparent" />
          <h1 className="mt-4 text-base font-bold text-[#0B1A4A]">Restoring Your Test Session...</h1>
          <p className="mt-1 text-xs text-slate-500">
            Syncing saved answers and server timer.
          </p>
        </div>
      </div>
    );
  }

  if (!attempt || !test || questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangleIcon className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-[#0B1A4A]">Test Session Unavailable</h1>
          <p className="mt-1 text-sm text-slate-600">
            {bootstrapError ||
              "Start or resume a test from the Practice hub so your live questions and timer load properly."}
          </p>
          <button
            type="button"
            onClick={() => navigate("/practice")}
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Back to Practice
          </button>
        </div>
      </div>
    );
  }

  const isTimerLow = remainingSec <= 300;
  const isIntegerQ = currentQuestion?.type === "INTEGER";
  const numCfg = currentQuestion?.numericConfig || { allowDecimal: false, allowNegative: true };
  const allowDec = !isIntegerQ && Boolean(numCfg.allowDecimal);

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC]">
      {/* Sticky CBT Header — Clean 2-row on mobile, 1-row on desktop (zero overlap) */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B1A4A] text-white shadow-sm">
        <div className="mx-auto max-w-7xl px-3.5 py-2.5 sm:px-4">
          {/* Top Row: Brand + Title + Submit */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <img
                src={qurixIcon}
                alt="Qurix"
                className="h-8 w-8 rounded-lg bg-white p-0.5 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                  {test.title}
                </h1>
                <p className="hidden md:block text-[11px] font-medium text-sky-200 whitespace-nowrap">
                  {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
                </p>
              </div>
            </div>

            {/* Desktop inline status pills */}
            <div className="hidden md:flex items-center gap-2.5 shrink-0">
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                  disqualified
                    ? "bg-red-500/20 text-red-200 border border-red-400/40"
                    : strikes > 0
                      ? "bg-amber-500/20 text-amber-200 border border-amber-400/40"
                      : "bg-white/10 text-sky-100"
                }`}
                title="3-Strike Proctoring Status"
              >
                <ShieldCheckIcon className="h-4 w-4 shrink-0" />
                <span>Strikes: {strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-sm font-extrabold whitespace-nowrap ${
                  isTimerLow
                    ? "bg-red-600 text-white animate-timer-warn"
                    : "bg-blue-600 text-white"
                }`}
              >
                <ClockIcon className="h-4 w-4 shrink-0" />
                <span>{formatDuration(remainingSec)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="shrink-0 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-[#0B1A4A] shadow-xs hover:bg-amber-300 sm:text-sm"
            >
              Submit
            </button>
          </div>

          {/* Mobile Status Strip (clean, zero wrapping) */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 md:hidden">
            <span className="text-[11px] font-semibold text-sky-200 whitespace-nowrap">
              {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold whitespace-nowrap ${
                  disqualified
                    ? "bg-red-500/25 text-red-200 border border-red-400/40"
                    : strikes > 0
                      ? "bg-amber-500/25 text-amber-200 border border-amber-400/40"
                      : "bg-white/10 text-sky-100"
                }`}
              >
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold whitespace-nowrap ${
                  isTimerLow
                    ? "bg-red-600 text-white animate-timer-warn"
                    : "bg-blue-600 text-white"
                }`}
              >
                <ClockIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{formatDuration(remainingSec)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        {sections.length > 1 && (
          <div className="border-t border-white/10 bg-[#081338]">
            <div className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-3.5 py-1.5 sm:px-4">
              {sections.map((sec) => {
                const isActive = currentQuestion?.sectionKey === sec.key;
                const firstIdx = questions.findIndex((q) => q.sectionKey === sec.key);
                return (
                  <button
                    key={sec.key}
                    type="button"
                    disabled={firstIdx < 0}
                    onClick={() => goToQuestion(firstIdx)}
                    className={`whitespace-nowrap rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                      isActive
                        ? "bg-white text-[#0B1A4A]"
                        : "bg-white/10 text-slate-200 hover:bg-white/20"
                    }`}
                  >
                    {sec.title || sec.key}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Proctoring or Error Alert */}
      {proctoringBanner && (
        <div
          className={`border-b px-4 py-2 text-xs font-semibold flex items-center justify-between gap-2 ${
            disqualified
              ? "bg-red-50 border-red-200 text-red-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <span>{proctoringBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setProctoringBanner("")}
            className="rounded p-0.5 hover:bg-black/5"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Main CBT Workspace */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-3.5 sm:p-5 lg:grid-cols-12">
        {/* Left/Center Question Canvas */}
        <main className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9">
          {currentPassage && (
            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 sm:p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-800">
                Comprehension Passage {currentPassage.title ? `— ${currentPassage.title}` : ""}
              </p>
              <div className="mt-2 text-sm leading-relaxed text-slate-800">
                <MathText text={currentPassage.contentSnapshot?.text || currentPassage.content?.text || ""} />
              </div>
              {(currentPassage.contentSnapshot?.assets || currentPassage.content?.assets)?.length > 0 && (
                <div className="mt-3 space-y-3">
                  {(currentPassage.contentSnapshot?.assets || currentPassage.content?.assets).map((asset, i) => (
                    <DiagramImage
                      key={asset.publicId || i}
                      src={asset.secureUrl || asset.url}
                      alt={asset.altText || asset.alt || "Passage diagram"}
                      variant="full"
                      className="border-sky-200/90"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-6">
            {/* Question Meta Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="rounded-lg bg-[#0B1A4A] px-2.5 py-1 text-xs font-extrabold text-white">
                  Q {activeIndex + 1} / {questions.length}
                </span>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  {currentQuestion.type.replace(/_/g, " ")}
                </span>
                <span className="rounded-lg bg-emerald-50 border border-emerald-200/80 px-2.5 py-1 text-xs font-bold text-emerald-700">
                  +{currentQuestion.marksSnapshot?.positive ?? 4}
                  {currentQuestion.marksSnapshot?.negative
                    ? ` / -${currentQuestion.marksSnapshot.negative}`
                    : " / 0"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {saveState !== "idle" && (
                  <span
                    className={`text-[11px] font-semibold ${
                      saveState === "error"
                        ? "text-red-500"
                        : saveState === "saving"
                          ? "text-blue-600"
                          : "text-emerald-600"
                    }`}
                  >
                    {saveState === "saving"
                      ? "Saving..."
                      : saveState === "saved"
                        ? "✓ Saved"
                        : "Sync error"}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    updateCurrentResp({ markedForReview: !currentResp.markedForReview }, true)
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors ${
                    currentResp.markedForReview
                      ? "border-amber-400 bg-amber-50 text-amber-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <FlagIcon className="h-3.5 w-3.5" />
                  <span>{currentResp.markedForReview ? "Marked" : "Review"}</span>
                </button>
              </div>
            </div>

            {/* Question Stem — Crisp, Bold, High-Contrast Typography */}
            <div className="mt-4">
              <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Question
              </p>
              <div className="text-[16px] sm:text-[17px] font-semibold leading-relaxed text-slate-950">
                <MathText text={currentQuestion.contentSnapshot?.text || ""} />
              </div>
            </div>

            {currentQuestion.contentSnapshot?.assets?.length > 0 && (
              <div className="mt-4 space-y-3">
                {currentQuestion.contentSnapshot.assets.map((asset, i) => (
                  <DiagramImage
                    key={asset.publicId || i}
                    src={asset.secureUrl || asset.url}
                    alt={asset.altText || asset.alt || "Question diagram"}
                    variant="full"
                  />
                ))}
              </div>
            )}

            {/* Answer Input Area */}
            <div className="mt-6 border-t border-slate-100 pt-5">
              {NUMERIC_TYPES.has(currentQuestion.type) ? (
                <div className="max-w-md rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="numeric-answer-input"
                      className="block text-xs font-extrabold uppercase tracking-wide text-[#0B1A4A]"
                    >
                      {isIntegerQ ? "Enter Integer Answer" : "Enter Numerical Answer"}
                    </label>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-slate-500 border border-slate-200">
                      {allowDec ? "Decimal OK" : "Integer Only"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleNumericSign}
                      title="Toggle positive/negative sign"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white font-mono text-base font-extrabold text-slate-700 hover:bg-slate-100 active:scale-95 transition-transform"
                    >
                      ±
                    </button>
                    <input
                      id="numeric-answer-input"
                      type="text"
                      inputMode={allowDec ? "decimal" : "numeric"}
                      autoComplete="off"
                      value={currentResp.numericalAnswer ?? ""}
                      onChange={(e) => handleNumericChange(e.target.value)}
                      onBlur={() => persistResponse(currentQuestion, currentResp)}
                      placeholder={allowDec ? "e.g. 13.6" : "Type integer (e.g. 42)"}
                      className="h-12 w-full rounded-xl border-2 border-slate-300 bg-white px-4 font-mono text-lg font-extrabold text-slate-950 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/15"
                    />
                  </div>

                  <p className="text-xs font-medium text-slate-500">
                    {isIntegerQ
                      ? "Enter a whole number (use ± for negative values)."
                      : allowDec
                        ? "Decimals and negative values supported (use ± for minus)."
                        : "Enter an integer value (use ± for negative values)."}
                  </p>
                </div>
              ) : SUBJECTIVE_TYPES.has(currentQuestion.type) ? (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-extrabold uppercase tracking-wide text-slate-600">
                      Written Answer (Optional if uploading live sheet)
                    </label>
                    <textarea
                      rows={5}
                      value={currentResp.textAnswer || ""}
                      onChange={(e) => updateCurrentResp({ textAnswer: e.target.value }, false)}
                      onBlur={() => persistResponse(currentQuestion, currentResp)}
                      placeholder="Write your step-by-step board answer here..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#0B1A4A]">
                          Live Answer Sheet Photo
                        </p>
                        <p className="text-xs text-slate-500">
                          Only live camera capture is allowed (gallery upload disabled for fairness).
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCameraOpen(true)}
                        className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                      >
                        <CameraIcon className="h-4 w-4" />
                        <span>Open Live Camera</span>
                      </button>
                    </div>

                    {currentResp.localSnapshots?.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {currentResp.localSnapshots.map((src, idx) => (
                          <div
                            key={idx}
                            className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                          >
                            <img
                              src={src}
                              alt={`Captured sheet ${idx + 1}`}
                              className="h-28 w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeSnapshot(idx)}
                              className="absolute right-1.5 top-1.5 rounded-lg bg-slate-900/75 p-1 text-white hover:bg-red-600"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    {currentQuestion.type === "MULTIPLE_CORRECT"
                      ? "Select one or more options"
                      : "Select the correct option"}
                  </p>
                  {(currentQuestion.optionsSnapshot || []).map((opt) => {
                    const selected = currentResp.selectedOptions.includes(opt.key);
                    return (
                      <div
                        key={opt.key}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleOptionClick(opt.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOptionClick(opt.key);
                          }
                        }}
                        className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all ${
                          selected
                            ? "border-blue-600 bg-blue-50/70 shadow-2xs"
                            : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            selected
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-[#0B1A4A]"
                          }`}
                        >
                          {opt.key}
                        </span>
                        <div className="flex-1 min-w-0 space-y-2 text-[15px] font-medium leading-relaxed text-slate-900">
                          {opt.content?.text && <MathText text={opt.content.text} />}
                          {opt.content?.assets?.length > 0 && (
                            <div className="space-y-2">
                              {opt.content.assets.map((asset, aIdx) => (
                                <DiagramImage
                                  key={asset.publicId || aIdx}
                                  src={asset.secureUrl || asset.url}
                                  alt={asset.altText || `Option ${opt.key}`}
                                  variant="option"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Navigation Controls — Crisp 2-row on mobile, 1-row on desktop */}
            <div className="mt-6 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
                <button
                  type="button"
                  disabled={activeIndex === 0}
                  onClick={() => goToQuestion(activeIndex - 1)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 sm:px-3.5 sm:text-sm"
                >
                  <ChevronLeftIcon className="h-4 w-4 shrink-0" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateCurrentResp(
                      { selectedOptions: [], numericalAnswer: "", textAnswer: "" },
                      true
                    )
                  }
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 sm:text-sm"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteOpen((v) => !v)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2.5 text-xs font-bold text-[#0B1A4A] lg:hidden whitespace-nowrap"
                >
                  Palette ({stats.answered}/{questions.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(activeIndex + 1)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
                  >
                    <span>Save &amp; Next</span>
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-emerald-700"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Finish &amp; Submit</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Right Question Palette */}
        <aside
          className={`${
            paletteOpen ? "block" : "hidden"
          } lg:block lg:col-span-4 xl:col-span-3`}
        >
          <div className="sticky top-28 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-[#0B1A4A]">Question Palette</h2>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
              <div className="rounded-lg bg-emerald-50 p-2 text-emerald-800">
                <p className="text-base font-extrabold">{stats.answered}</p>
                <p>Answered</p>
              </div>
              <div className="rounded-lg bg-amber-50 p-2 text-amber-800">
                <p className="text-base font-extrabold">{stats.marked}</p>
                <p>Review</p>
              </div>
              <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
                <p className="text-base font-extrabold">{stats.unanswered}</p>
                <p>Left</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2 max-h-[50vh] overflow-y-auto pr-0.5">
              {questions.map((q, idx) => {
                const r = responses[String(q.questionId)];
                const ans = hasAnswer(r, q.type);
                const rev = Boolean(r?.markedForReview);
                const isCur = idx === activeIndex;

                let cls = "bg-slate-100 text-slate-700 border-slate-200";
                if (rev) cls = "bg-amber-100 text-amber-900 border-amber-300";
                else if (ans) cls = "bg-emerald-600 text-white border-emerald-600";

                return (
                  <button
                    key={String(q.questionId)}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    className={`h-9 rounded-lg border text-xs font-bold transition-transform ${cls} ${
                      isCur ? "ring-2 ring-[#0B1A4A] ring-offset-1" : ""
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>

      {/* Live Camera Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      {/* Submit Confirmation Modal */}
      {confirmOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl animate-modal-pop">
              <h2 className="text-lg font-extrabold text-[#0B1A4A]">Submit Test Now?</h2>
              <p className="mt-1.5 text-sm text-slate-600">
                You have answered <strong>{stats.answered}</strong> of{" "}
                <strong>{questions.length}</strong> questions ({stats.unanswered} unanswered).
                Model answers and solutions will unlock immediately after submission.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Continue Test
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Confirm Submit"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
