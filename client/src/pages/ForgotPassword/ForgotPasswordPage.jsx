import { useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../../services/auth.api.js";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await authApi.startHostedForgotPassword({
        email: email.trim().toLowerCase(),
        newPassword,
      });
      const verifyUrl = res?.data?.verifyUrl;
      if (!verifyUrl) {
        throw new Error("Could not generate Hosted OTP reset link.");
      }
      window.location.href = verifyUrl;
    } catch (err) {
      setError(getErrorMessage(err, "Could not start password reset"));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8 animate-fade-up">
      <div className="rounded-3xl border border-slate-200 bg-white p-7 shadow-xs">
        <div className="text-center">
          <img src={qurixIcon} alt="Qurix" className="mx-auto h-14 w-14 object-contain" />
          <h1 className="mt-3 text-2xl font-bold text-[#0B1A4A]">Reset your password</h1>
          <p className="mt-1 text-sm text-slate-500">
            Enter your email and new password, then verify via Email Sender Hosted OTP.
          </p>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            <AlertTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Registered Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              New Password (min 8 chars)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B1A4A] py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60 transition-colors"
          >
            <ShieldCheckIcon className="w-4 h-4" />
            <span>
              {submitting ? "Redirecting to OTP Verify..." : "Continue to Verify OTP"}
            </span>
            <ArrowRightIcon className="w-4 h-4" />
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600">
          Remembered your password?{" "}
          <Link to="/login" className="font-semibold text-blue-600 hover:underline">
            Back to Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
