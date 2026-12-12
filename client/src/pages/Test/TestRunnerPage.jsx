import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { testApi } from "../../services/test.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import MathText from "../../components/common/MathText.jsx";
import CameraCaptureModal from "../../components/common/CameraCaptureModal.jsx";
import DiagramImage from "../../components/ui/DiagramImage.jsx";
import {
  Button,
  Badge,
  Sheet,
  ConfirmDialog,
  ThemeToggle,
} from "../../components/ui/index.js";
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
  RefreshIcon,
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
    return (
      val !== "" &&
      val !== "-" &&
      val !== "." &&
      val !== "-." &&
      val !== null &&
      val !== undefined
    );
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

function PaletteGrid({ questions, responses, activeIndex, stats, onSelect }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
        <div className="rounded-xl bg-success-soft p-2.5 text-success">
          <p className="text-base font-extrabold">{stats.answered}</p>
          <p>Answered</p>
        </div>
        <div className="rounded-xl bg-warning-soft p-2.5 text-warning">
          <p className="text-base font-extrabold">{stats.marked}</p>
          <p>Review</p>
        </div>
        <div className="rounded-xl bg-surface-2 p-2.5 text-fg-muted">
          <p className="text-base font-extrabold text-fg">{stats.unanswered}</p>
          <p>Left</p>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-success" />
          Answered
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-warning" />
          Marked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-border-strong bg-surface-2" />
          Unanswered
        </span>
      </div>

      <div className="grid max-h-[50vh] grid-cols-5 gap-2 overflow-y-auto pr-0.5">
        {questions.map((q, idx) => {
          const r = responses[String(q.questionId)];
          const ans = hasAnswer(r, q.type);
          const rev = Boolean(r?.markedForReview);
          const isCur = idx === activeIndex;

          let cls = "bg-surface-2 text-fg-muted border-border";
          if (rev) cls = "bg-warning-soft text-warning border-warning/50";
          else if (ans) cls = "bg-success text-white border-success";

          return (
            <button
              key={String(q.questionId)}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Go to question ${idx + 1}${ans ? ", answered" : ""}${rev ? ", marked for review" : ""}`}
              aria-current={isCur ? "step" : undefined}
              className={`min-h-10 rounded-xl border text-xs font-bold transition-transform active:scale-95 ${cls} ${
                isCur ? "ring-2 ring-primary ring-offset-2 ring-offset-surface" : ""
              }`}
            >
              {idx + 1}
            </button>
          );
        })}
      </div>
    </div>
  );
}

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
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const canFullscreen =
    typeof document !== "undefined" &&
    typeof document.documentElement?.requestFullscreen === "function";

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
  const swipeAreaRef = useRef(null);
  const swipeStartRef = useRef(null);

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

  // Track fullscreen changes cleanly
  useEffect(() => {
    if (!canFullscreen) return undefined;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, [canFullscreen]);

  // Exit protection while test is active
  useEffect(() => {
    if (!attempt || !test) return undefined;
    const onBeforeUnload = (e) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [attempt, test]);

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
        setRemainingSec(
          computeRemainingSec(data.attempt.expiresAt, serverOffsetRef.current)
        );

        const p = data.attempt.proctoring || {};
        setStrikes(
          (p.tabSwitchCount || 0) + (p.fullscreenExitCount || 0) + (p.windowBlurCount || 0)
        );
        setDisqualified(Boolean(p.isDisqualifiedFromPoints));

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

  // C2 + C7: Enqueue response into outbox and accumulate timeSpentSec
  const persistResponse = useCallback(
    async (question, nextResp) => {
      if (!attemptId || !question || submittedRef.current) return;
      const elapsed = Math.max(
        0,
        Math.round((Date.now() - questionStartRef.current) / 1000)
      );
      questionStartRef.current = Date.now();

      const totalSpent = (nextResp.timeSpentSec || 0) + elapsed;
      const qId = String(question.questionId);
      const nextSeq = seqRef.current + 1;
      seqRef.current = nextSeq;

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
    [
      attemptId,
      currentQuestion,
      currentResp,
      flushOutbox,
      navigate,
      persistResponse,
      questions,
    ]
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

  // C5: Mobile-aware proctoring — suppressed during camera + 2s grace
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

  const goToQuestion = useCallback(
    (nextIdx) => {
      if (nextIdx < 0 || nextIdx >= questions.length) return;
      if (currentQuestion) {
        persistResponse(currentQuestion, currentResp);
      }
      questionStartRef.current = Date.now();
      setActiveIndex(nextIdx);
      setPaletteOpen(false);
    },
    [currentQuestion, currentResp, persistResponse, questions.length]
  );

  // Passive, thresholded swipe left/right between questions on touch devices
  useEffect(() => {
    const el = swipeAreaRef.current;
    if (!el) return undefined;

    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      swipeStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
        time: Date.now(),
      };
    };

    const onTouchEnd = (e) => {
      if (!swipeStartRef.current || e.changedTouches.length !== 1) return;
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      const dx = e.changedTouches[0].clientX - start.x;
      const dy = e.changedTouches[0].clientY - start.y;
      const dt = Date.now() - start.time;
      if (dt > 700 || Math.abs(dy) > 48 || Math.abs(dx) < 64) return;
      if (dx < 0 && activeIndex < questions.length - 1) {
        goToQuestion(activeIndex + 1);
      } else if (dx > 0 && activeIndex > 0) {
        goToQuestion(activeIndex - 1);
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [activeIndex, goToQuestion, questions.length]);

  const toggleFullscreen = () => {
    if (!canFullscreen) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => {});
    }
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

  // C6: Capture targetQuestion and targetQId at invocation time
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
      <div className="flex min-h-screen items-center justify-center bg-bg p-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 text-center shadow-sm">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <h1 className="mt-4 text-base font-bold text-fg">
            Restoring Your Test Session...
          </h1>
          <p className="mt-1 text-xs text-fg-muted">
            Syncing saved answers and server timer.
          </p>
        </div>
      </div>
    );
  }

  if (!attempt || !test || questions.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 text-center shadow-sm">
          <AlertTriangleIcon className="mx-auto h-10 w-10 text-warning" />
          <h1 className="mt-3 text-lg font-bold text-fg">Test Session Unavailable</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {bootstrapError ||
              "Start or resume a test from the Practice hub so your live questions and timer load properly."}
          </p>
          <Button
            type="button"
            variant="primary"
            className="mt-5"
            onClick={() => navigate("/practice")}
          >
            Back to Practice
          </Button>
        </div>
      </div>
    );
  }

  const isTimerLow = remainingSec <= 300;
  const isIntegerQ = currentQuestion?.type === "INTEGER";
  const numCfg = currentQuestion?.numericConfig || {
    allowDecimal: false,
    allowNegative: true,
  };
  const allowDec = !isIntegerQ && Boolean(numCfg.allowDecimal);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      {/* Sticky CBT Header */}
      <header className="safe-top sticky top-0 z-30 border-b border-white/10 bg-brand text-brand-fg shadow-sm">
        <div className="mx-auto max-w-7xl px-3.5 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(true)}
                aria-label="Leave test"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <img
                src={qurixIcon}
                alt="Qurix"
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-lg bg-white p-0.5"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                  {test.title}
                </h1>
                <p className="hidden whitespace-nowrap text-[11px] font-medium text-white/75 md:block">
                  {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
                </p>
              </div>
            </div>

            {/* Desktop status pills */}
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <div
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  disqualified
                    ? "border border-red-400/40 bg-red-500/20 text-red-200"
                    : strikes > 0
                      ? "border border-amber-400/40 bg-amber-500/20 text-amber-200"
                      : "bg-white/10 text-white/90"
                }`}
                title="3-Strike Proctoring Status"
              >
                <ShieldCheckIcon className="h-4 w-4 shrink-0" />
                <span>Strikes: {strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 font-mono text-sm font-extrabold ${
                  isTimerLow
                    ? "animate-timer-warn bg-red-600 text-white"
                    : "bg-primary text-primary-fg"
                }`}
              >
                <ClockIcon className="h-4 w-4 shrink-0" />
                <span>{formatDuration(remainingSec)}</span>
              </div>

              {canFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  {isFullscreen ? "Exit FS" : "Fullscreen"}
                </button>
              )}

              <ThemeToggle className="!border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="min-h-10 shrink-0 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-xs hover:bg-amber-300 sm:text-sm"
            >
              Submit
            </button>
          </div>

          {/* Mobile Status Strip */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 md:hidden">
            <span className="whitespace-nowrap text-[11px] font-semibold text-white/80">
              {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
            </span>

            <div className="flex shrink-0 items-center gap-1.5">
              <div
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-bold ${
                  disqualified
                    ? "border border-red-400/40 bg-red-500/25 text-red-200"
                    : strikes > 0
                      ? "border border-amber-400/40 bg-amber-500/25 text-amber-200"
                      : "bg-white/10 text-white/90"
                }`}
              >
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 font-mono text-xs font-extrabold ${
                  isTimerLow
                    ? "animate-timer-warn bg-red-600 text-white"
                    : "bg-primary text-primary-fg"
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
          <div className="border-t border-white/10 bg-black/20">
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
                        ? "bg-white text-slate-950"
                        : "bg-white/10 text-white/80 hover:bg-white/20"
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

      {/* Proctoring Alert */}
      {proctoringBanner && (
        <div
          role="alert"
          className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs font-semibold ${
            disqualified
              ? "border-danger/30 bg-danger-soft text-danger"
              : "border-warning/30 bg-warning-soft text-warning"
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangleIcon className="h-4 w-4 shrink-0" />
            <span>{proctoringBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setProctoringBanner("")}
            aria-label="Dismiss warning"
            className="rounded p-1 hover:bg-black/10"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/30 bg-danger-soft px-4 py-2 text-xs font-medium text-danger"
        >
          <span>{error}</span>
          {unsyncedCount > 0 && (
            <button
              type="button"
              onClick={() => flushOutbox()}
              className="inline-flex items-center gap-1 rounded-lg bg-danger px-2.5 py-1 text-[11px] font-bold text-white"
            >
              <RefreshIcon className="h-3.5 w-3.5" />
              Retry Sync ({unsyncedCount})
            </button>
          )}
        </div>
      )}

      {/* Main CBT Workspace */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 p-3.5 sm:p-5 lg:grid-cols-12">
        {/* Question Canvas (Swipeable on touch) */}
        <main
          ref={swipeAreaRef}
          className="flex flex-col gap-4 lg:col-span-8 xl:col-span-9"
        >
          {currentPassage && (
            <div className="rounded-2xl border border-info/30 bg-info-soft/60 p-4 sm:p-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-info">
                Comprehension Passage{" "}
                {currentPassage.title ? `— ${currentPassage.title}` : ""}
              </p>
              <div className="mt-2 text-sm leading-relaxed text-fg">
                <MathText
                  text={
                    currentPassage.contentSnapshot?.text ||
                    currentPassage.content?.text ||
                    ""
                  }
                />
              </div>
              {(currentPassage.contentSnapshot?.assets || currentPassage.content?.assets)
                ?.length > 0 && (
                <div className="mt-3 space-y-3">
                  {(
                    currentPassage.contentSnapshot?.assets ||
                    currentPassage.content?.assets
                  ).map((asset, i) => (
                    <DiagramImage
                      key={asset.publicId || i}
                      src={asset.secureUrl || asset.url}
                      alt={asset.altText || asset.alt || "Passage diagram"}
                      variant="full"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            key={currentQId}
            className="animate-fade-up rounded-2xl border border-border bg-surface p-4 shadow-xs sm:p-6"
          >
            {/* Question Meta Bar + Outbox Sync Pill */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="rounded-lg bg-brand px-2.5 py-1 text-xs font-extrabold text-brand-fg">
                  Q {activeIndex + 1} / {questions.length}
                </span>
                <Badge tone="neutral">{currentQuestion.type.replace(/_/g, " ")}</Badge>
                <Badge tone="success">
                  +{currentQuestion.marksSnapshot?.positive ?? 4}
                  {currentQuestion.marksSnapshot?.negative
                    ? ` / -${currentQuestion.marksSnapshot.negative}`
                    : " / 0"}
                </Badge>
              </div>

              <div className="flex items-center gap-2">
                {/* Outbox sync indicator (C2) */}
                <span aria-live="polite" className="inline-flex items-center">
                  {saveState === "saving" && (
                    <Badge tone="info">Syncing...</Badge>
                  )}
                  {saveState === "saved" && unsyncedCount === 0 && (
                    <Badge tone="success">✓ Saved</Badge>
                  )}
                  {(saveState === "error" || saveState === "unsynced" || unsyncedCount > 0) &&
                    saveState !== "saving" && (
                      <button
                        type="button"
                        onClick={() => flushOutbox()}
                        className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning-soft px-2.5 py-0.5 text-[11px] font-bold text-warning"
                      >
                        <RefreshIcon className="h-3 w-3" />
                        {unsyncedCount} queued
                      </button>
                    )}
                </span>

                <button
                  type="button"
                  onClick={() =>
                    updateCurrentResp(
                      { markedForReview: !currentResp.markedForReview },
                      true
                    )
                  }
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                    currentResp.markedForReview
                      ? "border-warning bg-warning-soft text-warning"
                      : "border-border bg-surface text-fg-muted hover:bg-surface-2"
                  }`}
                >
                  <FlagIcon className="h-3.5 w-3.5" />
                  <span>{currentResp.markedForReview ? "Marked" : "Review"}</span>
                </button>
              </div>
            </div>

            {/* Question Stem */}
            <div className="mt-4">
              <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-fg-subtle">
                Question
              </p>
              <div className="text-[16px] font-semibold leading-relaxed text-fg sm:text-[17px]">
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
            <div className="mt-6 border-t border-border pt-5">
              {NUMERIC_TYPES.has(currentQuestion.type) ? (
                <div className="max-w-md space-y-3 rounded-2xl border border-border bg-surface-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="numeric-answer-input"
                      className="block text-xs font-extrabold uppercase tracking-wide text-fg"
                    >
                      {isIntegerQ ? "Enter Integer Answer" : "Enter Numerical Answer"}
                    </label>
                    <Badge tone="neutral">
                      {allowDec ? "Decimal OK" : "Integer Only"}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleNumericSign}
                      title="Toggle positive/negative sign"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-surface font-mono text-base font-extrabold text-fg hover:bg-surface-3 active:scale-95 transition-transform"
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
                      className="h-12 w-full rounded-xl border-2 border-border-strong bg-surface px-4 font-mono text-lg font-extrabold text-fg focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20"
                    />
                  </div>

                  <p className="text-xs font-medium text-fg-muted">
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
                    <label className="block text-xs font-extrabold uppercase tracking-wide text-fg-muted">
                      Written Answer (Optional if uploading live sheet)
                    </label>
                    <textarea
                      rows={5}
                      value={currentResp.textAnswer || ""}
                      onChange={(e) =>
                        updateCurrentResp({ textAnswer: e.target.value }, false)
                      }
                      onBlur={() => persistResponse(currentQuestion, currentResp)}
                      placeholder="Write your step-by-step board answer here..."
                      className="mt-1.5 w-full rounded-xl border border-border-strong bg-surface p-3.5 text-sm text-fg focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>

                  <div className="rounded-xl border border-border bg-surface-2 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-fg">
                          Live Answer Sheet Photo
                        </p>
                        <p className="text-xs text-fg-muted">
                          Only live camera capture is allowed (gallery upload disabled for fairness).
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        leftIcon={<CameraIcon className="h-4 w-4" />}
                        onClick={() => setCameraOpen(true)}
                      >
                        Open Live Camera
                      </Button>
                    </div>

                    {currentResp.localSnapshots?.length > 0 && (
                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {currentResp.localSnapshots.map((src, idx) => (
                          <div
                            key={idx}
                            className="group relative overflow-hidden rounded-xl border border-border bg-surface"
                          >
                            <img
                              src={src}
                              alt={`Captured sheet ${idx + 1}`}
                              className="h-28 w-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeSnapshot(idx)}
                              aria-label={`Remove sheet ${idx + 1}`}
                              className="absolute right-1.5 top-1.5 rounded-lg bg-slate-900/75 p-1.5 text-white hover:bg-danger"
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
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-fg-subtle">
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
                        aria-pressed={selected}
                        onClick={() => handleOptionClick(opt.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOptionClick(opt.key);
                          }
                        }}
                        className={`flex min-h-13 w-full cursor-pointer items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-colors ${
                          selected
                            ? "border-primary bg-primary-soft/70 shadow-2xs"
                            : "border-border bg-surface hover:border-border-strong hover:bg-surface-2"
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                            selected
                              ? "bg-primary text-primary-fg"
                              : "bg-surface-2 text-fg"
                          }`}
                        >
                          {opt.key}
                        </span>
                        <div className="min-w-0 flex-1 space-y-2 text-[15px] font-medium leading-relaxed text-fg">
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

            {/* Bottom Navigation Controls */}
            <div className="mt-6 flex flex-col gap-2.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="grid grid-cols-3 gap-2 sm:flex sm:items-center">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={activeIndex === 0}
                  onClick={() => goToQuestion(activeIndex - 1)}
                  leftIcon={<ChevronLeftIcon className="h-4 w-4" />}
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    updateCurrentResp(
                      { selectedOptions: [], numericalAnswer: "", textAnswer: "" },
                      true
                    )
                  }
                >
                  Clear
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setPaletteOpen(true)}
                  className="lg:hidden"
                >
                  Palette ({stats.answered}/{questions.length})
                </Button>
              </div>

              <div className="flex items-center gap-2">
                {activeIndex < questions.length - 1 ? (
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full sm:w-auto"
                    rightIcon={<ChevronRightIcon className="h-4 w-4" />}
                    onClick={() => goToQuestion(activeIndex + 1)}
                  >
                    Save &amp; Next
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    className="w-full !bg-success !text-white hover:!opacity-95 sm:w-auto"
                    leftIcon={<CheckCircleIcon className="h-4 w-4" />}
                    onClick={() => setConfirmOpen(true)}
                  >
                    Finish &amp; Submit
                  </Button>
                )}
              </div>
            </div>
          </div>
        </main>

        {/* Desktop Sticky Palette */}
        <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
          <div className="sticky top-28 rounded-2xl border border-border bg-surface p-4 shadow-xs">
            <h2 className="mb-3 text-sm font-extrabold text-fg">Question Palette</h2>
            <PaletteGrid
              questions={questions}
              responses={responses}
              activeIndex={activeIndex}
              stats={stats}
              onSelect={goToQuestion}
            />
          </div>
        </aside>
      </div>

      {/* Mobile Palette Bottom Sheet */}
      <Sheet
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title={`Question Palette (${stats.answered}/${questions.length})`}
      >
        <PaletteGrid
          questions={questions}
          responses={responses}
          activeIndex={activeIndex}
          stats={stats}
          onSelect={goToQuestion}
        />
      </Sheet>

      {/* Live Camera Modal */}
      <CameraCaptureModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={handleCameraCapture}
      />

      {/* Submit Confirmation Sheet */}
      <Sheet
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Submit Test Now?"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-success-soft p-3 text-success">
              <p className="text-xl font-extrabold">{stats.answered}</p>
              <p className="text-xs font-semibold">Answered</p>
            </div>
            <div className="rounded-xl bg-warning-soft p-3 text-warning">
              <p className="text-xl font-extrabold">{stats.marked}</p>
              <p className="text-xs font-semibold">Marked</p>
            </div>
            <div className="rounded-xl bg-surface-2 p-3 text-fg">
              <p className="text-xl font-extrabold">{stats.unanswered}</p>
              <p className="text-xs font-semibold text-fg-muted">Unanswered</p>
            </div>
          </div>

          {unsyncedCount > 0 && (
            <p className="rounded-xl border border-warning/40 bg-warning-soft px-3 py-2 text-xs font-semibold text-warning">
              {unsyncedCount} answer(s) will be synced automatically before final submission.
            </p>
          )}

          <p className="text-sm text-fg-muted">
            Model answers and step-by-step solutions will unlock immediately after submission.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Continue Test
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={submitting}
              onClick={() => handleSubmit()}
            >
              Confirm Submit
            </Button>
          </div>
        </div>
      </Sheet>

      {/* Exit / Pause Protection Dialog */}
      <ConfirmDialog
        open={exitConfirmOpen}
        onClose={() => setExitConfirmOpen(false)}
        onConfirm={async () => {
          if (currentQuestion) {
            await persistResponse(currentQuestion, currentResp).catch(() => {});
          }
          setExitConfirmOpen(false);
          navigate("/dashboard");
        }}
        title="Leave test for now?"
        description="Your answers are saved, and you can resume this test from the Dashboard — however, the server countdown timer continues running."
        confirmLabel="Leave to Dashboard"
        cancelLabel="Stay in Test"
      />
    </div>
  );
}
