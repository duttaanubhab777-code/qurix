import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";

const mockAuthState = {
  user: null,
  loading: false,
  isAuthenticated: true,
  updateUserLocal: vi.fn(),
  refreshUser: vi.fn(),
};

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => mockAuthState,
  useOptionalAuth: () => mockAuthState,
}));

vi.mock("../services/catalogue.api.js", () => ({
  catalogueApi: {
    listExams: vi.fn().mockResolvedValue({
      data: {
        exams: [
          { _id: "ex1", code: "JEE_MAIN", name: "JEE Main", category: "ENGINEERING" },
          { _id: "ex2", code: "WBCHSE_11", name: "WBCHSE Class 11", category: "BOARD" },
        ],
      },
    }),
  },
}));

const mockUpdateMe = vi.fn().mockResolvedValue({
  data: {
    user: {
      _id: "u1",
      name: "Riya",
      role: "STUDENT",
      classLevels: ["11"],
      targetExamIds: ["ex1"],
      preferences: { language: "EN" },
      onboarding: { complete: true, completedAt: new Date().toISOString(), version: 1 },
    },
  },
});

vi.mock("../services/user.api.js", () => ({
  userApi: {
    updateMe: (...args) => mockUpdateMe(...args),
  },
}));

vi.mock("../components/ui/Toast.jsx", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

import ProtectedRoute from "../routes/ProtectedRoute.jsx";
import OnboardingPage from "../pages/Onboarding/OnboardingPage.jsx";

describe("Onboarding Gate & 4-Step Wizard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.loading = false;
    mockAuthState.isAuthenticated = true;
  });

  it("redirects unboarded STUDENT to /welcome", () => {
    mockAuthState.user = {
      _id: "u1",
      role: "STUDENT",
      onboarding: { complete: false },
    };

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Dashboard Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/welcome" element={<div>Welcome Wizard</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Welcome Wizard")).toBeTruthy();
    expect(screen.queryByText("Dashboard Content")).toBeNull();
  });

  it("allows ADMIN and TEACHER staff through without onboarding redirect", () => {
    mockAuthState.user = {
      _id: "a1",
      role: "ADMIN",
      onboarding: { complete: false },
    };

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <Routes>
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <div>Dashboard Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/welcome" element={<div>Welcome Wizard</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Dashboard Content")).toBeTruthy();
  });

  it("allows unboarded STUDENT into active /test/:attemptId routes without redirect", () => {
    mockAuthState.user = {
      _id: "u1",
      role: "STUDENT",
      onboarding: { complete: false },
    };

    render(
      <MemoryRouter initialEntries={["/test/attempt123"]}>
        <Routes>
          <Route
            path="/test/:attemptId"
            element={
              <ProtectedRoute>
                <div>Active Test Runner</div>
              </ProtectedRoute>
            }
          />
          <Route path="/welcome" element={<div>Welcome Wizard</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText("Active Test Runner")).toBeTruthy();
  });

  it("completes the 4-step OnboardingPage wizard and calls userApi.updateMe with onboarding.complete=true", async () => {
    mockAuthState.user = {
      _id: "u1",
      name: "Riya",
      role: "STUDENT",
      onboarding: { complete: false },
    };

    render(
      <MemoryRouter initialEntries={["/welcome"]}>
        <Routes>
          <Route path="/welcome" element={<OnboardingPage />} />
          <Route path="/dashboard" element={<div>Dashboard Landed</div>} />
        </Routes>
      </MemoryRouter>
    );

    // Step 1: Exams -> pick JEE Main & continue
    await waitFor(() => expect(screen.getByText("JEE Main")).toBeTruthy());
    fireEvent.click(screen.getByText("JEE Main"));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 2: Class -> select Class 11 & continue
    await waitFor(() => expect(screen.getByText("Class 11")).toBeTruthy());
    fireEvent.click(screen.getByText("Class 11"));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 3: Language -> continue
    await waitFor(() => expect(screen.getByText("English")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 4: Summary -> Start Practicing / Finish
    const finishBtn = await waitFor(() =>
      screen.getByRole("button", { name: /start|finish|let's go|ready/i })
    );
    fireEvent.click(finishBtn);

    await waitFor(() => {
      expect(mockUpdateMe).toHaveBeenCalledWith(
        expect.objectContaining({
          classLevels: ["11"],
          onboarding: { complete: true },
        })
      );
    });
  });
});
