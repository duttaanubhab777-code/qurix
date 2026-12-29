import { useCallback, useEffect, useMemo, useState } from "react";
import * as AuthModule from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { userApi } from "../services/user.api.js";
import { catalogueApi } from "../services/catalogue.api.js";
import {
  PERSONA_CONFIGS,
  derivePersona,
  derivePrimaryClass,
  deriveTermsForClasses,
} from "../constants/personas.js";

const STAFF_ROLES = new Set(["TEACHER", "ADMIN", "SUPER_ADMIN"]);

export function useStudentProfile(providedExams = null) {
  let auth = null;
  try {
    auth = typeof AuthModule.useOptionalAuth === "function" ? AuthModule.useOptionalAuth() : AuthModule.useAuth?.();
  } catch {
    auth = null;
  }
  const toast = useToast();
  const user = auth?.user || null;

  const [fetchedExams, setFetchedExams] = useState([]);
  const [optimisticPatch, setOptimisticPatch] = useState(null);

  useEffect(() => {
    if (Array.isArray(providedExams) || !user) return undefined;
    let active = true;
    catalogueApi
      .listExams({ active: true, limit: 100 })
      .then((res) => {
        if (!active) return;
        const list = res?.data?.exams || res?.data?.items || [];
        setFetchedExams(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [providedExams, user]);

  const allExams = Array.isArray(providedExams) ? providedExams : fetchedExams;

  const classLevels = useMemo(() => {
    const raw = optimisticPatch?.classLevels ?? user?.classLevels ?? [];
    return Array.isArray(raw) ? raw.map(String) : [];
  }, [optimisticPatch, user?.classLevels]);

  const primaryClass = useMemo(() => derivePrimaryClass(classLevels), [classLevels]);

  const targetExams = useMemo(() => {
    const rawIds = optimisticPatch?.targetExamIds ?? user?.targetExamIds ?? [];
    if (!Array.isArray(rawIds) || rawIds.length === 0) return [];

    const byId = new Map(allExams.map((e) => [String(e._id || e.id), e]));
    return rawIds
      .map((item) => {
        if (item && typeof item === "object" && (item._id || item.id)) {
          const full = byId.get(String(item._id || item.id));
          return full ? { ...item, ...full } : item;
        }
        return byId.get(String(item)) || { _id: String(item), name: "", code: "", category: "" };
      })
      .filter((e) => e && (e._id || e.id));
  }, [optimisticPatch, user?.targetExamIds, allExams]);

  const language = useMemo(() => {
    const raw =
      optimisticPatch?.preferences?.language ??
      user?.preferences?.language ??
      "EN";
    return String(raw).toUpperCase() === "BN" ? "BN" : "EN";
  }, [optimisticPatch, user?.preferences?.language]);

  const persona = useMemo(() => derivePersona(targetExams), [targetExams]);
  const personaConfig = PERSONA_CONFIGS[persona] || PERSONA_CONFIGS.JEE;
  const terms = useMemo(() => deriveTermsForClasses(classLevels), [classLevels]);

  const isOnboarded = useMemo(() => {
    if (!user) return true;
    if (STAFF_ROLES.has(user.role)) return true;
    if (optimisticPatch?.onboarding?.complete) return true;
    return Boolean(user.onboarding?.completedAt);
  }, [user, optimisticPatch]);

  // Apply persona accent + lang on <html>
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.persona = personaConfig.dataAttr || "jee";
    document.documentElement.lang = language === "BN" ? "bn" : "en";
  }, [personaConfig.dataAttr, language]);

  const setPreferences = useCallback(
    async (patch) => {
      const prevPatch = optimisticPatch;
      setOptimisticPatch((cur) => ({ ...(cur || {}), ...patch }));
      try {
        const res = await userApi.updateMe(patch);
        const updatedUser = res?.data?.user;
        if (updatedUser && auth?.updateUserLocal) {
          auth.updateUserLocal(updatedUser);
        } else if (auth?.refreshProfile) {
          await auth.refreshProfile();
        }
        setOptimisticPatch(null);
        return updatedUser;
      } catch (err) {
        setOptimisticPatch(prevPatch);
        const msg =
          err?.response?.data?.message ||
          err?.message ||
          "Could not save preferences";
        toast?.error?.(msg);
        throw err;
      }
    },
    [optimisticPatch, auth, toast]
  );

  const curriculumProfile = useMemo(() => {
    const raw = optimisticPatch?.curriculumProfile ?? user?.curriculumProfile ?? null;
    if (!raw) return null;
    return {
      board: raw.boardId && typeof raw.boardId === "object" ? raw.boardId : null,
      boardId: raw.boardId?._id || raw.boardId || null,
      gradeClass: raw.classId && typeof raw.classId === "object" ? raw.classId : null,
      classId: raw.classId?._id || raw.classId || null,
      academicSession:
        raw.academicSessionId && typeof raw.academicSessionId === "object"
          ? raw.academicSessionId
          : null,
      academicSessionId: raw.academicSessionId?._id || raw.academicSessionId || null,
      curriculumVersion:
        raw.curriculumVersionId && typeof raw.curriculumVersionId === "object"
          ? raw.curriculumVersionId
          : null,
      curriculumVersionId: raw.curriculumVersionId?._id || raw.curriculumVersionId || null,
    };
  }, [optimisticPatch?.curriculumProfile, user?.curriculumProfile]);

  return {
    classLevels,
    curriculumProfile,
    primaryClass,
    targetExams,
    allExams,
    language,
    persona,
    personaConfig,
    accent: personaConfig.accent,
    subjectOrder: personaConfig.subjectOrder,
    terms,
    isOnboarded,
    setPreferences,
  };
}
