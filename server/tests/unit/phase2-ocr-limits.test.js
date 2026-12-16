import { describe, it, expect, vi } from "vitest";

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 30,
      getPage: async (p) => ({
        getTextContent: async () => ({
          items: [
            { str: `${p}. Sample question number ${p} for physics test?`, hasEOL: true },
            { str: "(A) Alpha (B) Beta (C) Gamma (D) Delta", hasEOL: true },
            { str: "Ans: A", hasEOL: true },
          ],
        }),
      }),
    }),
  }),
}));

import { extractTextFromUploadedFile } from "../../src/services/upload.service.js";

describe("Bug #16: OCR PDF page limit warning", () => {
  it("warns clearly when a PDF exceeds the 25-page limit instead of dropping pages silently", async () => {
    const result = await extractTextFromUploadedFile({
      originalname: "long-paper.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 fake"),
    });

    expect(result.totalPages).toBe(30);
    expect(result.pagesProcessed).toBe(25);
    expect(result.pagesTruncated).toBe(true);
    expect(result.warnings.some((w) => /30 pages.*25/i.test(w))).toBe(true);
  });
});
