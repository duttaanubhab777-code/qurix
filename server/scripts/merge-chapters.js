import "dotenv/config";
import mongoose from "mongoose";
import { Chapter } from "../src/models/chapter.model.js";
import { AcademicQuestion } from "../src/models/question.model.js";
import { mergeChapters } from "../src/services/chapter.service.js";

/**
 * Safely merge duplicate chapters (moving all Questions, Passages, Blueprints & Tests).
 *
 * Usage (from server/):
 *   node scripts/merge-chapters.js                          # dry-run auto-detect alias/title duplicates
 *   node scripts/merge-chapters.js --apply                  # execute detected merges
 *   node scripts/merge-chapters.js --list                   # list all chapters & question counts
 *   node scripts/merge-chapters.js --source <id> --target <id> --apply
 */

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const listAll = args.includes("--list");
const srcIdx = args.indexOf("--source");
const tgtIdx = args.indexOf("--target");
const explicitSource = srcIdx >= 0 ? args[srcIdx + 1] : "";
const explicitTarget = tgtIdx >= 0 ? args[tgtIdx + 1] : "";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is required in environment.");
  process.exit(1);
}

const norm = (s = "") => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "").trim();

// Known canonical -> alias pairs so merge-chapters works even before re-running subjects.seed.js
const KNOWN_ALIAS_MAP = new Map([
  ["unitsandmeasurements", ["unitsdimensionsanderroranalysis", "unitsanddimension", "unitsdimensions"]],
  ["basicmathematicsandlogarithm", ["basicmathematics", "basicmathamatics"]],
]);

const run = async () => {
  await mongoose.connect(uri);
  console.log(`Connected to MongoDB. Mode: ${apply ? "APPLY" : "DRY-RUN"}`);

  if (explicitSource && explicitTarget) {
    if (!apply) {
      console.log(`Would merge ${explicitSource} -> ${explicitTarget} (pass --apply to execute)`);
    } else {
      const res = await mergeChapters(explicitSource, explicitTarget);
      console.log("Merged:", res);
    }
    return;
  }

  const chapters = await Chapter.find({}).sort({ createdAt: 1 }).lean();
  const qCounts = new Map();
  const agg = await AcademicQuestion.aggregate([
    { $group: { _id: "$chapterId", count: { $sum: 1 } } },
  ]);
  for (const row of agg) {
    if (row._id) qCounts.set(String(row._id), row.count);
  }

  if (listAll) {
    console.log(`All chapters (${chapters.length}):`);
    for (const ch of chapters) {
      const cnt = qCounts.get(String(ch._id)) || 0;
      console.log(`  [${ch._id}] "${ch.title}" (questions: ${cnt})`);
    }
    return;
  }

  const bySubject = new Map();
  for (const ch of chapters) {
    const k = String(ch.subjectId);
    if (!bySubject.has(k)) bySubject.set(k, []);
    bySubject.get(k).push(ch);
  }

  const pairs = [];
  const seenSources = new Set();

  for (const list of bySubject.values()) {
    // 1. Alias matches (from DB ch.aliases OR KNOWN_ALIAS_MAP)
    for (const ch of list) {
      const canonKey = norm(ch.title);
      const aliasKeys = new Set([
        ...(ch.aliases || []).map(norm),
        ...(KNOWN_ALIAS_MAP.get(canonKey) || []),
      ]);
      if (aliasKeys.size === 0) continue;

      for (const other of list) {
        if (String(other._id) === String(ch._id)) continue;
        if (seenSources.has(String(other._id))) continue;
        if (aliasKeys.has(norm(other.title))) {
          pairs.push({ source: other, target: ch, reason: "alias" });
          seenSources.add(String(other._id));
        }
      }
    }

    // 2. Exact normalized title duplicates within the same subject
    const byNormTitle = new Map();
    for (const ch of list) {
      if (seenSources.has(String(ch._id))) continue;
      const nk = norm(ch.title);
      if (!byNormTitle.has(nk)) byNormTitle.set(nk, []);
      byNormTitle.get(nk).push(ch);
    }
    for (const group of byNormTitle.values()) {
      if (group.length < 2) continue;
      // Keep the one with the most questions (tie-breaker: oldest createdAt)
      group.sort((a, b) => (qCounts.get(String(b._id)) || 0) - (qCounts.get(String(a._id)) || 0));
      const target = group[0];
      for (let i = 1; i < group.length; i += 1) {
        const source = group[i];
        pairs.push({ source, target, reason: "same-title" });
        seenSources.add(String(source._id));
      }
    }
  }

  console.log(`Detected ${pairs.length} duplicate chapter pair(s):`);
  for (const { source, target, reason } of pairs) {
    const srcCount = qCounts.get(String(source._id)) || 0;
    const tgtCount = qCounts.get(String(target._id)) || 0;
    console.log(
      `  - [${reason}] "${source.title}" (${source._id}, ${srcCount} Qs) -> "${target.title}" (${target._id}, ${tgtCount} Qs)`
    );
    if (apply) {
      const res = await mergeChapters(source._id, target._id);
      console.log("    Merged:", {
        movedQuestions: res.movedQuestions,
        movedPassages: res.movedPassages,
        updatedBlueprints: res.updatedBlueprints,
        updatedTests: res.updatedTests,
      });
    }
  }

  if (pairs.length === 0) {
    console.log("Tip: Run `node scripts/merge-chapters.js --list` to inspect all chapters & question counts,");
    console.log("     or merge any two manually with `--source <id> --target <id> --apply`.");
  }
};

try {
  await run();
} finally {
  await mongoose.disconnect();
}
