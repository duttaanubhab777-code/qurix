import { useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../../services/auth.api.js";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setSubmitting(true);
    try {
      const res = await authApi.startHostedForgotPassword({
        email: email.trim().toLowerCase(),
        newPassword,
      });
      const verifyUrl = res?.data?.verifyUrl;
      if (verifyUrl) {
        window.location.href = verifyUrl;
        return;
      }
      // Generic anti-enumeration response (A8 / E6)
      setNotice(
        res?.message ||
          "If an account exists for that email, a password reset verification link has been prepared."
      );
      setSubmitting(false);
    } catch (err) {
      setError(getErrorMessage(err, "Could not start password reset"));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8 animate-fade-up">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-8 shadow-sm">
        <div className="text-center">
          <img src={qurixIcon} alt="Qurix" className="mx-auto h-16 w-16 object-contain" />
          <h1 className="mt-3 text-3xl font-extrabold text-[#0B1A4A]">Reset your password</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Enter your email and new password, then verify via Email Sender Hosted OTP.
          </p>
        </div>

        {notice && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{notice}</span>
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
              Registered Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              New Password (min 8 chars)
            </label>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0B1A4A] py-3.5 text-base font-bold text-white shadow-sm hover:bg-blue-900 disabled:opacity-60 transition-colors"
          >
            <ShieldCheckIcon className="w-5 h-5" />
            <span>
              {submitting ? "Redirecting to OTP Verify..." : "Continue to Verify OTP"}
            </span>
            <ArrowRightIcon className="w-5 h-5" />
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600">
          Remembered your password?{" "}
          <Link to="/login" className="font-bold text-blue-600 hover:underline">
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
