/**
 * Single source of truth for domain-specific user-facing labels (Academic vs Fun).
 * Edit labels here to rename "Subject / Chapter" or "Arena / Spotlight" app-wide.
 */
export const DOMAIN_LABELS = Object.freeze({
  ACADEMIC: {
    EN: {
      l1: "Subject",
      l1Plural: "Subjects",
      l2: "Chapter",
      l2Plural: "Chapters",
      l3: "Topic",
      l3Plural: "Topics",
      modeTitle: "Academic",
      unsorted: "Untagged",
    },
    BN: {
      l1: "বিষয়",
      l1Plural: "বিষয়সমূহ",
      l2: "অধ্যায়",
      l2Plural: "অধ্যায়সমূহ",
      l3: "টপিক",
      l3Plural: "টপিকসমূহ",
      modeTitle: "একাডেমিক",
      unsorted: "অবিন্যস্ত",
    },
  },
  NON_ACADEMIC: {
    EN: {
      l1: "Arena",
      l1Plural: "Arenas",
      l2: "Spotlight",
      l2Plural: "Spotlights",
      l3: "Spotlight",
      l3Plural: "Spotlights",
      modeTitle: "Fun Arena",
      unsorted: "Unsorted",
    },
    BN: {
      l1: "অ্যারেনা",
      l1Plural: "অ্যারেনাসমূহ",
      l2: "স্পটলাইট",
      l2Plural: "স্পটলাইটসমূহ",
      l3: "স্পটলাইট",
      l3Plural: "স্পটলাইটসমূহ",
      modeTitle: "ফান অ্যারেনা",
      unsorted: "সব প্রশ্ন",
    },
  },
});

export function getLabels(domain = "ACADEMIC", language = "EN") {
  const domKey = domain === "NON_ACADEMIC" ? "NON_ACADEMIC" : "ACADEMIC";
  const langKey = String(language || "EN").toUpperCase() === "BN" ? "BN" : "EN";
  return DOMAIN_LABELS[domKey][langKey];
}

export function useLabels(domain = "ACADEMIC", language = "EN") {
  return getLabels(domain, language);
}
