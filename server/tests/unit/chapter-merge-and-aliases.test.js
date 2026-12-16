import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  createChapterSchema,
  updateChapterSchema,
  mergeChapterSchema,
} from "../../src/validators/chapter.validator.js";

const VALID_SUB_ID = "507f1f77bcf86cd799439011";
const VALID_SRC_ID = "507f1f77bcf86cd799439022";
const VALID_TGT_ID = "507f1f77bcf86cd799439033";

const mockChapterFindById = vi.fn();
const mockChapterFindOne = vi.fn();
const mockChapterCreate = vi.fn();
const mockChapterFindByIdAndDelete = vi.fn();
const mockSubjectExists = vi.fn();
const mockBlueprintFind = vi.fn();
const mockQuestionUpdateMany = vi.fn();
const mockPassageUpdateMany = vi.fn();
const mockTestUpdateMany = vi.fn();
const mockAuditLog = vi.fn();

vi.mock("../../src/models/chapter.model.js", () => ({
  Chapter: {
    findById: (...args) => mockChapterFindById(...args),
    findOne: (...args) => mockChapterFindOne(...args),
    create: (...args) => mockChapterCreate(...args),
    findByIdAndDelete: (...args) => mockChapterFindByIdAndDelete(...args),
    exists: vi.fn(),
    find: vi.fn(),
    countDocuments: vi.fn(),
  },
}));

vi.mock("../../src/models/subject.model.js", () => ({
  Subject: {
    exists: (...args) => mockSubjectExists(...args),
  },
}));

vi.mock("../../src/models/blueprint.model.js", () => ({
  Blueprint: {
    find: (...args) => mockBlueprintFind(...args),
    exists: vi.fn(),
  },
}));

vi.mock("../../src/models/question.model.js", () => ({
  AcademicQuestion: {
    updateMany: (...args) => mockQuestionUpdateMany(...args),
    exists: vi.fn(),
  },
}));

vi.mock("../../src/models/passage.model.js", () => ({
  Passage: {
    updateMany: (...args) => mockPassageUpdateMany(...args),
    exists: vi.fn(),
  },
}));

vi.mock("../../src/models/test.model.js", () => ({
  Test: {
    updateMany: (...args) => mockTestUpdateMany(...args),
  },
}));

vi.mock("../../src/utils/audit.js", () => ({
  recordAuditLog: (...args) => mockAuditLog(...args),
}));

import { createChapter, mergeChapters } from "../../src/services/chapter.service.js";

describe("Chapter aliases, blueprint linking, and merge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSubjectExists.mockResolvedValue(true);
    mockChapterFindOne.mockReturnValue({ lean: () => Promise.resolve(null) });
    mockAuditLog.mockResolvedValue(undefined);
  });

  it("validates createChapterSchema, updateChapterSchema, and mergeChapterSchema", () => {
    const created = createChapterSchema.parse({
      body: {
        subjectId: VALID_SUB_ID,
        title: "Units and Measurements",
        aliases: ["Units, Dimensions and Error Analysis"],
      },
    });
    expect(created.body.aliases).toEqual(["Units, Dimensions and Error Analysis"]);
    expect(created.body.linkToSubjectBlueprints).toBe(true);

    const updated = updateChapterSchema.parse({
      params: { id: VALID_SRC_ID },
      body: {
        aliases: ["Old Name"],
      },
    });
    expect(updated.body.aliases).toEqual(["Old Name"]);

    const merged = mergeChapterSchema.parse({
      params: { id: VALID_SRC_ID },
      body: { targetChapterId: VALID_TGT_ID },
    });
    expect(merged.body.targetChapterId).toBe(VALID_TGT_ID);
  });

  it("createChapter links new chapter only to Blueprint sections with non-empty chapterIds", async () => {
    mockChapterCreate.mockResolvedValue({
      _id: VALID_TGT_ID,
      subjectId: VALID_SUB_ID,
      title: "Thermal Properties of Matter",
      toObject() {
        return { _id: this._id, subjectId: this.subjectId, title: this.title };
      },
    });

    const bpSaveRestricted = vi.fn().mockResolvedValue(true);
    const bpSaveAll = vi.fn().mockResolvedValue(true);
    mockBlueprintFind.mockResolvedValue([
      {
        _id: "bp1",
        sections: [
          {
            subjectId: VALID_SUB_ID,
            selectionRules: { chapterIds: [VALID_SRC_ID] },
          },
        ],
        save: bpSaveRestricted,
      },
      {
        _id: "bp2",
        sections: [
          {
            subjectId: VALID_SUB_ID,
            selectionRules: { chapterIds: [] },
          },
        ],
        save: bpSaveAll,
      },
    ]);

    await createChapter(
      {
        subjectId: VALID_SUB_ID,
        title: "Thermal Properties of Matter",
        linkToSubjectBlueprints: true,
      },
      { actorId: "admin1" }
    );

    expect(bpSaveRestricted).toHaveBeenCalledTimes(1);
    expect(bpSaveAll).not.toHaveBeenCalled();
  });

  it("mergeChapters moves questions, passages, blueprints, tests, merges aliases/topics, and deletes source", async () => {
    const sourceDoc = {
      _id: VALID_SRC_ID,
      subjectId: VALID_SUB_ID,
      title: "Units, Dimensions and Error Analysis",
      aliases: ["Error Analysis"],
      topics: [{ title: "Vernier Callipers", slug: "vernier-callipers" }],
    };
    const targetSave = vi.fn().mockResolvedValue(true);
    const targetDoc = {
      _id: VALID_TGT_ID,
      subjectId: VALID_SUB_ID,
      title: "Units and Measurements",
      aliases: [],
      topics: [{ title: "SI Units", slug: "si-units" }],
      save: targetSave,
      toObject() {
        return {
          _id: this._id,
          subjectId: this.subjectId,
          title: this.title,
          aliases: this.aliases,
          topics: this.topics,
        };
      },
    };

    mockChapterFindById
      .mockResolvedValueOnce(sourceDoc)
      .mockResolvedValueOnce(targetDoc);

    mockQuestionUpdateMany.mockResolvedValue({ modifiedCount: 12 });
    mockPassageUpdateMany.mockResolvedValue({ modifiedCount: 1 });
    mockTestUpdateMany.mockResolvedValue({ modifiedCount: 2 });
    mockChapterFindByIdAndDelete.mockResolvedValue({ _id: VALID_SRC_ID });

    const bpSave = vi.fn().mockResolvedValue(true);
    mockBlueprintFind.mockResolvedValue([
      {
        _id: "bp-1",
        sections: [
          {
            subjectId: VALID_SUB_ID,
            selectionRules: {
              chapterIds: [VALID_SRC_ID, VALID_TGT_ID],
              chapterRules: {
                weightages: [
                  { chapterId: VALID_SRC_ID, weight: 2 },
                  { chapterId: VALID_TGT_ID, weight: 3 },
                ],
              },
            },
          },
        ],
        save: bpSave,
      },
    ]);

    const result = await mergeChapters(VALID_SRC_ID, VALID_TGT_ID, { actorId: "admin1" });

    expect(mockQuestionUpdateMany).toHaveBeenCalledWith(
      { chapterId: sourceDoc._id },
      { $set: { chapterId: targetDoc._id } }
    );
    expect(mockPassageUpdateMany).toHaveBeenCalledWith(
      { chapterId: sourceDoc._id },
      { $set: { chapterId: targetDoc._id } }
    );
    expect(mockTestUpdateMany).toHaveBeenCalledWith(
      { chapterIds: sourceDoc._id },
      { $addToSet: { chapterIds: targetDoc._id } }
    );
    expect(mockTestUpdateMany).toHaveBeenCalledWith(
      { chapterIds: sourceDoc._id },
      { $pull: { chapterIds: sourceDoc._id } }
    );
    expect(bpSave).toHaveBeenCalledTimes(1);
    expect(targetDoc.aliases).toContain("Units, Dimensions and Error Analysis");
    expect(targetDoc.aliases).toContain("Error Analysis");
    expect(targetDoc.topics.map((t) => t.slug)).toEqual(["si-units", "vernier-callipers"]);
    expect(targetSave).toHaveBeenCalledTimes(1);
    expect(mockChapterFindByIdAndDelete).toHaveBeenCalledWith(sourceDoc._id);
    expect(result.movedQuestions).toBe(12);
    expect(result.updatedBlueprints).toBe(1);
  });
});
