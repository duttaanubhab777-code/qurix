import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "../context/ThemeContext.jsx";
import { ToastProvider } from "../context/ToastContext.jsx";

let mockAuthState = {
  isAuthenticated: true,
  role: "SUPER_ADMIN",
  isSuperAdmin: true,
  isAdmin: true,
  isTeacher: true,
  permissions: [],
  can: () => true,
  loading: false,
  connectionError: false,
  user: { _id: "sa1", fullName: "Super Admin", role: "SUPER_ADMIN" },
  refreshProfile: vi.fn(),
};

vi.mock("../context/AuthContext.jsx", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("../services/admin.api.js", () => ({
  adminApi: {
    getOverview: vi.fn(),
    getStats: vi.fn(),
    listUsers: vi.fn(),
    getUserDetail: vi.fn(),
    updateUserRole: vi.fn(),
    updateUserStatus: vi.fn(),
    revokeUserSessions: vi.fn(),
    listAuditLogs: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    seedOfficialSyllabus: vi.fn(),
  },
}));

import { adminApi } from "../services/admin.api.js";
import RequirePermission from "../routes/RequirePermission.jsx";
import AdminConsoleLayout from "../pages/Admin/AdminConsoleLayout.jsx";
import AdminOverviewPage from "../pages/Admin/console/AdminOverviewPage.jsx";
import AdminUsersPage from "../pages/Admin/console/AdminUsersPage.jsx";
import AdminAuditPage from "../pages/Admin/console/AdminAuditPage.jsx";
import AdminSettingsPage from "../pages/Admin/console/AdminSettingsPage.jsx";

function wrap(ui, initialEntries = ["/"]) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <ThemeProvider>
        <ToastProvider>{ui}</ToastProvider>
      </ThemeProvider>
    </MemoryRouter>
  );
}

describe("Phase 5 — Admin & Teacher Console (§5, §4.5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      isAuthenticated: true,
      role: "SUPER_ADMIN",
      isSuperAdmin: true,
      isAdmin: true,
      isTeacher: true,
      permissions: [],
      can: () => true,
      loading: false,
      connectionError: false,
      user: { _id: "sa1", fullName: "Super Admin", role: "SUPER_ADMIN" },
      refreshProfile: vi.fn(),
    };
  });

  it("RequirePermission redirects unauthorized STUDENT away from settings", () => {
    mockAuthState = {
      ...mockAuthState,
      role: "STUDENT",
      isSuperAdmin: false,
      isAdmin: false,
      isTeacher: false,
      can: () => false,
    };

    wrap(
      <Routes>
        <Route path="/dashboard" element={<div>Student Dashboard</div>} />
        <Route
          path="/admin/settings"
          element={
            <RequirePermission perm="settings:manage">
              <div>Secret Settings</div>
            </RequirePermission>
          }
        />
      </Routes>,
      ["/admin/settings"]
    );

    expect(screen.getByText("Student Dashboard")).toBeTruthy();
    expect(screen.queryByText("Secret Settings")).toBeNull();
  });

  it("AdminConsoleLayout hides Users & Settings from TEACHER and shows Studio & Passages", () => {
    mockAuthState = {
      ...mockAuthState,
      role: "TEACHER",
      isSuperAdmin: false,
      isAdmin: false,
      isTeacher: true,
      can: (p) => ["question:create", "audit:view:own"].includes(p),
    };

    wrap(
      <Routes>
        <Route path="/admin" element={<AdminConsoleLayout />}>
          <Route path="studio" element={<div>Studio Canvas</div>} />
        </Route>
      </Routes>,
      ["/admin/studio"]
    );

    expect(screen.getByText("Studio Canvas")).toBeTruthy();
    expect(screen.getByText("Teacher")).toBeTruthy();
    expect(screen.queryByText("Settings")).toBeNull();
    expect(screen.queryByText("Users")).toBeNull();
  });

  it("AdminOverviewPage renders KPIs, 14-day inline SVG sparklines, and Needs Attention", async () => {
    adminApi.getOverview.mockResolvedValue({
      data: {
        counts: {
          totalUsers: 120,
          totalQuestions: 540,
          totalAttempts: 88,
          pendingQuestions: 7,
          pendingGrading: 3,
          suspendedUsers: 1,
        },
      },
    });
    adminApi.getStats.mockResolvedValue({
      data: {
        series: {
          signups: [1, 3, 2, 5, 4],
          attempts: [4, 6, 8, 5, 9],
          questions: [10, 12, 5, 8, 15],
        },
      },
    });

    wrap(<AdminOverviewPage />);

    expect(await screen.findByText("120")).toBeTruthy();
    expect(screen.getByText("540")).toBeTruthy();
    expect(screen.getByText(/New Signups/i)).toBeTruthy();
    expect(screen.getAllByRole("img").length).toBe(3);
  });

  it("AdminUsersPage lists users and opens Role Change consequences sheet", async () => {
    adminApi.listUsers.mockResolvedValue({
      data: {
        users: [
          {
            _id: "u2",
            fullName: "Riya Sen",
            username: "riya",
            email: "riya@example.com",
            role: "STUDENT",
            status: "ACTIVE",
          },
        ],
      },
      meta: { page: 1, totalPages: 1, total: 1 },
    });
    adminApi.updateUserRole.mockResolvedValue({ success: true });

    wrap(<AdminUsersPage />);

    expect(await screen.findByText("Riya Sen")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Change Role/i }));
    expect(await screen.findByText(/Consequences/i)).toBeTruthy();
  });

  it("AdminAuditPage expands before/after JSON and shows CSV export for SUPER_ADMIN", async () => {
    adminApi.listAuditLogs.mockResolvedValue({
      data: {
        logs: [
          {
            _id: "log1",
            action: "USER_ROLE_UPDATED",
            entityType: "User",
            actorId: { fullName: "Super Admin" },
            before: { role: "STUDENT" },
            after: { role: "TEACHER" },
            createdAt: new Date().toISOString(),
          },
        ],
      },
      meta: { page: 1, totalPages: 1, total: 1 },
    });

    wrap(<AdminAuditPage />);

    expect(await screen.findByText("USER_ROLE_UPDATED")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Export CSV/i })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Inspect/i }));
    expect(await screen.findByText(/"TEACHER"/)).toBeTruthy();
  });

  it("AdminSettingsPage saves settings and opens Danger Zone confirmation", async () => {
    adminApi.getSettings.mockResolvedValue({
      data: {
        settings: {
          registrationOpen: true,
          maintenanceMode: false,
          maintenanceMessage: "Scheduled maintenance",
          requireReviewForTeachers: true,
          allowSelfApprove: false,
          hideLeaderboardNames: false,
        },
      },
    });
    adminApi.updateSettings.mockResolvedValue({
      data: { settings: { registrationOpen: true } },
    });

    wrap(<AdminSettingsPage />);

    expect(await screen.findByText(/Platform Settings/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Save Platform Settings/i }));
    await waitFor(() => {
      expect(adminApi.updateSettings).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole("button", { name: /Sync Official Syllabus/i }));
    expect(await screen.findByText(/Sync Official Syllabus & Blueprints\?/i)).toBeTruthy();
  });
});
