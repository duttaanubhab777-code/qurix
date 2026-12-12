import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
} from "../../components/ui/Icons.jsx";

export default function LoginPage() {
  const { login, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTo = location.state?.from?.pathname || "/dashboard";

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  const OTP_ERROR_MESSAGES = {
    expired: "Your verification link has expired. Please request a new one.",
    invalid_signature: "Verification signature was invalid. Please try again.",
    already_registered: "An account with that email or username already exists.",
    registration_closed: "New registrations are currently closed.",
    not_found: "No pending verification request was found. Please try again.",
    verification_failed: "Email verification failed. Please try again.",
  };

  const verifiedFlag = searchParams.get("verified");
  const rawOtpError = searchParams.get("otp_error");
  const otpError = rawOtpError && Object.prototype.hasOwnProperty.call(OTP_ERROR_MESSAGES, rawOtpError)
    ? OTP_ERROR_MESSAGES[rawOtpError]
    : "";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(otpError);
  const [submitting, setSubmitting] = useState(false);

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
      <div className="rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-8 shadow-sm">
        <div className="text-center">
          <img src={qurixIcon} alt="Qurix" className="mx-auto h-16 w-16 object-contain" />
          <h1 className="mt-3 text-3xl font-extrabold text-[#0B1A4A]">Welcome back</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Sign in with your email or username to continue practicing.
          </p>
        </div>

        {verifiedFlag && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              {verifiedFlag === "reset"
                ? "Password updated! Sign in with your new password."
                : "Email verified and account created! Sign in below."}
            </span>
          </div>
        )}

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Email or Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or username"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0B1A4A] py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60 transition-colors"
          >
            <span>{submitting ? "Signing in..." : "Sign In"}</span>
            <ArrowRightIcon className="w-5 h-5" />
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          New to Qurix?{" "}
          <Link to="/register" className="font-bold text-blue-600 hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
