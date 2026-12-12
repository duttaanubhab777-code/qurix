import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import {
  computeServerOffsetMs,
  computeRemainingSec,
  buildResponsePayload,
  getAttemptCacheKey,
  readSessionJson,
  writeSessionJson,
  clearAttemptSessionStorage,
} from "../pages/Test/attemptOutbox.js";
import { inferProfileIdForQuestion } from "../pages/Admin/questionProfiles.js";
import TestRunnerPage from "../pages/Test/TestRunnerPage.jsx";
import DashboardPage from "../pages/Dashboard/DashboardPage.jsx";
import { testApi } from "../services/test.api.js";
import { resultApi } from "../services/result.api.js";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: { _id: "u1", fullName: "Anubhab Student", role: "STUDENT", gamification: { totalPoints: 40, currentStreak: 3 } },
  }),
}));

describe("Phase 2 — Client Reliability, Recovery & Studio Tests (C1–C7, B8–B12)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it("C4 & C2: attemptOutbox computes server clock offset, remainingSec, payloads, and sessionStorage lifecycle", () => {
    const localNow = 1_700_000_000_000;
    // Server clock is 30s ahead of local clock
    const serverNow = new Date(localNow + 30_000).toISOString();
    const offset = computeServerOffsetMs(serverNow, localNow);
    expect(offset).toBe(30_000);

    // Attempt expires 120s after serverNow -> remainingSec must be 120 (not 150)
    const expiresAt = new Date(localNow + 150_000).toISOString();
    expect(computeRemainingSec(expiresAt, offset, localNow)).toBe(120);

    const payload = buildResponsePayload(
      { questionId: "q1", sectionKey: "PHY", type: "SINGLE_CORRECT" },
      { selectedOptions: ["A"], markedForReview: true, timeSpentSec: 12 },
      4
    );
    expect(payload).toMatchObject({
      questionId: "q1",
      sectionKey: "PHY",
      selectedOptions: ["A"],
      markedForReview: true,
      timeSpentSec: 12,
      seq: 4,
    });

    const key = getAttemptCacheKey("att_1");
    writeSessionJson(key, { test: { _id: "t1" } });
    expect(readSessionJson(key)).toEqual({ test: { _id: "t1" } });
    clearAttemptSessionStorage("att_1");
    expect(readSessionJson(key)).toBeNull();
  });

  it("B8: inferProfileIdForQuestion selects matching profile instead of defaulting to JEE Main", () => {
    const exams = [
      { _id: "ex_neet", code: "NEET_UG", name: "NEET UG" },
      { _id: "ex_wbjee", code: "WBJEE", name: "WBJEE" },
      { _id: "ex_jee_adv", code: "JEE_ADV", name: "JEE Advanced" },
    ];

    expect(inferProfileIdForQuestion({ domain: "NON_ACADEMIC", type: "SINGLE_CORRECT" }, exams)).toBe("NON_ACADEMIC");
    expect(inferProfileIdForQuestion({ domain: "ACADEMIC", academic: { term: "SEM_3" } }, exams)).toBe("WBCHSE_SEM_3");
    expect(inferProfileIdForQuestion({ domain: "ACADEMIC", academic: { examIds: ["ex_neet"] } }, exams)).toBe("NEET_UG");
    expect(inferProfileIdForQuestion({ domain: "ACADEMIC", academic: { examIds: ["ex_wbjee"] } }, exams)).toBe("WBJEE");
    expect(inferProfileIdForQuestion({ domain: "ACADEMIC", academic: { examIds: ["ex_jee_adv"] } }, exams)).toBe("JEE_ADV");
  });

  it("C1: TestRunnerPage recovers an active attempt on reload via GET /attempts/:id when router state is absent", async () => {
    const getSpy = vi.spyOn(testApi, "getAttemptById").mockResolvedValue({
      success: true,
      data: {
        serverNow: new Date().toISOString(),
        attempt: {
          _id: "att_reload_1",
          state: "IN_PROGRESS",
          expiresAt: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
          responses: [{ questionId: "q1", selectedOptions: ["B"], seq: 2, timeSpentSec: 15 }],
        },
        test: {
          _id: "test_1",
          title: "Recovered Physics Mock",
          durationSeconds: 1800,
          questionSnapshots: [
            {
              questionId: "q1",
              sectionKey: "PHY",
              type: "SINGLE_CORRECT",
              contentSnapshot: { text: "What is acceleration due to gravity?", assets: [] },
              optionsSnapshot: [
                { key: "A", content: { text: "8.9 m/s^2", assets: [] } },
                { key: "B", content: { text: "9.8 m/s^2", assets: [] } },
              ],
              marksSnapshot: { positive: 4, negative: 1 },
            },
          ],
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/tests/attempt/att_reload_1"]}>
        <Routes>
          <Route path="/tests/attempt/:attemptId" element={<TestRunnerPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith("att_reload_1");
      expect(screen.getByText(/Recovered Physics Mock/i)).toBeTruthy();
      expect(screen.getByText(/What is acceleration due to gravity/i)).toBeTruthy();
    });
  });

  it("C1 & B12: DashboardPage renders Resume Test card for active attempts", async () => {
    vi.spyOn(resultApi, "getOverview").mockResolvedValue({
      success: true,
      data: {
        summary: { totalTests: 5, averagePercentage: 78, averageAccuracy: 82, pendingManualReviews: 0 },
        recentResults: [],
      },
    });
    vi.spyOn(testApi, "listActiveAttempts").mockResolvedValue({
      success: true,
      data: {
        activeAttempts: [
          {
            attemptId: "att_live_1",
            testTitle: "WBJEE Full Mock #1",
            remainingSec: 1200,
            answeredCount: 12,
            totalQuestions: 50,
          },
        ],
      },
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/WBJEE Full Mock #1/i)).toBeTruthy();
      expect(screen.getByText(/Resume/i)).toBeTruthy();
    });
  });
});
