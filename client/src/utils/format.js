export const formatDuration = (totalSeconds = 0) => {
    const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;

    if (hrs > 0) {
        return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
    }
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
};

export const formatDateIST = dateInput => {
    if (!dateInput) return "-";
    return new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    }).format(new Date(dateInput));
};

export const getErrorMessage = (err, fallback = "Something went wrong") => {
    const data = err?.response?.data;
    if (data?.errors?.length > 0) {
        return data.errors.map(e => e.message || e.field).join(" • ");
    }
    return data?.message || err?.message || fallback;
};

const SLUG_ACRONYMS = new Set([
    "jee", "neet", "wbjee", "ncert", "dna", "rna", "atp", "ph", "ac", "dc", "lcm", "hcf", "gp", "ap", "hp",
    "ii", "iii", "iv", "vi", "vii", "viii", "ix", "xi", "xii", "cbse", "icse", "wbchse", "co2", "h2o",
]);
const SLUG_MINOR_WORDS = new Set(["and", "of", "the", "in", "to", "for", "vs", "on", "a", "an", "or", "with"]);

/**
 * "number-system-algebraic-identities" -> "Number System Algebraic Identities".
 * Works for slugs, snake_case and camelCase; keeps known acronyms upper-case.
 */
export const prettifySlug = (value = "") => {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    const words = raw
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[-_]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .split(" ");
    return words
        .map((w, i) => {
            const lower = w.toLowerCase();
            if (SLUG_ACRONYMS.has(lower)) return lower.toUpperCase();
            if (i > 0 && SLUG_MINOR_WORDS.has(lower)) return lower;
            return lower.charAt(0).toUpperCase() + lower.slice(1);
        })
        .join(" ");
};
