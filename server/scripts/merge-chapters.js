import "dotenv/config";
import mongoose from "mongoose";
import { Chapter } from "../src/models/chapter.model.js";
import { mergeChapters } from "../src/services/chapter.service.js";

/**
 * Safely merge duplicate chapters (moving all Questions, Passages, Blueprints & Tests).
 *
 * Usage (from server/):
 *   node scripts/merge-chapters.js                          # dry-run auto-detect alias/title duplicates
 *   node scripts/merge-chapters.js --apply                  # execute detected merges
 *   node scripts/merge-chapters.js --source <id> --target <id> --apply
 */

const args = process.argv.slice(2);
const apply = args.includes("--apply");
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
  const bySubject = new Map();
  for (const ch of chapters) {
    const k = String(ch.subjectId);
    if (!bySubject.has(k)) bySubject.set(k, []);
    bySubject.get(k).push(ch);
  }

  const pairs = [];
  for (const list of bySubject.values()) {
    for (const ch of list) {
      const aliasKeys = new Set((ch.aliases || []).map(norm));
      if (aliasKeys.size === 0) continue;
      for (const other of list) {
        if (String(other._id) === String(ch._id)) continue;
        if (aliasKeys.has(norm(other.title))) {
          pairs.push({ source: other, target: ch });
        }
      }
    }
  }

  console.log(`Detected ${pairs.length} duplicate chapter pair(s):`);
  for (const { source, target } of pairs) {
    console.log(`  - "${source.title}" (${source._id}) -> "${target.title}" (${target._id})`);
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
};

try {
  await run();
} finally {
  await mongoose.disconnect();
}
