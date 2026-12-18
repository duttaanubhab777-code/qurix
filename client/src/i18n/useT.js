import { useCallback, useEffect } from "react";
import { EN } from "./en.js";
import { BN } from "./bn.js";
import { useAuth } from "../context/AuthContext.jsx";

const DICTS = { EN, BN };

export function translate(key, lang = "EN", vars = {}) {
  const code = String(lang || "EN").toUpperCase() === "BN" ? "BN" : "EN";
  const template = DICTS[code]?.[key] ?? DICTS.EN[key] ?? key;
  return String(template).replace(/\{(\w+)\}/g, (_, k) =>
    vars[k] !== undefined ? String(vars[k]) : `{${k}}`
  );
}

export function useT(overrideLanguage) {
  let ctxLang = "EN";
  try {
    const auth = useAuth();
    ctxLang = auth?.user?.preferences?.language || "EN";
  } catch {
    ctxLang = "EN";
  }

  const language = String(overrideLanguage || ctxLang || "EN").toUpperCase() === "BN" ? "BN" : "EN";

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language === "BN" ? "bn" : "en";
    }
  }, [language]);

  const t = useCallback(
    (key, vars) => translate(key, language, vars),
    [language]
  );

  return { t, language };
}
