import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, UI_PROFILE_STORAGE_KEY } from "../context/AuthContext.jsx";
import { ThemeProvider } from "../context/ThemeContext.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import HomePage from "../pages/Home/HomePage.jsx";
import LoginPage from "../pages/Login/LoginPage.jsx";
import { authApi } from "../services/auth.api.js";

vi.mock("../components/ui/NotificationBell.jsx", () => ({
  default: () => <button type="button" aria-label="Notifications" />,
}));

describe("Auth Boot — Zero Sign-In Flash Regression Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("never flashes Sign In or Get Started in AppLayout, HomePage, or LoginPage while /auth/me is pending", async () => {
    // Keep /auth/me pending initially
    let resolveMe;
    vi.spyOn(authApi, "me").mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMe = resolve;
        })
    );

    render(
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/"]}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dashboard" element={<div>Dashboard Ready</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </AuthProvider>
    );

    // While /auth/me is still in flight, zero guest CTAs should be shown
    expect(screen.queryByText(/Sign In to Continue/i)).toBeNull();
    expect(screen.queryByText(/Get Started/i)).toBeNull();
    expect(screen.queryByText(/Create Free Account/i)).toBeNull();

    // Resolve /auth/me as authenticated user
    resolveMe({
      data: {
        user: {
          _id: "u-boot-1",
          fullName: "Anubhab Dutta",
          username: "anubhab",
          role: "SUPER_ADMIN",
          avatarUrl: "https://example.com/a.jpg",
          permissions: [],
        },
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/Start Practicing/i)).toBeTruthy();
      expect(screen.getByLabelText(/Open Profile Settings/i)).toBeTruthy();
    });

    // Verify safe UI snapshot was cached without any token/secret fields
    const saved = JSON.parse(window.localStorage.getItem(UI_PROFILE_STORAGE_KEY));
    expect(saved._id).toBe("u-boot-1");
    expect(saved.username).toBe("anubhab");
    expect(saved.accessToken).toBeUndefined();
    expect(saved.refreshToken).toBeUndefined();
    expect(saved.token).toBeUndefined();
  });

  it("hydrates warm UI snapshot on frame 1 and synchronously redirects /login to /dashboard without flashing LoginPage", async () => {
    window.localStorage.setItem(
      UI_PROFILE_STORAGE_KEY,
      JSON.stringify({
        _id: "u-warm-1",
        fullName: "Anubhab Dutta",
        username: "anubhab",
        role: "STUDENT",
        avatarUrl: null,
        permissions: [],
      })
    );

    // Even while /auth/me is still pending, user should land directly on /dashboard
    vi.spyOn(authApi, "me").mockImplementation(() => new Promise(() => {}));

    render(
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/login"]}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dashboard" element={<div>Instant Dashboard</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </AuthProvider>
    );

    expect(screen.queryByText(/Welcome back/i)).toBeNull();
    expect(screen.getByText("Instant Dashboard")).toBeTruthy();
  });

  it("immediately clears warm UI snapshot and shows LoginPage if /auth/me returns 401", async () => {
    window.localStorage.setItem(
      UI_PROFILE_STORAGE_KEY,
      JSON.stringify({
        _id: "u-expired-1",
        fullName: "Expired User",
        username: "expired",
        role: "STUDENT",
        avatarUrl: null,
        permissions: [],
      })
    );

    vi.spyOn(authApi, "me").mockRejectedValue({ response: { status: 401 } });

    render(
      <AuthProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={["/"]}>
            <Routes>
              <Route element={<AppLayout />}>
                <Route path="/" element={<HomePage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </AuthProvider>
    );

    await waitFor(() => {
      expect(window.localStorage.getItem(UI_PROFILE_STORAGE_KEY)).toBeNull();
      expect(screen.getByText(/Sign In to Continue/i)).toBeTruthy();
    });
  });
});
