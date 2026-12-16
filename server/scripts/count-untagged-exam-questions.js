import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { env } from "../src/config/env.js";
import { Question } from "../src/models/question.model.js";
import { Subject } from "../src/models/subject.model.js";
import { QUESTION_DOMAINS, QUESTION_STATUSES } from "../src/constants/question.constants.js";

export const UNTAGGED_EXAM_FILTER = {
  $and: [
    {
      $or: [
        { "academic.examIds": { $exists: false } },
        { "academic.examIds": { $size: 0 } },
      ],
    },
    {
      $or: [
        { "source.examCode": { $exists: false } },
        { "source.examCode": null },
        { "source.examCode": "" },
      ],
    },
  ],
};

/**
 * Read-only audit: counts approved ACADEMIC questions that have neither
 * academic.examIds nor source.examCode, grouped by subject.
 */
export const countUntaggedExamQuestionsBySubject = async () => {
  const subjects = await Subject.find().select("name code").lean();
  const subjectMap = new Map(subjects.map((s) => [String(s._id), s]));

  const [totalBySubject, untaggedBySubject] = await Promise.all([
    Question.aggregate([
      { $match: { domain: QUESTION_DOMAINS.ACADEMIC, status: QUESTION_STATUSES.APPROVED } },
      { $group: { _id: "$subjectId", count: { $sum: 1 } } },
    ]),
    Question.aggregate([
      {
        $match: {
          domain: QUESTION_DOMAINS.ACADEMIC,
          status: QUESTION_STATUSES.APPROVED,
          ...UNTAGGED_EXAM_FILTER,
        },
      },
      { $group: { _id: "$subjectId", count: { $sum: 1 } } },
    ]),
  ]);

  const totalMap = new Map(totalBySubject.map((r) => [String(r._id || "unknown"), r.count]));
  const untaggedMap = new Map(untaggedBySubject.map((r) => [String(r._id || "unknown"), r.count]));

  const allSubjectIds = new Set([...totalMap.keys(), ...untaggedMap.keys()]);
  const bySubject = [];
  let totalUntagged = 0;

  for (const sid of allSubjectIds) {
    const untaggedCount = untaggedMap.get(sid) || 0;
    const totalApproved = totalMap.get(sid) || 0;
    if (untaggedCount === 0 && totalApproved === 0) continue;
    totalUntagged += untaggedCount;
    const subj = subjectMap.get(sid);
    bySubject.push({
      subjectId: sid,
      subjectName: subj?.name || "Unknown Subject",
      subjectCode: subj?.code || "",
      untaggedCount,
      totalApproved,
    });
  }

  bySubject.sort((a, b) => b.untaggedCount - a.untaggedCount || a.subjectName.localeCompare(b.subjectName));
  return { totalUntagged, bySubject };
};

const runCli = async () => {
  await mongoose.connect(env.MONGODB_URI);
  try {
    const result = await countUntaggedExamQuestionsBySubject();
    console.log("Read-only audit: Approved ACADEMIC questions without academic.examIds or source.examCode");
    console.log(`Total untagged: ${result.totalUntagged}`);
    for (const row of result.bySubject) {
      console.log(`- ${row.subjectName} (${row.subjectCode || "N/A"}): ${row.untaggedCount} untagged / ${row.totalApproved} approved`);
    }
  } finally {
    await mongoose.disconnect();
  }
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
