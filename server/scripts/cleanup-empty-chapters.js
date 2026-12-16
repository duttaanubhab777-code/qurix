import "dotenv/config";
import mongoose from "mongoose";
import { Chapter } from "../src/models/chapter.model.js";
import { Subject } from "../src/models/subject.model.js";
import { AcademicQuestion } from "../src/models/question.model.js";
import { Passage } from "../src/models/passage.model.js";
import { Blueprint } from "../src/models/blueprint.model.js";

/**
 * Inspect chapters (optionally filtered by --search) with exact question, passage,
 * and blueprint reference counts, and optionally delete ONLY truly empty chapters
 * when both --search and --delete-empty are passed.
 *
 * Usage (from server/):
 *   node scripts/cleanup-empty-chapters.js --search "basic"
 *   node scripts/cleanup-empty-chapters.js --search "basic" --delete-empty
 */

const args = process.argv.slice(2);
const deleteEmpty = args.includes("--delete-empty");
const searchIdx = args.indexOf("--search");
const searchTerm = searchIdx >= 0 ? (args[searchIdx + 1] || "").trim() : "";

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("MONGODB_URI is required in environment.");
  process.exit(1);
}

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const run = async () => {
  await mongoose.connect(uri);
  console.log(
    `Connected to MongoDB. Mode: ${deleteEmpty ? "DELETE-EMPTY" : "DRY-RUN (read-only)"}`
  );

  const filter = {};
  if (searchTerm) {
    const regex = new RegExp(escapeRegex(searchTerm), "i");
    filter.$or = [{ title: regex }, { slug: regex }];
  }

  const chapters = await Chapter.find(filter)
    .populate("subjectId", "name code")
    .sort({ title: 1, createdAt: 1 })
    .lean();

  const report = [];
  const deleted = [];

  for (const ch of chapters) {
    const [statusCounts, passageCount, blueprintCount] = await Promise.all([
      AcademicQuestion.aggregate([
        { $match: { chapterId: ch._id } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Passage.countDocuments({ chapterId: ch._id }),
      Blueprint.countDocuments({
        $or: [
          { "sections.selectionRules.chapterIds": ch._id },
          { "sections.selectionRules.chapterRules.weightages.chapterId": ch._id },
        ],
      }),
    ]);

    const byStatus = {};
    let totalQuestions = 0;
    for (const row of statusCounts) {
      byStatus[row._id || "UNKNOWN"] = row.count;
      totalQuestions += row.count;
    }

    const isEmpty = totalQuestions === 0 && passageCount === 0 && blueprintCount === 0;

    const entry = {
      id: ch._id.toString(),
      title: ch.title,
      slug: ch.slug,
      subject: ch.subjectId?.name || String(ch.subjectId || ""),
      totalQuestions,
      questionsByStatus: byStatus,
      passageCount,
      blueprintCount,
      canSafeDelete: isEmpty,
    };
    report.push(entry);

    if (deleteEmpty && searchTerm && isEmpty) {
      await Chapter.deleteOne({ _id: ch._id });
      deleted.push({ id: entry.id, title: entry.title, slug: entry.slug });
    }
  }

  if (deleteEmpty && !searchTerm) {
    console.warn("Refusing --delete-empty without --search filter for safety.");
  }

  console.log(
    JSON.stringify(
      {
        mode: deleteEmpty && searchTerm ? "delete-empty" : "dry-run",
        search: searchTerm || "(all)",
        matchedChapters: report.length,
        deletedCount: deleted.length,
        deleted,
        chapters: report,
      },
      null,
      2
    )
  );

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error(err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
