import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";
import RequirePermission from "./RequirePermission.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import ErrorBoundary from "../components/ui/ErrorBoundary.jsx";
import RouteSkeleton from "../components/ui/RouteSkeleton.jsx";

// Lazy-loaded route chunks (§6.4)
const loadHomePage = () => import("../pages/Home/HomePage.jsx");
const loadLoginPage = () => import("../pages/Login/LoginPage.jsx");
const loadRegisterPage = () => import("../pages/Register/RegisterPage.jsx");
const loadForgotPasswordPage = () =>
  import("../pages/ForgotPassword/ForgotPasswordPage.jsx");
const loadOnboardingPage = () => import("../pages/Onboarding/OnboardingPage.jsx");
const loadDashboardPage = () => import("../pages/Dashboard/DashboardPage.jsx");
const loadProfilePage = () => import("../pages/Profile/ProfilePage.jsx");
const loadPracticePage = () => import("../pages/Practice/PracticePage.jsx");
const loadQuestionBankPage = () =>
  import("../pages/QuestionBank/QuestionBankPage.jsx");
const loadTestRunnerPage = () => import("../pages/Test/TestRunnerPage.jsx");
const loadResultsListPage = () => import("../pages/Results/ResultsListPage.jsx");
const loadResultDetailPage = () =>
  import("../pages/Results/ResultDetailPage.jsx");
const loadLeaderboardPage = () =>
  import("../pages/Analytics/LeaderboardPage.jsx");

// Admin & Teacher Console lazy modules (§5)
const loadAdminConsoleLayout = () =>
  import("../pages/Admin/AdminConsoleLayout.jsx");
const loadAdminOverviewPage = () =>
  import("../pages/Admin/console/AdminOverviewPage.jsx");
const loadAdminPage = () => import("../pages/Admin/AdminPage.jsx");
const loadAdminUsersPage = () =>
  import("../pages/Admin/console/AdminUsersPage.jsx");
const loadAdminAuditPage = () =>
  import("../pages/Admin/console/AdminAuditPage.jsx");
const loadAdminSettingsPage = () =>
  import("../pages/Admin/console/AdminSettingsPage.jsx");
const loadAdminExamsBlueprintsPage = () =>
  import("../pages/Admin/console/AdminExamsBlueprintsPage.jsx");
const loadAdminCurriculumPage = () =>
  import("../pages/Admin/console/AdminCurriculumPage.jsx");
const loadAdminFunArenasPage = () =>
  import("../pages/Admin/console/AdminFunArenasPage.jsx");
const loadAdminPassagesPage = () =>
  import("../pages/Admin/console/AdminPassagesPage.jsx");
const loadCodeUploadDocsPage = () =>
  import("../pages/Admin/CodeUploadDocsPage.jsx");

const HomePage = lazy(loadHomePage);
const LoginPage = lazy(loadLoginPage);
const RegisterPage = lazy(loadRegisterPage);
const ForgotPasswordPage = lazy(loadForgotPasswordPage);
const OnboardingPage = lazy(loadOnboardingPage);
const DashboardPage = lazy(loadDashboardPage);
const ProfilePage = lazy(loadProfilePage);
const PracticePage = lazy(loadPracticePage);
const QuestionBankPage = lazy(loadQuestionBankPage);
const TestRunnerPage = lazy(loadTestRunnerPage);
const ResultsListPage = lazy(loadResultsListPage);
const ResultDetailPage = lazy(loadResultDetailPage);
const LeaderboardPage = lazy(loadLeaderboardPage);

const AdminConsoleLayout = lazy(loadAdminConsoleLayout);
const AdminOverviewPage = lazy(loadAdminOverviewPage);
const AdminPage = lazy(loadAdminPage);
const AdminUsersPage = lazy(loadAdminUsersPage);
const AdminAuditPage = lazy(loadAdminAuditPage);
const AdminSettingsPage = lazy(loadAdminSettingsPage);
const AdminExamsBlueprintsPage = lazy(loadAdminExamsBlueprintsPage);
const AdminCurriculumPage = lazy(loadAdminCurriculumPage);
const AdminFunArenasPage = lazy(loadAdminFunArenasPage);
const AdminPassagesPage = lazy(loadAdminPassagesPage);
const CodeUploadDocsPage = lazy(loadCodeUploadDocsPage);


const ROUTE_PREFETCHERS = {
  "/dashboard": loadDashboardPage,
  "/practice": loadPracticePage,
  "/question-bank": loadQuestionBankPage,
  "/results": loadResultsListPage,
  "/leaderboards": loadLeaderboardPage,
  "/profile": loadProfilePage,
  "/admin": loadAdminConsoleLayout,
};

export function prefetchRoute(path) {
  const loader = ROUTE_PREFETCHERS[path];
  if (loader) loader().catch(() => {});
}

function RouteFrame({ children }) {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

/**
 * Default /admin index: preserves `?edit=` query by forwarding to Studio,
 * otherwise routes Admin/Super Admin to Overview and Teachers to Studio.
 */
function AdminIndexRedirect() {
  const { isAdmin } = useAuth();
  const location = useLocation();
  if (location.search && location.search.includes("edit=")) {
    return <Navigate to={`/admin/studio${location.search}`} replace />;
  }
  return <Navigate to={isAdmin ? "/admin/overview" : "/admin/studio"} replace />;
}

export default function AppRoutes() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      (navigator.connection && navigator.connection.saveData)
    ) {
      return undefined;
    }
    const prefetch = () => {
      loadDashboardPage().catch(() => {});
      loadPracticePage().catch(() => {});
      loadResultsListPage().catch(() => {});
      loadLeaderboardPage().catch(() => {});
      loadProfilePage().catch(() => {});
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(prefetch, { timeout: 2500 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(prefetch, 1800);
    return () => clearTimeout(t);
  }, []);

  return (
    <Routes>
      {/* Full-screen distraction-free CBT Exam Runner */}
      <Route element={<ProtectedRoute />}>
        <Route
          path="/test/:attemptId"
          element={
            <RouteFrame>
              <TestRunnerPage />
            </RouteFrame>
          }
        />
      </Route>

      {/* Main App Shell */}
      <Route element={<AppLayout />}>
        {/* Public landing & auth routes */}
        <Route
          path="/"
          element={
            <RouteFrame>
              <HomePage />
            </RouteFrame>
          }
        />
        <Route
          path="/login"
          element={
            <RouteFrame>
              <LoginPage />
            </RouteFrame>
          }
        />
        <Route
          path="/register"
          element={
            <RouteFrame>
              <RegisterPage />
            </RouteFrame>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <RouteFrame>
              <ForgotPasswordPage />
            </RouteFrame>
          }
        />

        {/* Mandatory Student Onboarding */}
        <Route element={<ProtectedRoute allowUnboarded />}>
          <Route
            path="/welcome"
            element={
              <RouteFrame>
                <OnboardingPage />
              </RouteFrame>
            }
          />
        </Route>

        {/* Student & general authenticated routes */}
        <Route element={<ProtectedRoute />}>
          <Route
            path="/dashboard"
            element={
              <RouteFrame>
                <DashboardPage />
              </RouteFrame>
            }
          />
          <Route
            path="/practice"
            element={
              <RouteFrame>
                <PracticePage />
              </RouteFrame>
            }
          />
          <Route
            path="/leaderboards"
            element={
              <RouteFrame>
                <LeaderboardPage />
              </RouteFrame>
            }
          />
          <Route
            path="/leaderboard"
            element={<Navigate to="/leaderboards" replace />}
          />
          <Route
            path="/profile"
            element={
              <RouteFrame>
                <ProfilePage />
              </RouteFrame>
            }
          />
          <Route
            path="/results"
            element={
              <RouteFrame>
                <ResultsListPage />
              </RouteFrame>
            }
          />
          <Route
            path="/results/:resultId"
            element={
              <RouteFrame>
                <ResultDetailPage />
              </RouteFrame>
            }
          />
        </Route>

        {/* Staff Question Bank */}
        <Route element={<RequirePermission />}>
          <Route
            path="/question-bank"
            element={
              <RouteFrame>
                <QuestionBankPage />
              </RouteFrame>
            }
          />
          <Route
            path="/questions"
            element={<Navigate to="/question-bank" replace />}
          />
          <Route
            path="/admin/code-upload-docs"
            element={
              <RouteFrame>
                <CodeUploadDocsPage />
              </RouteFrame>
            }
          />

          {/* Modular Admin & Teacher Console (/admin/*) */}
          <Route
            path="/admin"
            element={
              <RouteFrame>
                <AdminConsoleLayout />
              </RouteFrame>
            }
          >
            <Route index element={<AdminIndexRedirect />} />
            <Route
              path="overview"
              element={
                <RequirePermission perm="admin:overview">
                  <RouteFrame>
                    <AdminOverviewPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="studio"
              element={
                <RouteFrame>
                  <AdminPage />
                </RouteFrame>
              }
            />
            <Route
              path="curriculum"
              element={
                <RequirePermission perm="test:manage">
                  <RouteFrame>
                    <AdminCurriculumPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="exams"
              element={
                <RequirePermission perm="test:manage">
                  <RouteFrame>
                    <AdminExamsBlueprintsPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="fun-arenas"
              element={
                <RequirePermission perm="test:manage">
                  <RouteFrame>
                    <AdminFunArenasPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="passages"
              element={
                <RouteFrame>
                  <AdminPassagesPage />
                </RouteFrame>
              }
            />
            <Route
              path="users"
              element={
                <RequirePermission perm="user:list">
                  <RouteFrame>
                    <AdminUsersPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="audit"
              element={
                <RequirePermission anyOf={["audit:view:own", "audit:view:all"]}>
                  <RouteFrame>
                    <AdminAuditPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
            <Route
              path="settings"
              element={
                <RequirePermission perm="settings:manage">
                  <RouteFrame>
                    <AdminSettingsPage />
                  </RouteFrame>
                </RequirePermission>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
