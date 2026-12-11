import { useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../../services/auth.api.js";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

export default function RegisterPage() {
  const [form, setForm] = useState({
    fullName: "",
    username: "",
    email: "",
    phone: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await authApi.startHostedRegister({
        fullName: form.fullName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        password: form.password,
      });

      const verifyUrl = res?.data?.verifyUrl;
      if (!verifyUrl) {
        throw new Error("Could not generate Hosted OTP verification link.");
      }

      // Zero-Proxy Hosted Verify: redirect browser straight to Email Sender Verify Page
      window.location.href = verifyUrl;
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 animate-fade-up">
      <div className="rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-8 shadow-sm">
        <div className="text-center">
          <img src={qurixIcon} alt="Qurix" className="mx-auto h-16 w-16 object-contain" />
          <h1 className="mt-3 text-3xl font-extrabold text-[#0B1A4A]">Create your account</h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Verify once via Email Sender Hosted OTP (Sync DM or Gmail).
          </p>
        </div>

        {error && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={form.fullName}
              onChange={update("fullName")}
              placeholder="Anubhab Dutta"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              minLength={3}
              pattern="[a-z0-9_]+"
              title="Lowercase letters, numbers, and underscore only"
              value={form.username}
              onChange={update("username")}
              placeholder="anubhab_01"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={update("email")}
              placeholder="you@example.com"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Phone (Optional, 10-digit Indian)
            </label>
            <input
              type="tel"
              value={form.phone}
              onChange={update("phone")}
              placeholder="9876543210"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none transition-all focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
              Password (min 8 chars)
            </label>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={update("password")}
              placeholder="Strong password"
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
          Already have an account?{" "}
          <Link to="/login" className="font-bold text-blue-600 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
