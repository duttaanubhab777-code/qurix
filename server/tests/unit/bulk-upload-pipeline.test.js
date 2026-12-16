import { describe, it, expect, vi, beforeEach } from "vitest";
import { parseCandidateQuestionsFromText } from "../../src/utils/question-parser.js";

const mockGetDocument = vi.fn();

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  getDocument: mockGetDocument,
}));

describe("Bulk Upload Pipeline — Middleware, PDF extraction & Parser", () => {
  beforeEach(() => {
    mockGetDocument.mockReset();
  });

  it("accepts application/x-pdf and application/octet-stream with .pdf extension in OCR upload filter", async () => {
    const { isAcceptedOcrFile } = await import("../../src/middleware/upload.middleware.js");
    expect(isAcceptedOcrFile({ mimetype: "application/pdf", originalname: "paper.pdf" })).toBe(true);
    expect(isAcceptedOcrFile({ mimetype: "application/x-pdf", originalname: "paper.pdf" })).toBe(true);
    expect(isAcceptedOcrFile({ mimetype: "application/octet-stream", originalname: "paper.pdf" })).toBe(true);
    expect(isAcceptedOcrFile({ mimetype: "image/jpg", originalname: "scan.jpg" })).toBe(true);
    expect(isAcceptedOcrFile({ mimetype: "application/octet-stream", originalname: "script.exe" })).toBe(false);
  });

  it("flags watermark-only PDFs as scannedPdfDetected with actionable warning even when raw text >= 30 chars", async () => {
    mockGetDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getTextContent: async () => ({
            items: [
              { str: "Master NCERT with PW Books APP JEE", transform: [1, 0, 0, 1, 10, 700], hasEOL: true },
              { str: "Physics Wallah", transform: [1, 0, 0, 1, 10, 680], hasEOL: true },
              { str: "Page 1 of 10", transform: [1, 0, 0, 1, 10, 40], hasEOL: true },
            ],
          }),
        }),
      }),
    });

    const { extractTextFromUploadedFile } = await import("../../src/services/upload.service.js");
    const res = await extractTextFromUploadedFile(
      {
        originalname: "scanned-pw.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n..."),
      },
      { lang: "eng" }
    );

    expect(res.candidateCount).toBe(0);
    expect(res.scannedPdfDetected).toBe(true);
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.warnings[0]).toMatch(/scanned image|embedded text layer/i);
  });

  it("keeps PDF superscripts/subscripts with 5pt vertical offset on the same line", async () => {
    mockGetDocument.mockReturnValue({
      promise: Promise.resolve({
        numPages: 1,
        getPage: async () => ({
          getTextContent: async () => ({
            items: [
              { str: "1. Dimension of pressure is", transform: [1, 0, 0, 1, 10, 700], hasEOL: false },
              { str: "M L", transform: [1, 0, 0, 1, 150, 700], hasEOL: false },
              { str: "-1", transform: [1, 0, 0, 1, 175, 705], hasEOL: false },
              { str: "T", transform: [1, 0, 0, 1, 190, 700], hasEOL: false },
              { str: "-2", transform: [1, 0, 0, 1, 200, 705], hasEOL: true },
              { str: "(A) True (B) False", transform: [1, 0, 0, 1, 10, 670], hasEOL: true },
            ],
          }),
        }),
      }),
    });

    const { extractTextFromUploadedFile } = await import("../../src/services/upload.service.js");
    const res = await extractTextFromUploadedFile(
      {
        originalname: "physics.pdf",
        mimetype: "application/pdf",
        buffer: Buffer.from("%PDF-1.4\n..."),
      },
      { lang: "eng" }
    );

    expect(res.candidateCount).toBe(1);
    expect(res.candidates[0].stem).toContain("M L^{-1} T^{-2}");
  });

  it("splits questions when Q1. or 1. appears on its own line before the stem", () => {
    const raw = [
      "Q1.",
      "What is the SI unit of force?",
      "(A) Joule (B) Newton (C) Watt (D) Pascal",
      "Q2.",
      "What is the SI unit of energy?",
      "(A) Joule (B) Newton (C) Watt (D) Pascal",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].stem).toContain("SI unit of force");
    expect(parsed[1].stem).toContain("SI unit of energy");
  });

  it("ignores trailing Answer Key block when splitting questions and maps its answers onto Q1..Qn", () => {
    const raw = [
      "JEE",
      "Q1 Given below are two statements:",
      "(A) Statement I is false",
      "(B) Statement I is true",
      "(C) Both false",
      "(D) Both true",
      "Q2 The maximum percentage error is:",
      "(A) 5 (B) 8 (C) 4 (D) 7",
      "Q3 The value of a - b + c is ____",
      "Answer Key",
      "Q1 (B)",
      "Q2 (A)",
      "Q3 3",
      "Q4 (C)",
      "Q5 (B)",
    ].join("\n");

    const parsed = parseCandidateQuestionsFromText(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed[0].number).toBe(1);
    expect(parsed[0].correctOptions).toEqual(["B"]);
    expect(parsed[1].number).toBe(2);
    expect(parsed[1].correctOptions).toEqual(["A"]);
    expect(parsed[2].number).toBe(3);
    expect(parsed[2].numericValue).toBe(3);
  });
});
