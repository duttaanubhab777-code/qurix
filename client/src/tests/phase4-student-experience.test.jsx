import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "../context/ThemeContext.jsx";
import { ToastProvider } from "../context/ToastContext.jsx";

// Mock APIs
vi.mock("../services/result.api.js", () => ({
  resultApi: {
    getOverview: vi.fn(),
    getLeaderboard: vi.fn(),
    listMine: vi.fn(),
    getById: vi.fn(),
  },
}));

vi.mock("../services/test.api.js", () => ({
  testApi: {
    listActiveAttempts: vi.fn(),
    listBlueprints: vi.fn(),
    generateAuto: vi.fn(),
    startAttempt: vi.fn(),
    getAttemptById: vi.fn(),
    saveResponse: vi.fn(),
    saveBulkResponses: vi.fn(),
    submitAttempt: vi.fn(),
    recordProctoring: vi.fn(),
  },
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listSubjects: vi.fn(),
    listExams: vi.fn(),
    listChapters: vi.fn(),
  },
}));

vi.mock("../services/user.api.js", () => ({
  userApi: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
  },
}));

vi.mock("../services/auth.api.js", () => ({
  authApi: {
    listSessions: vi.fn(),
    logoutAll: vi.fn(),
  },
}));

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: {
      _id: "u1",
      fullName: "Anubhab Dutta",
      username: "anubhab",
      email: "anubhab@example.com",
      role: "STUDENT",
      gamification: { level: 3, currentStreak: 5, totalPoints: 420 },
      preferences: { language: "EN", theme: "system", motion: "auto" },
    },
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

import { resultApi } from "../services/result.api.js";
import { testApi } from "../services/test.api.js";
import { catalogueApi } from "../services/catalogue.api.js";
import { userApi } from "../services/user.api.js";
import { authApi } from "../services/auth.api.js";

import DashboardPage from "../pages/Dashboard/DashboardPage.jsx";
import PracticePage from "../pages/Practice/PracticePage.jsx";
import LeaderboardPage from "../pages/Analytics/LeaderboardPage.jsx";
import ProfilePage from "../pages/Profile/ProfilePage.jsx";
import ResultDetailPage from "../pages/Results/ResultDetailPage.jsx";
import TestRunnerPage from "../pages/Test/TestRunnerPage.jsx";

function wrap(ui, initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>{ui}</ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("Phase 4 — Student Experience UI/UX", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("DashboardPage renders greeting, streak, Resume Test card (C1), and weak topics", async () => {
    resultApi.getOverview.mockResolvedValue({
      data: {
        gamification: { level: 4, currentStreak: 7, longestStreak: 12, totalPoints: 580, academicPoints: 500, nonAcademicPoints: 80 },
        summary: { totalTests: 6, avgAccuracy: 78, avgPercentage: 72, pendingManualTests: 0 },
        recentResults: [],
        subjectPerformance: [{ subjectId: "s1", subjectName: "Physics", accuracyPercent: 82 }],
        weakTopics: [{ topicSlug: "rotational-motion", accuracyPercent: 35 }],
        strongTopics: [{ topicSlug: "kinematics", accuracyPercent: 92 }],
      },
    });
    testApi.listActiveAttempts.mockResolvedValue({
      data: {
        activeAttempts: [
          {
            attemptId: "att-123",
            testTitle: "JEE Main Mock #1",
            remainingSec: 1800,
            answeredCount: 12,
            totalQuestions: 30,
            totalMarks: 120,
          },
        ],
      },
    });

    wrap(<DashboardPage />);

    expect(await screen.findByText(/JEE Main Mock #1/i)).toBeTruthy();
    expect(screen.getByText(/Resume Test/i)).toBeTruthy();
    expect(screen.getByText(/7 day streak/i)).toBeTruthy();
    expect(screen.getByText(/rotational-motion/i)).toBeTruthy();
  });

  it("PracticePage shows retryable ErrorState on catalogue failure (B12) and 4-step Custom Builder stepper", async () => {
    testApi.listBlueprints.mockRejectedValueOnce(new Error("Network down"));
    catalogueApi.listSubjects.mockResolvedValue({ data: { subjects: [{ _id: "sub1", name: "Physics", code: "PHY" }] } });
    catalogueApi.listExams.mockResolvedValue({ data: { exams: [{ _id: "ex1", name: "JEE Main", code: "JEEM", category: "ENTRANCE" }] } });
    catalogueApi.listChapters.mockResolvedValue({ data: { chapters: [] } });

    wrap(<PracticePage />);

    expect(await screen.findByText(/Could not load practice catalogue/i)).toBeTruthy();

    // Retry succeeds
    testApi.listBlueprints.mockResolvedValueOnce({
      data: {
        blueprints: [
          { _id: "bp1", title: "WBJEE Full Mock", domain: "ACADEMIC", durationSeconds: 7200, totalMarks: 100, sections: [{ key: "A" }] },
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: /Try Again/i }));
    expect(await screen.findByText(/WBJEE Full Mock/i)).toBeTruthy();

    // Switch to Custom Practice Builder stepper
    fireEvent.click(screen.getByRole("tab", { name: /Custom Practice Builder/i }));
    expect(screen.getByText(/1\. Choose Domain/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Next/i }));
    expect(screen.getByText(/2\. Select Exam, Subject & Chapter/i)).toBeTruthy();
  });

  it("LeaderboardPage shows sliding board tabs, sticky myRank, and weekly reset indicator (C11)", async () => {
    resultApi.getLeaderboard.mockResolvedValue({
      data: {
        myRank: { userId: "u1", rank: 2, fullName: "Anubhab Dutta", points: 420, currentStreak: 5, level: 3 },
        entries: [
          { userId: "u2", rank: 1, fullName: "Riya Sen", username: "riya", points: 500, currentStreak: 9, level: 4 },
          { userId: "u1", rank: 2, fullName: "Anubhab Dutta", username: "anubhab", points: 420, currentStreak: 5, level: 3 },
        ],
      },
    });

    wrap(<LeaderboardPage />);

    expect(await screen.findByText(/Your Standing/i)).toBeTruthy();
    expect(screen.getAllByText(/Riya Sen/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: /This Week/i }));
    expect(await screen.findByText(/Weekly Leaderboard — Resets in/i)).toBeTruthy();
  });

  it("ProfilePage renders Appearance, Active Sessions, and Log out everywhere confirmation", async () => {
    userApi.getProfile.mockResolvedValue({
      data: {
        user: {
          fullName: "Anubhab Dutta",
          phone: "+919876543210",
          classLevels: ["Class 12"],
          targetExamIds: ["ex1"],
          leaderboardOptOut: false,
          preferences: { language: "EN", theme: "system", motion: "auto" },
        },
      },
    });
    catalogueApi.listExams.mockResolvedValue({
      data: { exams: [{ _id: "ex1", name: "JEE Main" }] },
    });
    authApi.listSessions.mockResolvedValue({
      data: {
        sessions: [
          { _id: "s1", userAgent: "Chrome on Android", ipAddress: "127.0.0.1", createdAt: new Date().toISOString(), isCurrent: true },
        ],
      },
    });
    authApi.logoutAll.mockResolvedValue({ success: true });

    wrap(<ProfilePage />);

    expect(await screen.findByText(/Appearance & Motion/i)).toBeTruthy();
    expect(await screen.findByText(/Chrome on Android/i)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Log out everywhere/i }));
    expect(await screen.findByText(/Log out of all devices\?/i)).toBeTruthy();

    const confirmButtons = screen.getAllByRole("button", { name: /Log out everywhere/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]);
    await waitFor(() => {
      expect(authApi.logoutAll).toHaveBeenCalledTimes(1);
    });
  });

  it("ResultDetailPage renders animated score ring, breakdowns, and Teacher Feedback block", async () => {
    resultApi.getById.mockResolvedValue({
      data: {
        result: {
          _id: "res-1",
          domain: "ACADEMIC",
          testId: { title: "Physics Unit Test" },
          evaluatedAt: new Date().toISOString(),
          obtainedMarks: 16,
          totalMarks: 20,
          percentage: 80,
          accuracyPercent: 85,
          correctCount: 4,
          incorrectCount: 1,
          pointsAwarded: 40,
          sectionBreakdown: [{ key: "SEC_A", label: "Mechanics", correct: 4, totalQuestions: 5 }],
        },
        attempt: { totalTimeSpentSec: 600 },
        reviewItems: [
          {
            questionId: "q1",
            type: "SHORT_ANSWER",
            difficulty: "MEDIUM",
            marks: { positive: 5 },
            content: { text: "State Newton's second law." },
            studentResponse: { textAnswer: "F = ma" },
            evaluation: { status: "CORRECT", marksAwarded: 5, teacherFeedback: "Clear derivation!" },
            modelAnswer: { textAnswer: "Rate of change of momentum is proportional to applied force." },
            modelSolution: { content: { text: "F = dp/dt = ma for constant mass." } },
          },
        ],
      },
    });

    wrap(
      <Routes>
        <Route path="/results/:resultId" element={<ResultDetailPage />} />
      </Routes>,
      ["/results/res-1"]
    );

    expect(await screen.findByText(/Physics Unit Test/i)).toBeTruthy();
    expect(screen.getByText(/Teacher Feedback/i)).toBeTruthy();
    expect(screen.getByText(/Clear derivation!/i)).toBeTruthy();
    expect(screen.getByText(/Section Performance/i)).toBeTruthy();
  });

  it("TestRunnerPage opens Submit Sheet summary and Exit ConfirmDialog cleanly", async () => {
    const mockAttempt = {
      _id: "att-live",
      state: "IN_PROGRESS",
      expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
      responses: [],
      proctoring: { tabSwitchCount: 0, fullscreenExitCount: 0, windowBlurCount: 0 },
    };
    const mockTest = {
      _id: "t1",
      title: "Quick Physics Drill",
      language: "EN",
      totalMarks: 8,
      questionSnapshots: [
        {
          questionId: "q1",
          sectionKey: "PHY",
          type: "SINGLE_CORRECT",
          marksSnapshot: { positive: 4, negative: 1 },
          contentSnapshot: { text: "SI unit of force?" },
          optionsSnapshot: [
            { key: "A", content: { text: "Newton" } },
            { key: "B", content: { text: "Joule" } },
          ],
        },
      ],
    };

    testApi.getAttemptById.mockResolvedValue({
      data: { attempt: mockAttempt, test: mockTest, serverNow: new Date().toISOString() },
    });
    testApi.saveResponse.mockResolvedValue({ data: { serverNow: new Date().toISOString() } });

    wrap(
      <Routes>
        <Route path="/test/:attemptId" element={<TestRunnerPage />} />
      </Routes>,
      ["/test/att-live"]
    );

    expect(await screen.findByText(/SI unit of force\?/i)).toBeTruthy();

    // Select option A
    fireEvent.click(screen.getByText(/Newton/i));

    // Open Submit Sheet
    fireEvent.click(screen.getByRole("button", { name: /^Submit$/i }));
    expect(await screen.findByText(/Submit Test Now\?/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Confirm Submit/i })).toBeTruthy();

    // Close Submit Sheet & test Exit protection dialog
    fireEvent.click(screen.getByRole("button", { name: /Continue Test/i }));
    fireEvent.click(screen.getByRole("button", { name: /Leave test/i }));
    expect(await screen.findByText(/Leave test for now\?/i)).toBeTruthy();
  });
});
