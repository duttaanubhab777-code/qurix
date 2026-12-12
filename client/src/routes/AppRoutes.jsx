import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "../components/layout/AppLayout.jsx";
import ProtectedRoute from "./ProtectedRoute.jsx";
import AdminRoute from "./AdminRoute.jsx";

import HomePage from "../pages/Home/HomePage.jsx";
import LoginPage from "../pages/Login/LoginPage.jsx";
import RegisterPage from "../pages/Register/RegisterPage.jsx";
import ForgotPasswordPage from "../pages/ForgotPassword/ForgotPasswordPage.jsx";
import DashboardPage from "../pages/Dashboard/DashboardPage.jsx";
import ProfilePage from "../pages/Profile/ProfilePage.jsx";
import PracticePage from "../pages/Practice/PracticePage.jsx";
import QuestionBankPage from "../pages/QuestionBank/QuestionBankPage.jsx";
import TestRunnerPage from "../pages/Test/TestRunnerPage.jsx";
import ResultsListPage from "../pages/Results/ResultsListPage.jsx";
import ResultDetailPage from "../pages/Results/ResultDetailPage.jsx";
import LeaderboardPage from "../pages/Analytics/LeaderboardPage.jsx";
import AdminPage from "../pages/Admin/AdminPage.jsx";
import CodeUploadDocsPage from "../pages/Admin/CodeUploadDocsPage.jsx";

export default function AppRoutes() {
  return (
    <Routes>
      {/* Full-screen distraction-free CBT Exam Runner */}
      <Route element={<ProtectedRoute />}>
        <Route path="/test/:attemptId" element={<TestRunnerPage />} />
      </Route>

      {/* Main App Shell */}
      <Route element={<AppLayout />}>
        {/* Public landing & auth routes only */}
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />

        {/* Student & general authenticated routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/practice" element={<PracticePage />} />
          <Route path="/leaderboards" element={<LeaderboardPage />} />
          <Route path="/leaderboard" element={<Navigate to="/leaderboards" replace />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/results" element={<ResultsListPage />} />
          <Route path="/results/:resultId" element={<ResultDetailPage />} />
        </Route>

        {/* Admin & Reviewer only routes (Question Bank + Question Studio) */}
        <Route element={<AdminRoute />}>
          <Route path="/question-bank" element={<QuestionBankPage />} />
          <Route path="/questions" element={<Navigate to="/question-bank" replace />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/code-upload-docs" element={<CodeUploadDocsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
