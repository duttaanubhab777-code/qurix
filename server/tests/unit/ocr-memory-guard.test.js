import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createWorkerMock, terminateMock, destroyMock, cleanupMock } = vi.hoisted(() => {
  const terminate = vi.fn().mockResolvedValue(undefined);
  const recognize = vi.fn().mockResolvedValue({ data: { text: "Sample OCR text" } });
  return {
    createWorkerMock: vi.fn().mockResolvedValue({ recognize, terminate }),
    terminateMock: terminate,
    destroyMock: vi.fn().mockResolvedValue(undefined),
    cleanupMock: vi.fn(),
  };
});

vi.mock("tesseract.js", () => ({
  default: { createWorker: createWorkerMock },
  createWorker: createWorkerMock,
}));

vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  getDocument: () => ({
    promise: Promise.resolve({
      numPages: 2,
      destroy: destroyMock,
      getPage: async (p) => ({
        cleanup: cleanupMock,
        getTextContent: async () => ({
          items: [{ str: `${p}. Sample question ${p}?`, hasEOL: true }],
        }),
      }),
    }),
  }),
}));

import {
  extractImageOcrTextSafe,
  extractTextFromUploadedFile,
  releaseIdleOcrMemory,
  terminateAllTesseractWorkers,
} from "../../src/services/upload.service.js";

describe("OCR memory guards for 512MB Render", () => {
  beforeEach(() => {
    createWorkerMock.mockClear();
    terminateMock.mockClear();
    destroyMock.mockClear();
    cleanupMock.mockClear();
  });

  afterEach(async () => {
    await terminateAllTesseractWorkers();
  });

  it("keeps only ONE Tesseract worker alive when the OCR language changes", async () => {
    const png = Buffer.alloc(64, 1);
    await extractImageOcrTextSafe(png, { lang: "eng" });
    expect(createWorkerMock).toHaveBeenCalledTimes(1);
    expect(terminateMock).not.toHaveBeenCalled();

    await extractImageOcrTextSafe(png, { lang: "ben" });
    expect(createWorkerMock).toHaveBeenCalledTimes(2);
    // the idle "eng" worker must be terminated before "ben" is created
    expect(terminateMock).toHaveBeenCalledTimes(1);
  });

  it("releaseIdleOcrMemory terminates idle workers immediately", async () => {
    await extractImageOcrTextSafe(Buffer.alloc(64, 1), { lang: "eng" });
    await releaseIdleOcrMemory();
    expect(terminateMock).toHaveBeenCalledTimes(1);
  });

  it("skips best-effort OCR for oversized images instead of decoding them", async () => {
    const huge = Buffer.alloc(9 * 1024 * 1024, 1);
    const text = await extractImageOcrTextSafe(huge, { lang: "eng" });
    expect(text).toBe("");
    expect(createWorkerMock).not.toHaveBeenCalled();
  });

  it("rejects oversized image uploads for OCR with a clear message", async () => {
    await expect(
      extractTextFromUploadedFile({
        originalname: "huge.jpg",
        mimetype: "image/jpeg",
        buffer: Buffer.alloc(9 * 1024 * 1024, 1),
      })
    ).rejects.toThrow(/too large for OCR/i);
  });

  it("destroys the pdf.js document and cleans pages after extraction", async () => {
    const result = await extractTextFromUploadedFile({
      originalname: "paper.pdf",
      mimetype: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 fake"),
    });
    expect(result.totalPages).toBe(2);
    expect(cleanupMock).toHaveBeenCalledTimes(2);
    expect(destroyMock).toHaveBeenCalledTimes(1);
  });
});
