import { useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../../services/auth.api.js";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import Button from "../../components/ui/Button.jsx";
import {
  Card,
  Field,
  Input,
  PasswordStrengthMeter,
} from "../../components/ui/Primitives.jsx";
import { AlertTriangleIcon, ShieldCheckIcon } from "../../components/ui/Icons.jsx";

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

      window.location.href = verifyUrl;
    } catch (err) {
      setError(getErrorMessage(err, "Registration failed"));
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 animate-fade-up">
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
          <h1 className="mt-3 text-3xl font-extrabold text-brand">Create your account</h1>
          <p className="mt-1.5 text-sm text-muted">
            Verify once via Email Sender Hosted OTP (Sync DM or Gmail).
          </p>
        </div>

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
          <Field label="Full Name" htmlFor="reg-full-name">
            <Input
              id="reg-full-name"
              type="text"
              required
              minLength={2}
              value={form.fullName}
              onChange={update("fullName")}
              placeholder="Anubhab Dutta"
            />
          </Field>

          <Field
            label="Username"
            htmlFor="reg-username"
            hint="Lowercase letters, numbers, and underscore only"
          >
            <Input
              id="reg-username"
              type="text"
              required
              minLength={3}
              pattern="[a-z0-9_]+"
              title="Lowercase letters, numbers, and underscore only"
              value={form.username}
              onChange={update("username")}
              placeholder="anubhab_01"
            />
          </Field>

          <Field label="Email Address" htmlFor="reg-email">
            <Input
              id="reg-email"
              type="email"
              required
              value={form.email}
              onChange={update("email")}
              placeholder="you@example.com"
            />
          </Field>

          <Field label="Phone (Optional, 10-digit Indian)" htmlFor="reg-phone">
            <Input
              id="reg-phone"
              type="tel"
              value={form.phone}
              onChange={update("phone")}
              placeholder="9876543210"
            />
          </Field>

          <Field label="Password (min 8 chars)" htmlFor="reg-password">
            <PasswordInput
              id="reg-password"
              required
              minLength={8}
              autoComplete="new-password"
              value={form.password}
              onChange={update("password")}
              placeholder="Strong password"
            />
            <PasswordStrengthMeter password={form.password} />
          </Field>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            loadingText="Redirecting to OTP Verify..."
            icon={ShieldCheckIcon}
            className="w-full"
          >
            Continue to Verify OTP
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          Already have an account?{" "}
          <Link to="/login" className="font-bold text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
