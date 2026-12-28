import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { testApi } from "../../services/test.api.js";
import {
  countProctoringStrikes,
  disableNativePrivacyScreen,
  enableNativePrivacyScreen,
  getBlockedExamShortcut,
  isSmallOrSplitWindow,
  sendKeepaliveSubmit,
  subscribeCapacitorAppState,
} from "../../utils/examSecurity.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDuration, getErrorMessage } from "../../utils/format.js";
import { formatPyqBadgeText, isPyqSource } from "../../utils/pyq.js";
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
import { QurixLogoMark } from "../../components/ui/BrandAssets.jsx";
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
  CheckIcon,
} from "../../components/ui/Icons.jsx";
import "../../styles/RichText.css";
import "../../styles/TestRunnerPage.css";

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

          let cls = "bg-surface-2 text-fg-muted border-border hover:bg-surface-3";
          if (rev) cls = "bg-warning-soft text-warning border-warning/50";
          else if (ans) cls = "bg-success text-brand-fg border-success";

          return (
            <button
              key={String(q.questionId)}
              type="button"
              onClick={() => onSelect(idx)}
              aria-label={`Go to question ${idx + 1}${ans ? ", answered" : ""}${rev ? ", marked for review" : ""}`}
              aria-current={isCur ? "step" : undefined}
              className={`q-pal ${cls}`}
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
  const { user } = useAuth();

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
  const serverResponsesRef = useRef(
    initResponseMap(
      location.state?.attempt?.responses || cachedSession?.attempt?.responses || []
    )
  );
  const [sectionStartedAt, setSectionStartedAt] = useState(
    () => location.state?.attempt?.sectionStartedAt || cachedSession?.attempt?.sectionStartedAt || {}
  );
  const startedSectionsRef = useRef(new Set(Object.keys(sectionStartedAt || {})));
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
    return countProctoringStrikes(p);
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
  const [privacyCurtain, setPrivacyCurtain] = useState(false);
  const [lockdownOverlay, setLockdownOverlay] = useState(null); // { type, title, message, countdownSec, autoSubmitting }
  const curtainTimerRef = useRef(null);
  const lockdownTimerRef = useRef(null);
  const lockdownTypeRef = useRef(null);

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
        setStrikes(countProctoringStrikes(p));
        setDisqualified(Boolean(p.isDisqualifiedFromPoints));

        const merged = initResponseMap(data.attempt.responses || []);
        serverResponsesRef.current = { ...merged };
        if (data.attempt.sectionStartedAt) {
          setSectionStartedAt(data.attempt.sectionStartedAt);
          startedSectionsRef.current = new Set(Object.keys(data.attempt.sectionStartedAt));
        }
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
  const currentSection = useMemo(
    () => sections.find((s) => s.key === currentQuestion?.sectionKey) || null,
    [sections, currentQuestion?.sectionKey]
  );
  const currentSectionAnsweredCount = useMemo(() => {
    if (!currentSection) return 0;
    return questions.filter(
      (q) => q.sectionKey === currentSection.key && hasAnswer(responses[String(q.questionId)], q.type)
    ).length;
  }, [questions, responses, currentSection]);

  const currentSectionKey = currentSection?.key || "";
  const currentSectionStartIso = currentSectionKey ? sectionStartedAt?.[currentSectionKey] : null;
  const isCurrentSectionTimeExpired = Boolean(
    currentSection?.sectionTimeLimitSec &&
      Number(currentSection.sectionTimeLimitSec) > 0 &&
      currentSectionStartIso &&
      Date.now() + serverOffsetRef.current >
        new Date(currentSectionStartIso).getTime() + Number(currentSection.sectionTimeLimitSec) * 1000
  );
  const currentQHasAnswer = currentQuestion
    ? hasAnswer(responses[currentQId], currentQuestion.type)
    : false;
  const isCurrentSectionAttemptLimitReached = Boolean(
    currentSection?.attemptLimit &&
      Number(currentSection.attemptLimit) > 0 &&
      currentSectionAnsweredCount >= Number(currentSection.attemptLimit) &&
      !currentQHasAnswer
  );
  const isCurrentQuestionLocked = isCurrentSectionTimeExpired || isCurrentSectionAttemptLimitReached;

  useEffect(() => {
    if (!attemptId || !currentSectionKey || submittedRef.current) return;
    if (!currentSection?.sectionTimeLimitSec || Number(currentSection.sectionTimeLimitSec) <= 0) return;
    if (sectionStartedAt?.[currentSectionKey] || startedSectionsRef.current.has(currentSectionKey)) return;
    startedSectionsRef.current.add(currentSectionKey);
    testApi
      .startSection?.(attemptId, currentSectionKey)
      ?.then((res) => {
        if (res?.data?.sectionStartedAt) {
          setSectionStartedAt((prev) => ({ ...prev, ...res.data.sectionStartedAt }));
        }
      })
      ?.catch(() => {
        startedSectionsRef.current.delete(currentSectionKey);
      });
  }, [attemptId, currentSectionKey, currentSection?.sectionTimeLimitSec, sectionStartedAt]);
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

      const rejectedList = Array.isArray(res?.data?.rejected) ? res.data.rejected : [];
      const rejectedMap = new Map(rejectedList.map((r) => [String(r.questionId), r]));

      for (const [qId, sentSeq] of snapshotSeqs.entries()) {
        if (outboxRef.current[qId]?.seq === sentSeq) {
          if (!rejectedMap.has(qId)) {
            serverResponsesRef.current[qId] = {
              ...(serverResponsesRef.current[qId] || { localSnapshots: [] }),
              ...outboxRef.current[qId],
            };
          }
          delete outboxRef.current[qId];
        }
      }
      if (rejectedList.length > 0) {
        setResponses((prev) => {
          const next = { ...prev };
          for (const rej of rejectedList) {
            const rqId = String(rej.questionId);
            next[rqId] = serverResponsesRef.current[rqId] || {
              selectedOptions: [],
              numericalAnswer: "",
              textAnswer: "",
              answerSheetUrls: [],
              localSnapshots: [],
              markedForReview: false,
              timeSpentSec: 0,
            };
          }
          return next;
        });
      }
      writeSessionJson(getAttemptOutboxKey(attemptId), outboxRef.current);
      const remaining = Object.keys(outboxRef.current).length;
      setUnsyncedCount(remaining);
      retryCountRef.current = 0;
      setSaveState(remaining > 0 ? "unsynced" : rejectedList.length > 0 ? "error" : "saved");
      setError(
        rejectedList.length > 0
          ? rejectedList.map((r) => r.reason).filter(Boolean).join(" • ")
          : ""
      );
      flushingRef.current = false;

      if (remaining > 0) {
        return flushOutbox();
      }
      return rejectedList.length === 0;
    } catch (err) {
      flushingRef.current = false;
      const status = err?.response?.status;
      const isPermanentReject = Boolean(status && status >= 400 && status < 500 && status !== 408 && status !== 429);
      if (isPermanentReject && entries.length === 1) {
        const rejQId = String(entries[0].questionId);
        if (outboxRef.current[rejQId]?.seq === entries[0].seq) {
          delete outboxRef.current[rejQId];
          writeSessionJson(getAttemptOutboxKey(attemptId), outboxRef.current);
        }
        setResponses((prev) => ({
          ...prev,
          [rejQId]: serverResponsesRef.current[rejQId] || {
            selectedOptions: [],
            numericalAnswer: "",
            textAnswer: "",
            answerSheetUrls: [],
            localSnapshots: [],
            markedForReview: false,
            timeSpentSec: 0,
          },
        }));
        const remaining = Object.keys(outboxRef.current).length;
        setUnsyncedCount(remaining);
        setSaveState("error");
        setError(getErrorMessage(err, "Answer could not be saved due to section rules"));
        return false;
      }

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

  const buildSafetyNetPayloads = useCallback(() => {
    return questions
      .map((q) => {
        const r = responsesRef.current[String(q.questionId)];
        if (!r) return null;
        return buildResponsePayload(q, r, (r.seq || seqRef.current) + 1);
      })
      .filter(Boolean);
  }, [questions]);

  // C2 + C3 + C4: Flush outbox + send full local response map as safety net on submit
  const handleSubmit = useCallback(
    async ({ isAutoSubmit = false, autoSubmitReason = "" } = {}) => {
      if (submittedRef.current || !attemptId) return;
      submittedRef.current = true;
      clearInterval(lockdownTimerRef.current);
      setSubmitting(true);
      setConfirmOpen(false);
      setError("");
      try {
        if (currentQuestion) {
          await persistResponse(currentQuestion, currentResp).catch(() => {});
        }
        await flushOutbox().catch(() => {});

        const safetyNetPayloads = buildSafetyNetPayloads();
        const submitPayload = { responses: safetyNetPayloads };
        if (autoSubmitReason) {
          submitPayload.autoSubmitReason = autoSubmitReason;
        }

        const res = await testApi.submitAttempt(attemptId, submitPayload);
        clearAttemptSessionStorage(attemptId);
        await disableNativePrivacyScreen();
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
            handleSubmit({ isAutoSubmit: true, autoSubmitReason });
          }, delay);
        }
      }
    },
    [
      attemptId,
      buildSafetyNetPayloads,
      currentQuestion,
      currentResp,
      flushOutbox,
      navigate,
      persistResponse,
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

  // C5: Strict Exam Lockdown (Practice & Mock) — anti-screenshot, anti-split/floating window, call/background auto-submit
  useEffect(() => {
    if (!attemptId || !test) return undefined;

    // Enable native FLAG_SECURE in Capacitor APK (no-op on web)
    enableNativePrivacyScreen();

    const isCameraExempt = () =>
      cameraOpenRef.current || Date.now() < cameraGraceUntilRef.current;

    const flashPrivacyCurtain = (durationMs = 2500) => {
      setPrivacyCurtain(true);
      clearTimeout(curtainTimerRef.current);
      curtainTimerRef.current = setTimeout(() => {
        if (!lockdownTypeRef.current && !submittedRef.current) {
          setPrivacyCurtain(false);
        }
      }, durationMs);
    };

    const clearLockdownOverlay = () => {
      clearInterval(lockdownTimerRef.current);
      lockdownTypeRef.current = null;
      setLockdownOverlay(null);
      if (!submittedRef.current) {
        setPrivacyCurtain(false);
      }
    };

    const executeStrictAutoSubmit = (reasonCode, title, message, eventType = "CALL_OR_BACKGROUND") => {
      if (submittedRef.current) return;
      clearInterval(lockdownTimerRef.current);
      lockdownTypeRef.current = reasonCode;
      setPrivacyCurtain(true);
      setLockdownOverlay({
        type: reasonCode,
        title,
        message,
        countdownSec: 0,
        autoSubmitting: true,
      });

      // Fire-and-forget proctoring log + keepalive submit fallback for sudden OS freeze / phone call
      testApi.recordProctoring(attemptId, eventType).catch(() => {});
      sendKeepaliveSubmit(attemptId, {
        responses: buildSafetyNetPayloads(),
        autoSubmitReason: reasonCode,
      });

      handleSubmit({ isAutoSubmit: true, autoSubmitReason: reasonCode });
    };

    const recordStrike = async (eventType, label, { autoSubmitOnLimit = true } = {}) => {
      if (submittedRef.current || isCameraExempt()) return 0;
      const now = Date.now();
      if (now - lastProctorRef.current < 1500) return strikesRef.current;
      lastProctorRef.current = now;

      try {
        const res = await testApi.recordProctoring(attemptId, eventType);
        const total = res?.data?.totalStrikes ?? strikesRef.current + 1;
        const disq = Boolean(res?.data?.proctoring?.isDisqualifiedFromPoints);
        setStrikes(total);
        setDisqualified(disq);
        setProctoringBanner(
          disq
            ? `Strike ${total}/3 (${label}): Exam security limit reached.`
            : `Security Warning (${total}/3): ${label} blocked. Repeated violations will auto-submit your test.`
        );
        if (autoSubmitOnLimit && total >= 3) {
          executeStrictAutoSubmit(
            `STRIKE_LIMIT_${eventType}`,
            "Exam Security Limit Reached",
            `${label} triggered your 3rd security strike. Submitting your test automatically...`,
            eventType
          );
        }
        return total;
      } catch {
        return strikesRef.current;
      }
    };

    const startViolationCountdown = ({
      type,
      eventType,
      label,
      title,
      message,
      seconds,
      reasonCode,
    }) => {
      if (submittedRef.current || isCameraExempt()) return;
      if (lockdownTypeRef.current === type) return;

      clearInterval(lockdownTimerRef.current);
      lockdownTypeRef.current = type;
      setPrivacyCurtain(true);

      let remaining = seconds;
      setLockdownOverlay({
        type,
        title,
        message,
        countdownSec: remaining,
        autoSubmitting: false,
      });

      recordStrike(eventType, label, { autoSubmitOnLimit: true });

      lockdownTimerRef.current = setInterval(() => {
        if (submittedRef.current) {
          clearInterval(lockdownTimerRef.current);
          return;
        }
        remaining -= 1;
        if (remaining <= 0) {
          clearInterval(lockdownTimerRef.current);
          executeStrictAutoSubmit(
            reasonCode,
            title,
            "Violation was not resolved in time. Submitting your test automatically...",
            eventType
          );
          return;
        }
        setLockdownOverlay((prev) =>
          prev && prev.type === type ? { ...prev, countdownSec: remaining } : prev
        );
      }, 1000);
    };

    // 1. Incoming Phone Call / App Switch / Tab Switch -> Immediate Auto-Submit
    const handleCallOrBackground = () => {
      if (submittedRef.current || isCameraExempt()) return;
      executeStrictAutoSubmit(
        "CALL_OR_APP_SWITCH",
        "Test Auto-Submitted",
        "Incoming phone call, app switch, or backgrounding detected during the test.",
        "CALL_OR_BACKGROUND"
      );
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        handleCallOrBackground();
      }
    };

    const onPageHide = () => {
      handleCallOrBackground();
    };

    // 2. Floating App / Overlay Window -> Instant blackout + 4s countdown -> Auto-Submit
    const onWindowBlur = () => {
      if (submittedRef.current || isCameraExempt() || document.hidden) return;
      startViolationCountdown({
        type: "FLOATING_WINDOW",
        eventType: "FLOATING_WINDOW",
        label: "Floating window / focus lost",
        title: "Floating App or Window Overlay Blocked",
        message:
          "Close any floating/small window app and tap back inside the test window immediately.",
        seconds: 4,
        reasonCode: "FLOATING_WINDOW_DETECTED",
      });
    };

    const onWindowFocus = () => {
      if (lockdownTypeRef.current === "FLOATING_WINDOW" && !isSmallOrSplitWindow()) {
        clearLockdownOverlay();
      }
    };

    // 3. Split-Screen / Small Window -> Instant blackout + 5s countdown -> Auto-Submit
    let resizeDebounce = null;
    const checkWindowSize = () => {
      if (submittedRef.current || isCameraExempt()) return;
      if (isSmallOrSplitWindow()) {
        startViolationCountdown({
          type: "SPLIT_SCREEN",
          eventType: "SPLIT_SCREEN",
          label: "Split-screen / small window",
          title: "Split-Screen & Small Window Not Allowed",
          message:
            "Maximize Qurix to full screen right now. Small window or split-screen mode is disabled during tests.",
          seconds: 5,
          reasonCode: "SPLIT_SCREEN_OR_SMALL_WINDOW",
        });
      } else if (lockdownTypeRef.current === "SPLIT_SCREEN") {
        clearLockdownOverlay();
      }
    };

    const onResize = () => {
      clearTimeout(resizeDebounce);
      resizeDebounce = setTimeout(checkWindowSize, 150);
    };

    const initialSizeCheck = setTimeout(checkWindowSize, 400);

    // 4. Screenshot, Print, Copy & DevTools shortcuts
    const onKeyDownOrUp = (e) => {
      if (submittedRef.current) return;
      const violation = getBlockedExamShortcut(e);
      if (!violation) return;

      e.preventDefault();
      e.stopPropagation();

      if (violation === "SCREENSHOT") {
        flashPrivacyCurtain(2500);
        try {
          navigator.clipboard?.writeText?.("").catch(() => {});
        } catch {
          // Ignore clipboard permission errors
        }
        recordStrike("SCREENSHOT_ATTEMPT", "Screenshot attempt", {
          autoSubmitOnLimit: true,
        });
      } else if (violation === "DEVTOOLS") {
        flashPrivacyCurtain(1800);
        recordStrike("WINDOW_BLUR", "Developer tools shortcut", {
          autoSubmitOnLimit: true,
        });
      } else if (violation === "COPY_PRINT") {
        setProctoringBanner(
          "Copying, printing, or saving questions is disabled during tests."
        );
      }
    };

    const onContextMenu = (e) => {
      e.preventDefault();
    };

    const onCopyOrCut = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
    };

    const onDragStart = (e) => {
      e.preventDefault();
    };

    const unsubscribeCapacitor = subscribeCapacitorAppState(
      () => handleCallOrBackground(),
      () => {
        if (lockdownTypeRef.current === "FLOATING_WINDOW" && !isSmallOrSplitWindow()) {
          clearLockdownOverlay();
        }
      }
    );

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("blur", onWindowBlur);
    window.addEventListener("focus", onWindowFocus);
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    window.addEventListener("keydown", onKeyDownOrUp, true);
    window.addEventListener("keyup", onKeyDownOrUp, true);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onCopyOrCut);
    document.addEventListener("cut", onCopyOrCut);
    document.addEventListener("dragstart", onDragStart);

    return () => {
      clearTimeout(initialSizeCheck);
      clearTimeout(resizeDebounce);
      clearTimeout(curtainTimerRef.current);
      clearInterval(lockdownTimerRef.current);
      unsubscribeCapacitor();
      disableNativePrivacyScreen();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("blur", onWindowBlur);
      window.removeEventListener("focus", onWindowFocus);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      window.removeEventListener("keydown", onKeyDownOrUp, true);
      window.removeEventListener("keyup", onKeyDownOrUp, true);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onCopyOrCut);
      document.removeEventListener("cut", onCopyOrCut);
      document.removeEventListener("dragstart", onDragStart);
    };
  }, [attemptId, buildSafetyNetPayloads, handleSubmit, test]);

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
    if (!currentQuestion || isCurrentQuestionLocked) return;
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
    if (!currentQuestion || isCurrentQuestionLocked) return;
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
    if (isCurrentQuestionLocked) return;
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

  const watermarkLabel = `QURIX • ${user?.name || user?.email || "CANDIDATE"} • ${String(
    attemptId || ""
  ).slice(-6)}`;

  return (
    <>
      {/* Anti-Print Fallback Screen */}
      <div className="hidden min-h-screen items-center justify-center bg-slate-950 p-8 text-center text-white print:flex">
        <div className="max-w-md space-y-2">
          <p className="text-lg font-extrabold">Printing Disabled</p>
          <p className="text-sm text-slate-300">
            Screenshots, printing, and saving test screens are disabled under Qurix Exam Security.
          </p>
        </div>
      </div>

      {/* Subtle Anti-Leak Diagonal Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-20 select-none overflow-hidden opacity-[0.045] print:hidden"
      >
        <div className="grid h-full w-full -rotate-12 scale-125 grid-cols-2 gap-12 p-8 sm:grid-cols-3">
          {Array.from({ length: 12 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-center whitespace-nowrap text-xs font-black tracking-widest text-slate-900 dark:text-white"
            >
              {watermarkLabel}
            </div>
          ))}
        </div>
      </div>

      {/* Strict Privacy Blackout / Exam Lockdown Overlay */}
      {(privacyCurtain || lockdownOverlay) && (
        <div
          role="alertdialog"
          aria-modal="true"
          onClick={() => {
            if (
              lockdownOverlay?.type === "FLOATING_WINDOW" &&
              !lockdownOverlay.autoSubmitting &&
              !isSmallOrSplitWindow()
            ) {
              clearInterval(lockdownTimerRef.current);
              lockdownTypeRef.current = null;
              setLockdownOverlay(null);
              setPrivacyCurtain(false);
            }
          }}
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 p-6 text-center text-white select-none print:hidden"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-slate-900 p-6 shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-600/20 text-red-400">
              <AlertTriangleIcon className="h-8 w-8" />
            </div>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              {lockdownOverlay?.title || "Screen Protected"}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {lockdownOverlay?.message ||
                "Screenshots and screen capture are disabled during tests."}
            </p>

            {lockdownOverlay?.autoSubmitting ? (
              <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white">
                <span>Auto-submitting your test...</span>
              </div>
            ) : lockdownOverlay?.countdownSec > 0 ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2.5 text-sm font-extrabold text-amber-300">
                  Auto-submitting in {lockdownOverlay.countdownSec}s
                </div>
                {lockdownOverlay.type === "FLOATING_WINDOW" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!isSmallOrSplitWindow()) {
                        clearInterval(lockdownTimerRef.current);
                        lockdownTypeRef.current = null;
                        setLockdownOverlay(null);
                        setPrivacyCurtain(false);
                      }
                    }}
                    className="w-full rounded-xl bg-white px-4 py-2.5 text-sm font-extrabold text-slate-950 transition hover:bg-slate-200"
                  >
                    I Closed It — Return to Test
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}

      <div className="flex min-h-screen select-none flex-col text-fg print:hidden">
      {/* Sticky CBT Header */}
      <header className="q-exam-header animate-header-drop safe-top sticky top-0 z-30">
        <div className="mx-auto max-w-7xl px-3.5 py-2.5 sm:px-4">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(true)}
                aria-label="Leave test"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-line bg-surface text-fg shadow-[var(--shadow-pill)] hover:bg-surface-2"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <QurixLogoMark className="h-8 w-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-display text-sm font-extrabold tracking-tight text-fg sm:text-base">
                  {test.title}
                </h1>
                <p className="hidden whitespace-nowrap text-[11px] font-semibold text-fg-muted md:block">
                  {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
                </p>
              </div>
            </div>

            {/* Desktop status pills */}
            <div className="hidden shrink-0 items-center gap-2 md:flex">
              <div
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                  disqualified
                    ? "border-[1.5px] border-danger bg-danger-soft text-danger"
                    : strikes > 0
                      ? "border-[1.5px] border-warning bg-warning-soft text-warning"
                      : "border-[1.5px] border-line bg-surface text-fg"
                }`}
                title="3-Strike Proctoring Status"
              >
                <ShieldCheckIcon className="h-4 w-4 shrink-0" />
                <span>Strikes: {strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 q-timer text-sm font-extrabold ${
                  isTimerLow
                    ? "animate-timer-danger border-[1.5px] border-line bg-danger text-white"
                    : "border-[1.5px] border-line bg-surface text-fg shadow-[var(--shadow-pill)]"
                }`}
              >
                <ClockIcon className="h-4 w-4 shrink-0" />
                <span>{formatDuration(remainingSec)}</span>
              </div>

              {canFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="rounded-full border-[1.5px] border-line bg-surface px-3 py-1.5 text-xs font-bold text-fg shadow-[var(--shadow-pill)] hover:bg-surface-2"
                >
                  {isFullscreen ? "Exit FS" : "Fullscreen"}
                </button>
              )}

              <ThemeToggle />
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="min-h-10 shrink-0 rounded-full border-[1.5px] border-line bg-[var(--cta)] px-4 py-2 text-xs font-extrabold text-[var(--cta-fg)] shadow-[var(--shadow-pill)] transition-[transform,background-color] duration-150 hover:bg-[var(--cta-hover)] active:scale-95 sm:text-sm"
            >
              Submit
            </button>
          </div>

          {/* Mobile Status Strip */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--ink-divider)] pt-2 md:hidden">
            <span className="whitespace-nowrap text-[11px] font-bold text-fg-muted">
              {test.language || "EN"} • {questions.length} Qs • {test.totalMarks} Marks
            </span>

            <div className="flex shrink-0 items-center gap-1.5">
              <div
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-bold ${
                  disqualified
                    ? "border-[1.5px] border-danger bg-danger-soft text-danger"
                    : strikes > 0
                      ? "border-[1.5px] border-warning bg-warning-soft text-warning"
                      : "border-[1.5px] border-line bg-surface text-fg"
                }`}
              >
                <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{strikes}/3</span>
              </div>

              <div
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2.5 py-1 q-timer text-xs font-extrabold ${
                  isTimerLow
                    ? "animate-timer-danger border-[1.5px] border-line bg-danger text-white"
                    : "border-[1.5px] border-line bg-surface text-fg shadow-[var(--shadow-pill)]"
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
          <div className="border-t border-[var(--ink-divider)] bg-surface/60">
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
                        ? "border-[1.5px] border-line bg-[var(--pastel-gold)] text-fg shadow-[var(--shadow-pill)]"
                        : "border border-line/40 bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
                    }`}
                  >
                    {sec.title || sec.key}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Section Rules Banner (attemptLimit / sectionTimeLimitSec) */}
        {(currentSection?.attemptLimit || currentSection?.sectionTimeLimitSec) && (
          <div className="border-t border-[var(--ink-divider)] bg-surface/70 px-3.5 py-1.5 text-xs text-fg sm:px-4">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3">
              <span className="font-bold text-fg">
                {currentSection.title || currentSection.key} Rules:
              </span>
              {currentSection.attemptLimit ? (
                <span
                  className={`rounded-md px-2 py-0.5 font-bold ${
                    currentSectionAnsweredCount >= currentSection.attemptLimit
                      ? "border border-warning/50 bg-warning-soft text-warning"
                      : "border border-line/30 bg-surface text-fg"
                  }`}
                >
                  Attempt limit: {currentSectionAnsweredCount} / {currentSection.attemptLimit}
                </span>
              ) : null}
              {currentSection.sectionTimeLimitSec ? (
                <span className="rounded-md border border-line/30 bg-surface px-2 py-0.5 font-bold text-fg">
                  Section time limit: {formatDuration(currentSection.sectionTimeLimitSec)}
                </span>
              ) : null}
            </div>
          </div>
        )}

        {/* Answered-progress rail */}
        <div className="q-progress-track" aria-hidden="true">
          <div
            className="q-progress-fill"
            style={{
              transform: `scaleX(${questions.length ? stats.answered / questions.length : 0})`,
            }}
          />
        </div>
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
              <p className="text-xs font-extrabold tracking-wide text-info">
                Comprehension Passage{" "}
                {currentPassage.title ? `— ${currentPassage.title}` : ""}
              </p>
              <div className="q-rich mt-2 text-[15px] leading-relaxed text-fg">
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
            className="q-card animate-q-card p-4 pt-5 sm:p-6 sm:pt-7"
          >
            {/* Question Meta Bar + Outbox Sync Pill */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3.5">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="rounded-full border-[1.25px] border-line bg-[var(--cta)] px-3 py-1 text-xs font-extrabold text-[var(--cta-fg)] shadow-[var(--shadow-pill)]">
                  Q {activeIndex + 1} / {questions.length}
                </span>
                <Badge tone="neutral">{currentQuestion.type.replace(/_/g, " ")}</Badge>
                {isPyqSource(currentQuestion.sourceSnapshot || currentQuestion.source) && (
                  <span className="rounded-full border border-purple-300/60 bg-purple-500/15 px-2.5 py-0.5 text-xs font-extrabold text-purple-700 dark:text-purple-200">
                    {formatPyqBadgeText(currentQuestion.sourceSnapshot || currentQuestion.source)}
                  </span>
                )}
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
                    <Badge tone="success"><CheckIcon className="h-3 w-3" /><span>Saved</span></Badge>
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
              <div className="q-stem q-rich">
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
            {isCurrentQuestionLocked && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900">
                {isCurrentSectionTimeExpired
                  ? `Section "${currentSection?.title || currentSection?.key}" time has expired — this section is locked.`
                  : `Attempt limit (${currentSectionAnsweredCount}/${currentSection?.attemptLimit}) reached for this section. Clear another answer in this section first.`}
              </div>
            )}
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
                      disabled={isCurrentQuestionLocked}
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
                      disabled={isCurrentQuestionLocked}
                      placeholder="Write your step-by-step board answer here..."
                      className="mt-1.5 w-full rounded-xl border border-border-strong bg-surface p-3.5 text-[15px] font-semibold leading-relaxed text-fg focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/25"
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
                  <p className="text-xs font-bold text-fg-subtle">
                    {currentQuestion.type === "MULTIPLE_CORRECT"
                      ? "Select one or more options"
                      : "Select the correct option"}
                  </p>
                  {(currentQuestion.optionsSnapshot || []).map((opt, optIdx) => {
                    const selected = currentResp.selectedOptions.includes(opt.key);
                    return (
                      <div
                        key={opt.key}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        aria-disabled={isCurrentQuestionLocked}
                        onClick={() => handleOptionClick(opt.key)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handleOptionClick(opt.key);
                          }
                        }}
                        style={{ "--i": optIdx }}
                        className="q-opt animate-opt"
                      >
                        <span className="q-opt-key">{opt.key}</span>
                        <div className="q-rich min-w-0 flex-1 space-y-2 pt-0.5 text-[15px] leading-relaxed text-fg sm:text-base">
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
                        <span className="q-opt-check" aria-hidden="true" />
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
                    variant="success"
                    className="w-full sm:w-auto"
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
          <div className="q-card sticky top-28 p-4 pt-5">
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
    </>
  );
}
