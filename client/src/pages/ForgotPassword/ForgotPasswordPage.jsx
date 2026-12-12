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
import {
  AlertTriangleIcon,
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
          <h1 className="mt-3 text-3xl font-extrabold text-brand">Reset your password</h1>
          <p className="mt-1.5 text-sm text-muted">
            Enter your email and new password, then verify via Email Sender Hosted OTP.
          </p>
        </div>

        {notice && (
          <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-success/35 bg-success/10 px-4 py-3 text-sm font-medium text-success">
            <CheckCircleIcon className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{notice}</span>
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
          <Field label="Registered Email" htmlFor="forgot-email">
            <Input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>

          <Field label="New Password (min 8 chars)" htmlFor="forgot-password">
            <PasswordInput
              id="forgot-password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new strong password"
            />
            <PasswordStrengthMeter password={newPassword} />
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
          Remembered your password?{" "}
          <Link to="/login" className="font-bold text-primary hover:underline">
            Back to Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
