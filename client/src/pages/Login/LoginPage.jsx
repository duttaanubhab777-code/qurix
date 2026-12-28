import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { getErrorMessage } from "../../utils/format.js";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import Button from "../../components/ui/Button.jsx";
import { Card, Field, Input } from "../../components/ui/Primitives.jsx";
import { QurixLogoFull, QurixOwl, OrbitSpinner } from "../../components/ui/BrandAssets.jsx";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
} from "../../components/ui/Icons.jsx";

const OTP_ERROR_MESSAGES = {
  expired: "Your verification link has expired. Please request a new one.",
  invalid_signature: "Verification signature was invalid. Please try again.",
  already_registered: "An account with that email or username already exists.",
  registration_closed: "New registrations are currently closed.",
  not_found: "No pending verification request was found. Please try again.",
  verification_failed: "Email verification failed. Please try again.",
};

export default function LoginPage() {
  const { login, isAuthenticated, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = location.state?.from?.pathname || "/dashboard";

  const verifiedFlag = searchParams.get("verified");
  const rawOtpError = searchParams.get("otp_error");
  const otpError =
    rawOtpError && Object.prototype.hasOwnProperty.call(OTP_ERROR_MESSAGES, rawOtpError)
      ? OTP_ERROR_MESSAGES[rawOtpError]
      : "";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(otpError);
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  if (authLoading) {
    return (
      <div
        className="flex min-h-[50vh] items-center justify-center"
        aria-label="Checking session"
      >
        <OrbitSpinner className="h-12 w-12" label="Checking session" />
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login({ identifier: identifier.trim(), password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "Login failed. Check your credentials."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl py-4 sm:py-8 space-y-5 animate-fade-up">
      {/* Top Butter Hero Card — Qurix Logo + Owl Mascot + Tagline */}
      <section className="qx-card-butter flex flex-col items-center justify-center px-6 py-8 sm:py-10 text-center">
        <QurixLogoFull className="h-12 sm:h-14 w-auto text-fg" />
        <QurixOwl className="mt-5 h-24 w-24 sm:h-28 sm:w-28" />
        <p className="mt-4 font-display text-lg sm:text-xl font-extrabold text-fg">
          Your dream. Our quiz.
        </p>
      </section>

      {/* Bottom White Form Card */}
      <Card className="p-6 sm:p-8">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-fg">
          Welcome back
        </h1>
        <p className="mt-1 text-sm text-muted">
          Sign in with your email or username to continue practicing.
        </p>

        {verifiedFlag && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border-[1.5px] border-line bg-[var(--pastel-mint)] px-4 py-3 text-sm font-semibold text-fg">
            <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5 text-success" />
            <span>
              {verifiedFlag === "reset"
                ? "Password updated! Sign in with your new password."
                : "Email verified and account created! Sign in below."}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="animate-shake mt-5 flex items-start gap-2.5 rounded-2xl border-[1.5px] border-line bg-[var(--pastel-coral)] px-4 py-3 text-sm font-semibold text-fg"
          >
            <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5 text-danger" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Field label="Email or Username" htmlFor="login-identifier">
            <Input
              id="login-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Email or username"
            />
          </Field>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-bold tracking-wide text-muted"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-bold text-primary hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
            />
          </div>

          <div className="pt-1">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              loadingText="Signing in..."
              className="px-8"
            >
              Sign in
            </Button>
          </div>
        </form>

        <p className="mt-5 text-sm text-muted">
          New here?{" "}
          <Link to="/register" className="font-extrabold text-fg hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
