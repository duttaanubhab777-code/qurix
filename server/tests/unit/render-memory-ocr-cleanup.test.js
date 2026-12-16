import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createWorkerMock, terminateMock, recognizeMock } = vi.hoisted(() => {
  const terminate = vi.fn().mockResolvedValue(undefined);
  const recognize = vi.fn().mockResolvedValue({ data: { text: "Sample OCR text" } });
  const createWorker = vi.fn().mockResolvedValue({
    recognize,
    terminate,
  });
  return {
    createWorkerMock: createWorker,
    terminateMock: terminate,
    recognizeMock: recognize,
  };
});

vi.mock("tesseract.js", () => ({
  default: { createWorker: createWorkerMock },
  createWorker: createWorkerMock,
}));

import {
  extractImageOcrTextSafe,
  TESSERACT_IDLE_TTL_MS,
  terminateAllTesseractWorkers,
} from "../../src/services/upload.service.js";

describe("Tesseract worker idle termination for 512MB Render memory safety", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    createWorkerMock.mockClear();
    terminateMock.mockClear();
    recognizeMock.mockClear();
  });

  afterEach(async () => {
    await terminateAllTesseractWorkers();
    vi.useRealTimers();
  });

  it("reuses worker while active and terminates it after idle TTL to free RAM", async () => {
    const fakePng = Buffer.alloc(64, 1);

    const text1 = await extractImageOcrTextSafe(fakePng, { lang: "eng" });
    expect(text1).toBe("Sample OCR text");
    expect(createWorkerMock).toHaveBeenCalledTimes(1);
    expect(terminateMock).not.toHaveBeenCalled();

    // Second call within idle window reuses the same worker
    await vi.advanceTimersByTimeAsync(TESSERACT_IDLE_TTL_MS - 1000);
    const text2 = await extractImageOcrTextSafe(fakePng, { lang: "eng" });
    expect(text2).toBe("Sample OCR text");
    expect(createWorkerMock).toHaveBeenCalledTimes(1);
    expect(terminateMock).not.toHaveBeenCalled();

    // After idle TTL elapses with no activity, worker is terminated
    await vi.advanceTimersByTimeAsync(TESSERACT_IDLE_TTL_MS + 100);
    expect(terminateMock).toHaveBeenCalledTimes(1);

    // Next OCR call creates a fresh worker cleanly
    const text3 = await extractImageOcrTextSafe(fakePng, { lang: "eng" });
    expect(text3).toBe("Sample OCR text");
    expect(createWorkerMock).toHaveBeenCalledTimes(2);
  });
});
