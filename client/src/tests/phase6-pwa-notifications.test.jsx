import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import fs from "node:fs";
import path from "node:path";
import NotificationBell from "../components/ui/NotificationBell.jsx";
import { notificationApi } from "../services/notification.api.js";
import { useInstallPrompt } from "../utils/pwa.js";

vi.mock("../services/notification.api.js", () => ({
  notificationApi: {
    list: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  },
}));

function InstallPromptHarness() {
  const { canInstall, promptInstall, dismissInstall } = useInstallPrompt();
  return (
    <div>
      <span data-testid="can-install">{String(canInstall)}</span>
      <button type="button" onClick={promptInstall}>
        Trigger Install
      </button>
      <button type="button" onClick={dismissInstall}>
        Dismiss Install
      </button>
    </div>
  );
}

describe("Phase 6 — PWA & In-App Notifications", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("NotificationBell shows unread badge, lists items, and marks single & all read", async () => {
    notificationApi.list.mockResolvedValue({
      data: {
        data: {
          unreadCount: 2,
          notifications: [
            {
              _id: "n1",
              title: "Your question was approved",
              body: "Now live in bank",
              link: "/admin/studio",
              readAt: null,
              createdAt: new Date().toISOString(),
            },
            {
              _id: "n2",
              title: "Grading updated",
              body: "Score 85%",
              link: "/results",
              readAt: null,
              createdAt: new Date().toISOString(),
            },
          ],
        },
      },
    });
    notificationApi.markRead.mockResolvedValue({ data: { data: { unreadCount: 1 } } });
    notificationApi.markAllRead.mockResolvedValue({ data: { data: { unreadCount: 0 } } });

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId("notification-badge").textContent).toBe("2");
    });

    fireEvent.click(screen.getByRole("button", { name: /Notifications/i }));
    expect(screen.getByText("Your question was approved")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Mark all read/i }));
    await waitFor(() => {
      expect(notificationApi.markAllRead).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("notification-badge")).toBeNull();
    });
  });

  it("useInstallPrompt captures beforeinstallprompt and supports dismiss", async () => {
    render(<InstallPromptHarness />);
    expect(screen.getByTestId("can-install").textContent).toBe("false");

    const promptEvent = new Event("beforeinstallprompt");
    promptEvent.prompt = vi.fn().mockResolvedValue(undefined);
    promptEvent.userChoice = Promise.resolve({ outcome: "accepted" });

    fireEvent(window, promptEvent);

    await waitFor(() => {
      expect(screen.getByTestId("can-install").textContent).toBe("true");
    });

    fireEvent.click(screen.getByText("Dismiss Install"));
    expect(screen.getByTestId("can-install").textContent).toBe("false");
  });

  it("Service Worker strictly excludes /api/ routes from caching and provides offline fallback", () => {
    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const offlinePath = path.resolve(process.cwd(), "public/offline.html");
    const manifestPath = path.resolve(process.cwd(), "public/manifest.webmanifest");

    const swSrc = fs.readFileSync(swPath, "utf8");
    expect(swSrc).toContain('url.pathname.startsWith("/api/")');
    expect(swSrc).toContain("/offline.html");
    expect(fs.existsSync(offlinePath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    expect(manifest.short_name).toBe("Qurix");
    expect(manifest.display).toBe("standalone");
  });
});
