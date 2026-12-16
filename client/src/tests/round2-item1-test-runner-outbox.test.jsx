import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import TestRunnerPage from "../pages/Test/TestRunnerPage.jsx";
import { testApi } from "../services/test.api.js";
import { getAttemptOutboxKey, writeSessionJson, readSessionJson } from "../pages/Test/attemptOutbox.js";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { _id: "u1", fullName: "Student User", role: "STUDENT" },
  }),
}));

const makeAttemptState = (overrides = {}) => ({
  success: true,
  data: {
    serverNow: new Date().toISOString(),
    attempt: {
      _id: "att_r2_1",
      state: "IN_PROGRESS",
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      sectionStartedAt: {},
      responses: [
        { questionId: "q1", sectionKey: "PHY", selectedOptions: ["A"], seq: 1, timeSpentSec: 10 },
      ],
      ...(overrides.attempt || {}),
    },
    test: {
      _id: "test_r2_1",
      title: "Section Rules Test",
      durationSeconds: 1800,
      sections: [
        { key: "PHY", title: "Physics", attemptLimit: 1, sectionTimeLimitSec: 600 },
        { key: "CHEM", title: "Chemistry", attemptLimit: 0, sectionTimeLimitSec: 0 },
      ],
      questionSnapshots: [
        {
          questionId: "q1",
          sectionKey: "PHY",
          type: "SINGLE_CORRECT",
          contentSnapshot: { text: "Physics Q1", assets: [] },
          optionsSnapshot: [
            { key: "A", content: { text: "Opt A1", assets: [] } },
            { key: "B", content: { text: "Opt B1", assets: [] } },
          ],
        },
        {
          questionId: "q2",
          sectionKey: "PHY",
          type: "SINGLE_CORRECT",
          contentSnapshot: { text: "Physics Q2", assets: [] },
          optionsSnapshot: [
            { key: "A", content: { text: "Opt A2", assets: [] } },
            { key: "B", content: { text: "Opt B2", assets: [] } },
          ],
        },
        {
          questionId: "q3",
          sectionKey: "CHEM",
          type: "SINGLE_CORRECT",
          contentSnapshot: { text: "Chem Q3", assets: [] },
          optionsSnapshot: [
            { key: "A", content: { text: "Opt A3", assets: [] } },
            { key: "B", content: { text: "Opt B3", assets: [] } },
          ],
        },
      ],
      ...(overrides.test || {}),
    },
  },
});

describe("Round 2 Item 1 — TestRunnerPage outbox rejection, attemptLimit, & section timer", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("drops permanently rejected outbox entry, restores server state, and notifies student without infinite retry", async () => {
    // Seed outbox with q2 (rejected) and q3 (valid)
    writeSessionJson(getAttemptOutboxKey("att_r2_1"), {
      q2: { questionId: "q2", sectionKey: "PHY", selectedOptions: ["A"], seq: 2, timeSpentSec: 5 },
      q3: { questionId: "q3", sectionKey: "CHEM", selectedOptions: ["B"], seq: 3, timeSpentSec: 5 },
    });

    vi.spyOn(testApi, "getAttemptById").mockResolvedValue(makeAttemptState());
    vi.spyOn(testApi, "startSection").mockResolvedValue({
      success: true,
      data: { sectionStartedAt: { PHY: new Date().toISOString() }, serverNow: new Date().toISOString() },
    });
    const bulkSpy = vi.spyOn(testApi, "saveBulkResponses").mockResolvedValue({
      success: true,
      data: {
        savedCount: 1,
        staleCount: 0,
        rejectedCount: 1,
        rejected: [
          {
            questionId: "q2",
            seq: 2,
            reason: 'Section "PHY" allows at most 1 attempted question(s). Clear another answer in this section first.',
          },
        ],
        serverNow: new Date().toISOString(),
      },
    });

    render(
      <MemoryRouter initialEntries={["/test/att_r2_1"]}>
        <Routes>
          <Route path="/test/:attemptId" element={<TestRunnerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Physics Q1")).toBeTruthy();
    });
    window.dispatchEvent(new Event("online"));

    await waitFor(() => {
      expect(bulkSpy).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(screen.getByText(/allows at most 1 attempted question/i)).toBeTruthy();
    });

    // Outbox must now be empty (rejected q2 removed, saved q3 removed)
    const remainingOutbox = readSessionJson(getAttemptOutboxKey("att_r2_1")) || {};
    expect(Object.keys(remainingOutbox)).toHaveLength(0);
  });

  it("blocks answering beyond attemptLimit and calls startSection on entering a timed section", async () => {
    vi.spyOn(testApi, "getAttemptById").mockResolvedValue(makeAttemptState());
    const startSecSpy = vi.spyOn(testApi, "startSection").mockResolvedValue({
      success: true,
      data: { sectionStartedAt: { PHY: new Date().toISOString() }, serverNow: new Date().toISOString() },
    });

    render(
      <MemoryRouter initialEntries={["/test/att_r2_1"]}>
        <Routes>
          <Route path="/test/:attemptId" element={<TestRunnerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("Physics Q1")).toBeTruthy();
      expect(startSecSpy).toHaveBeenCalledWith("att_r2_1", "PHY");
    });

    // Navigate to Q2 in PHY (where q1 is already answered and attemptLimit = 1)
    fireEvent.click(screen.getByRole("button", { name: /Save & Next/i }));

    await waitFor(() => {
      expect(screen.getByText("Physics Q2")).toBeTruthy();
    });

    // Option buttons on Q2 should be disabled because attemptLimit (1/1) is already reached in PHY
    const optABtn = screen.getByRole("button", { name: /Opt A2/i });
    expect(optABtn.getAttribute("aria-disabled")).toBe("true");
  });
});
