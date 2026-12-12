import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";
import AdminRoute from "./AdminRoute.jsx";
import ErrorBoundary from "../components/ui/ErrorBoundary.jsx";
import RouteSkeleton from "../components/ui/RouteSkeleton.jsx";

// Lazy-loaded route chunks (§6.4)
const loadHomePage = () => import("../pages/Home/HomePage.jsx");
const loadLoginPage = () => import("../pages/Login/LoginPage.jsx");
const loadRegisterPage = () => import("../pages/Register/RegisterPage.jsx");
const loadForgotPasswordPage = () =>
  import("../pages/ForgotPassword/ForgotPasswordPage.jsx");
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
const loadAdminPage = () => import("../pages/Admin/AdminPage.jsx");
const loadCodeUploadDocsPage = () =>
  import("../pages/Admin/CodeUploadDocsPage.jsx");

const HomePage = lazy(loadHomePage);
const LoginPage = lazy(loadLoginPage);
const RegisterPage = lazy(loadRegisterPage);
const ForgotPasswordPage = lazy(loadForgotPasswordPage);
const DashboardPage = lazy(loadDashboardPage);
const ProfilePage = lazy(loadProfilePage);
const PracticePage = lazy(loadPracticePage);
const QuestionBankPage = lazy(loadQuestionBankPage);
const TestRunnerPage = lazy(loadTestRunnerPage);
const ResultsListPage = lazy(loadResultsListPage);
const ResultDetailPage = lazy(loadResultDetailPage);
const LeaderboardPage = lazy(loadLeaderboardPage);
const AdminPage = lazy(loadAdminPage);
const CodeUploadDocsPage = lazy(loadCodeUploadDocsPage);

function RouteFrame({ children }) {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<RouteSkeleton />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

export default function AppRoutes() {
  // Prefetch likely next routes on idle (skipped on Save-Data connections)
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

        {/* Admin & Teacher routes */}
        <Route element={<AdminRoute />}>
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
            path="/admin"
            element={
              <RouteFrame>
                <AdminPage />
              </RouteFrame>
            }
          />
          <Route
            path="/admin/code-upload-docs"
            element={
              <RouteFrame>
                <CodeUploadDocsPage />
              </RouteFrame>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
