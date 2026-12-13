import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import Button from "../../components/ui/Button.jsx";
import { Card, Field, Input } from "../../components/ui/Primitives.jsx";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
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

  // Synchronously redirect authenticated users without ever painting the Sign In form
  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  // Never flash the Sign In form while verifying an existing HttpOnly cookie session
  if (authLoading) {
    return (
      <div
        className="flex min-h-[50vh] items-center justify-center"
        aria-label="Checking session"
      >
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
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
    <div className="mx-auto max-w-md py-8 animate-fade-up">
      <Card className="p-7 sm:p-8 shadow-sm">
        <div className="text-center">
          <img
            src={qurixIcon}
            alt="Qurix"
            width="64"
            height="64"
            decoding="async"
            className="mx-auto h-16 w-16 object-contain"
          />
          <h1 className="mt-3 text-3xl font-extrabold text-brand">Welcome back</h1>
          <p className="mt-1.5 text-sm text-muted">
            Sign in with your email or username to continue practicing.
          </p>
        </div>

        {verifiedFlag && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-success/35 bg-success/10 px-4 py-3 text-sm font-medium text-success">
            <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" />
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
            className="animate-shake mt-5 flex items-start gap-2.5 rounded-2xl border border-danger/35 bg-danger/10 px-4 py-3 text-sm font-medium text-danger"
          >
            <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <Field label="Email or Username" htmlFor="login-identifier">
            <Input
              id="login-identifier"
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or username"
            />
          </Field>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-bold uppercase tracking-wide text-muted"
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
              placeholder="Enter your password"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            loadingText="Signing in..."
            icon={ArrowRightIcon}
            className="w-full"
          >
            Sign In
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          New to Qurix?{" "}
          <Link to="/register" className="font-bold text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
