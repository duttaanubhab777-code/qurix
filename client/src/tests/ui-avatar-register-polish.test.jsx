import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import RegisterPage, {
  sanitizeUsername,
  deriveUsernameFromEmail,
} from "../pages/Register/RegisterPage.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import SplashScreen from "../components/ui/SplashScreen.jsx";
import { ThemeProvider } from "../context/ThemeContext.jsx";
import { authApi } from "../services/auth.api.js";
import { useCachedQuery, clearAllCache, invalidateCache } from "../utils/queryCache.js";

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: {
      _id: "u1",
      fullName: "Anubhab Dutta",
      username: "anubhab",
      email: "anubhab@gmail.com",
      role: "SUPER_ADMIN",
      avatarUrl: "https://example.com/avatar.jpg",
      preferences: { theme: "dark", language: "EN", motion: "full" },
    },
    role: "SUPER_ADMIN",
    isAuthenticated: true,
    isReviewer: true,
    logout: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("../services/user.api.js", () => ({
  userApi: {
    updateProfile: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

vi.mock("../components/ui/NotificationBell.jsx", () => ({
  default: () => <button type="button" aria-label="Notifications" />,
}));

describe("UI/UX, Avatar, Splash & Register Polish", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("sanitizeUsername & deriveUsernameFromEmail enforce lowercase [a-z0-9_-] and strip @domain", () => {
    expect(sanitizeUsername("Anubhab_Dutta-01!@#")).toBe("anubhab_dutta-01");
    expect(deriveUsernameFromEmail("Anubhab.Dutta_09@gmail.com")).toBe("anubhabdutta_09");
    expect(deriveUsernameFromEmail("USER-NAME@yahoo.in")).toBe("user-name");
  });

  it("RegisterPage auto-fills username from email, enforces instant lowercase, checks uniqueness, and guards 5MB avatar limit", async () => {
    const checkSpy = vi
      .spyOn(authApi, "checkUsername")
      .mockResolvedValueOnce({
        data: { username: "anubhab_01", valid: true, available: true, reason: "" },
      })
      .mockResolvedValueOnce({
        data: {
          username: "taken-user",
          valid: true,
          available: false,
          reason: "This username is already taken",
        },
      });

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    );

    const emailInput = screen.getByLabelText(/Email Address/i);
    const usernameInput = screen.getByLabelText(/Username/i);

    // Typing email auto-fills username without @gmail.com
    fireEvent.change(emailInput, { target: { value: "Anubhab_01@gmail.com" } });
    expect(usernameInput.value).toBe("anubhab_01");

    // Wait for debounced unique check -> available
    await waitFor(() => {
      expect(checkSpy).toHaveBeenCalledWith("anubhab_01");
      expect(screen.getByText(/Username is available/i)).toBeTruthy();
    });

    // Typing uppercase with dash converts instantly to lowercase
    fireEvent.change(usernameInput, { target: { value: "TAKEN-USER!!" } });
    expect(usernameInput.value).toBe("taken-user");

    await waitFor(() => {
      expect(checkSpy).toHaveBeenCalledWith("taken-user");
      expect(screen.getByText(/This username is already taken/i)).toBeTruthy();
    });

    // Reject avatar file > 5MB
    const fileInput = document.getElementById("reg-avatar-input");
    const bigFile = new File([new Uint8Array(5 * 1024 * 1024 + 10)], "big.png", {
      type: "image/png",
    });
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(screen.getByText(/5MB or smaller/i)).toBeTruthy();
  });

  it("AppLayout hides name/role pill from header, shows popup menu & top-right avatar to /profile, and has scrollable bottom nav", () => {
    render(
      <ThemeProvider>
        <MemoryRouter initialEntries={["/dashboard"]}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<div>Dashboard Content</div>} />
              <Route path="/profile" element={<div>Profile Settings Page</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ThemeProvider>
    );

    // Header should NOT show "Anubhab Dutta" or "SUPER_ADMIN" inline when menu is closed
    expect(screen.queryByText("Anubhab Dutta")).toBeNull();
    expect(screen.queryByText("SUPER_ADMIN")).toBeNull();

    // Top-right avatar link goes directly to /profile
    const avatarLink = screen.getByLabelText(/Open Profile Settings/i);
    expect(avatarLink.getAttribute("href")).toBe("/profile");

    // Bottom navbar has horizontal scroll container
    const bottomNav = screen.getByLabelText(/Primary Bottom Navigation/i);
    expect(bottomNav.innerHTML.includes("overflow-x-auto")).toBe(true);

    // Menu button opens popup containing all navigation & account options
    const menuBtn = screen.getByLabelText(/Open menu/i);
    fireEvent.click(menuBtn);
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(screen.getByText("Anubhab Dutta")).toBeTruthy();
    expect(screen.getByText(/Profile & Settings/i)).toBeTruthy();
    expect(screen.getByText(/Logout/i)).toBeTruthy();
  });

  it("SplashScreen displays the large Qurix 'Practice Smarter, Score Better' logo on launch", () => {
    render(<SplashScreen forceShow durationMs={5000} />);
    const logo = screen.getByAltText(/Practice Smarter, Score Better/i);
    expect(logo).toBeTruthy();
  });

  it("useCachedQuery renders cached data instantaneously on revisit with zero loading flash and refreshes when invalidated", async () => {
    clearAllCache();
    let calls = 0;
    const fetcher = vi.fn(async () => {
      calls += 1;
      return { value: `load-${calls}` };
    });

    function Probe() {
      const { data, loading } = useCachedQuery("probe:key", fetcher, { staleTime: 60000 });
      return (
        <div>
          <span data-testid="loading">{String(loading)}</span>
          <span data-testid="val">{data?.value || "none"}</span>
        </div>
      );
    }

    const first = render(<Probe />);
    expect(screen.getByTestId("loading").textContent).toBe("true");
    await waitFor(() => {
      expect(screen.getByTestId("val").textContent).toBe("load-1");
      expect(screen.getByTestId("loading").textContent).toBe("false");
    });
    first.unmount();

    // Second mount: instant from cache, zero loading flash, no extra fetch
    const second = render(<Probe />);
    expect(screen.getByTestId("loading").textContent).toBe("false");
    expect(screen.getByTestId("val").textContent).toBe("load-1");
    expect(fetcher).toHaveBeenCalledTimes(1);
    second.unmount();

    // After invalidation: still instant from stale cache, silently updates to load-2
    invalidateCache("probe:");
    render(<Probe />);
    expect(screen.getByTestId("loading").textContent).toBe("false");
    expect(screen.getByTestId("val").textContent).toBe("load-1");
    await waitFor(() => {
      expect(screen.getByTestId("val").textContent).toBe("load-2");
    });
  });
});
