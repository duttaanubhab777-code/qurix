#!/usr/bin/env node
/**
 * Recomputes contentHash for all Question documents using the updated
 * computeQuestionContentHash() algorithm.
 *
 * Defaults to --dry-run (reads only, never writes). Pass --apply to persist.
 *
 * Usage:
 *   node server/scripts/recompute-content-hash.js           # dry-run (default)
 *   node server/scripts/recompute-content-hash.js --dry-run # dry-run
 *   node server/scripts/recompute-content-hash.js --apply   # apply updates
 */
import "dotenv/config";
import mongoose from "mongoose";
import { Question } from "../src/models/question.model.js";
import { computeQuestionContentHash } from "../src/utils/question-rules.js";

const args = new Set(process.argv.slice(2));
const applyChanges = args.has("--apply") && !args.has("--dry-run");

const main = async () => {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    console.error("MONGODB_URI is required in environment.");
    process.exit(1);
  }

  await mongoose.connect(mongoUri);
  console.log(
    `Connected to MongoDB. Mode: ${applyChanges ? "APPLY (writing updates)" : "DRY-RUN (no writes)"}`
  );

  const cursor = Question.find({})
    .select("_id domain type language content options contentHash")
    .lean()
    .cursor();

  let scanned = 0;
  let changed = 0;
  let updated = 0;
  const seenKeyToId = new Map();
  const collisions = [];

  for await (const q of cursor) {
    scanned += 1;
    const nextHash = computeQuestionContentHash({
      domain: q.domain,
      type: q.type,
      language: q.language,
      content: q.content,
      options: q.options,
    });

    const uniqueKey = `${q.domain}|${q.language}|${nextHash}`;
    if (seenKeyToId.has(uniqueKey)) {
      collisions.push({
        existingId: seenKeyToId.get(uniqueKey),
        duplicateId: q._id.toString(),
        contentHash: nextHash,
      });
    } else {
      seenKeyToId.set(uniqueKey, q._id.toString());
    }

    if (q.contentHash !== nextHash) {
      changed += 1;
      if (applyChanges) {
        await Question.updateOne({ _id: q._id }, { $set: { contentHash: nextHash } });
        updated += 1;
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: applyChanges ? "apply" : "dry-run",
        scanned,
        changed,
        updated,
        collisionsCount: collisions.length,
        collisions: collisions.slice(0, 20),
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
};

main().catch((err) => {
  console.error("Failed to recompute contentHash:", err);
  process.exit(1);
});
