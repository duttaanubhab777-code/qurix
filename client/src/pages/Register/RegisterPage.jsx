import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { authApi } from "../../services/auth.api.js";
import { uploadApi } from "../../services/upload.api.js";
import { getErrorMessage } from "../../utils/format.js";
import qurixIcon from "../../assets/images/qurix-icon.png";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import Button from "../../components/ui/Button.jsx";
import {
  Card,
  Field,
  Input,
  Avatar,
  PasswordStrengthMeter,
} from "../../components/ui/Primitives.jsx";
import {
  AlertTriangleIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  XCircleIcon,
  CameraIcon,
  SparklesIcon,
  TrophyIcon,
  ChartBarIcon,
  CloseIcon,
} from "../../components/ui/Icons.jsx";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const sanitizeUsername = (raw = "") =>
  String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 30);

export const deriveUsernameFromEmail = (email = "") => {
  const localPart = String(email || "").split("@")[0] || "";
  return sanitizeUsername(localPart);
};

export default function RegisterPage() {
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    username: "",
    phone: "",
    password: "",
  });
  const [usernameEditedManually, setUsernameEditedManually] = useState(false);

  // Live username uniqueness state: idle | checking | available | taken | invalid
  const [usernameStatus, setUsernameStatus] = useState("idle");
  const [usernameMessage, setUsernameMessage] = useState("");

  // Avatar upload state (max 5MB)
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const fileInputRef = useRef(null);

  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Clean up object URL on unmount or preview change
  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  // Debounced live username uniqueness check
  useEffect(() => {
    const uname = form.username.trim();
    if (!uname) {
      setUsernameStatus("idle");
      setUsernameMessage("");
      return undefined;
    }
    if (uname.length < 3) {
      setUsernameStatus("invalid");
      setUsernameMessage("Minimum 3 characters required");
      return undefined;
    }

    let cancelled = false;
    setUsernameStatus("checking");
    setUsernameMessage("Checking availability...");

    const timer = window.setTimeout(async () => {
      try {
        const res = await authApi.checkUsername(uname);
        if (cancelled) return;
        const data = res?.data;
        if (data?.valid && data?.available) {
          setUsernameStatus("available");
          setUsernameMessage("Username is available");
        } else {
          setUsernameStatus("taken");
          setUsernameMessage(data?.reason || "Username is already taken");
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus("idle");
          setUsernameMessage("");
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [form.username]);

  const handleFieldChange = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const handleEmailChange = (e) => {
    const nextEmail = e.target.value;
    setForm((prev) => {
      const next = { ...prev, email: nextEmail };
      if (!usernameEditedManually) {
        next.username = deriveUsernameFromEmail(nextEmail);
      }
      return next;
    });
  };

  const handleUsernameChange = (e) => {
    const cleaned = sanitizeUsername(e.target.value);
    setUsernameEditedManually(cleaned.length > 0);
    setForm((prev) => ({ ...prev, username: cleaned }));
  };

  const handleAvatarSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarError("");

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setAvatarError("Please upload a JPG, PNG, or WEBP image.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Profile photo must be 5MB or smaller.");
      e.target.value = "";
      return;
    }

    const preview = typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : null;
    if (preview) setAvatarPreview(preview);

    setAvatarUploading(true);
    try {
      const res = await uploadApi.uploadAvatar(file);
      const uploadedUrl = res?.data?.asset?.secureUrl || res?.data?.asset?.url || null;
      if (!uploadedUrl) {
        throw new Error("Could not upload avatar image.");
      }
      setAvatarUrl(uploadedUrl);
    } catch (err) {
      setAvatarError(getErrorMessage(err, "Avatar upload failed. You can still register and add it later."));
      setAvatarUrl(null);
      setAvatarPreview(null);
    } finally {
      setAvatarUploading(false);
    }
  };

  const clearAvatar = () => {
    setAvatarUrl(null);
    setAvatarPreview(null);
    setAvatarError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (usernameStatus === "taken" || usernameStatus === "invalid") {
      setError(usernameMessage || "Please choose a valid, unique username.");
      return;
    }
    if (avatarUploading) {
      setError("Please wait a moment for your profile photo to finish uploading.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.startHostedRegister({
        fullName: form.fullName.trim(),
        username: sanitizeUsername(form.username),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        avatarUrl: avatarUrl || null,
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
    <div className="relative mx-auto max-w-5xl py-4 sm:py-8">
      {/* GPU-only ambient background orbs (auto-disabled in lite/off motion) */}
      <div
        aria-hidden="true"
        className="qurix-orb-a pointer-events-none absolute -top-10 -left-10 h-52 w-52 rounded-full bg-primary/14 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="qurix-orb-b pointer-events-none absolute -bottom-10 -right-8 h-56 w-56 rounded-full bg-info/14 blur-3xl"
      />

      <div className="relative grid gap-6 lg:grid-cols-12 lg:items-center">
        {/* Desktop Left Showcase Panel */}
        <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between rounded-3xl border border-line bg-surface p-8 shadow-sm animate-fade-up">
          <div>
            <div className="inline-flex items-center gap-3 rounded-2xl border border-line bg-surface-2/80 px-3.5 py-2">
              <img
                src={qurixIcon}
                alt="Qurix"
                width="36"
                height="36"
                className="h-9 w-9 rounded-xl bg-white p-1 object-contain shadow-2xs"
              />
              <div>
                <p className="font-display text-lg font-extrabold leading-none text-fg">
                  Qurix
                </p>
                <p className="text-[11px] font-bold text-muted">
                  Practice Smarter, Score Better
                </p>
              </div>
            </div>

            <h2 className="mt-6 font-display text-3xl font-extrabold leading-tight text-fg">
              Build your exam edge in minutes.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-muted">
              Adaptive JEE, WBJEE, NEET, and Board mock tests with instant KaTeX solutions,
              accuracy analytics, and live leaderboards.
            </p>

            <div className="mt-6 space-y-3">
              {[
                {
                  icon: SparklesIcon,
                  title: "Instant Smart Solutions",
                  desc: "Step-by-step math & concept breakdowns after every test.",
                },
                {
                  icon: ChartBarIcon,
                  title: "Subject & Topic Analytics",
                  desc: "Pinpoint weak chapters and track accuracy over time.",
                },
                {
                  icon: TrophyIcon,
                  title: "Streaks & Leaderboards",
                  desc: "Compete across Academic, Non-Academic, and Total ranks.",
                },
              ].map(({ icon: Icon, title, desc }, idx) => (
                <div
                  key={title}
                  style={{ "--si": idx + 1 }}
                  className="qurix-stagger-item qurix-card-hover flex items-start gap-3 rounded-2xl border border-line bg-surface-2/60 p-3.5"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/14 text-primary">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-fg">{title}</p>
                    <p className="text-xs text-muted">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-6 text-xs text-subtle">
            Verified via Email Sender Hosted OTP (Sync DM or Gmail).
          </p>
        </aside>

        {/* Registration Form Card (Mobile + Desktop) */}
        <Card className="lg:col-span-7 p-6 sm:p-8 shadow-sm animate-fade-up">
          {/* Header */}
          <div className="text-center">
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-2 shadow-sm ring-1 ring-black/8 lg:hidden">
              <img
                src={qurixIcon}
                alt="Qurix"
                width="44"
                height="44"
                decoding="async"
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-extrabold text-brand sm:text-3xl">
              Create your account
            </h1>
            <p className="mt-1 text-xs text-muted sm:text-sm">
              Set up your profile &amp; verify once via Hosted OTP.
            </p>
          </div>

          {/* Interactive Avatar Picker (Max 5MB) */}
          <div
            style={{ "--si": 1 }}
            className="qurix-stagger-item mt-5 flex flex-col items-center"
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                aria-label="Upload profile photo"
                className="group relative rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
              >
                <Avatar
                  key={avatarPreview || avatarUrl || "empty"}
                  src={avatarPreview || avatarUrl}
                  name={form.fullName || form.username || "Q"}
                  size="xl"
                  ring
                  className="qurix-avatar-pop"
                />
                <span className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-primary text-primary-fg shadow-md transition-transform duration-150 group-hover:scale-110">
                  <CameraIcon className="h-4 w-4" />
                </span>
              </button>

              {(avatarPreview || avatarUrl) && !avatarUploading && (
                <button
                  type="button"
                  onClick={clearAvatar}
                  aria-label="Remove profile photo"
                  className="qurix-status-pop absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-xs hover:bg-danger hover:text-white transition-colors"
                >
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="reg-avatar-input"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarSelect}
              className="hidden"
            />

            <p className="mt-2 text-xs font-semibold text-muted">
              {avatarUploading
                ? "Uploading photo..."
                : avatarUrl
                  ? "Profile photo ready!"
                  : "Add profile photo (optional, max 5MB)"}
            </p>
            {avatarError && (
              <p role="alert" className="mt-1 text-xs font-semibold text-danger animate-shake">
                {avatarError}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="animate-shake mt-4 flex items-start gap-2.5 rounded-2xl border border-danger/35 bg-danger/10 px-4 py-3 text-sm font-medium text-danger"
            >
              <AlertTriangleIcon className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div style={{ "--si": 2 }} className="qurix-stagger-item">
                <Field label="Full Name" htmlFor="reg-full-name">
                  <Input
                    id="reg-full-name"
                    type="text"
                    required
                    minLength={2}
                    value={form.fullName}
                    onChange={handleFieldChange("fullName")}
                    placeholder="Anubhab Dutta"
                  />
                </Field>
              </div>

              <div style={{ "--si": 3 }} className="qurix-stagger-item">
                <Field label="Email Address" htmlFor="reg-email">
                  <Input
                    id="reg-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={handleEmailChange}
                    placeholder="you@gmail.com"
                  />
                </Field>
              </div>
            </div>

            {/* Username with instant lowercase, [a-z0-9_-], and live ✓ / ✗ check */}
            <div style={{ "--si": 4 }} className="qurix-stagger-item">
              <Field
                label="Username"
                htmlFor="reg-username"
                hint={
                  usernameStatus === "idle"
                    ? "Auto-filled from email • lowercase letters, numbers, _ and - only"
                    : ""
                }
              >
                <div className="relative">
                  <Input
                    id="reg-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    pattern="[a-z0-9_-]+"
                    title="Lowercase letters, numbers, underscore (_), and dash (-) only"
                    hasError={usernameStatus === "taken" || usernameStatus === "invalid"}
                    value={form.username}
                    onChange={handleUsernameChange}
                    placeholder="anubhab_01"
                    className="pr-11 font-mono"
                  />

                  {/* Right status icon: Spinner / Green Check / Red Cross */}
                  <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center">
                    {usernameStatus === "checking" && (
                      <span
                        aria-label="Checking username"
                        className="h-4.5 w-4.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
                      />
                    )}
                    {usernameStatus === "available" && (
                      <CheckCircleIcon
                        key="available"
                        className="qurix-status-pop h-5 w-5 text-success"
                      />
                    )}
                    {(usernameStatus === "taken" || usernameStatus === "invalid") && (
                      <XCircleIcon
                        key="taken"
                        className="qurix-status-pop h-5 w-5 text-danger"
                      />
                    )}
                  </span>
                </div>

                {usernameMessage && (
                  <p
                    role={usernameStatus === "taken" || usernameStatus === "invalid" ? "alert" : "status"}
                    className={`mt-1.5 flex items-center gap-1 text-xs font-bold ${
                      usernameStatus === "available"
                        ? "text-success"
                        : usernameStatus === "checking"
                          ? "text-muted"
                          : "text-danger"
                    }`}
                  >
                    <span>{usernameMessage}</span>
                  </p>
                )}
              </Field>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div style={{ "--si": 5 }} className="qurix-stagger-item">
                <Field label="Phone (Optional, 10-digit)" htmlFor="reg-phone">
                  <Input
                    id="reg-phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleFieldChange("phone")}
                    placeholder="9876543210"
                  />
                </Field>
              </div>

              <div style={{ "--si": 6 }} className="qurix-stagger-item">
                <Field label="Password (min 8 chars)" htmlFor="reg-password">
                  <PasswordInput
                    id="reg-password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleFieldChange("password")}
                    placeholder="Strong password"
                  />
                </Field>
              </div>
            </div>

            {form.password && (
              <div className="animate-fade-up">
                <PasswordStrengthMeter password={form.password} />
              </div>
            )}

            <div style={{ "--si": 7 }} className="qurix-stagger-item pt-1">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={submitting}
                disabled={
                  avatarUploading ||
                  usernameStatus === "taken" ||
                  usernameStatus === "invalid"
                }
                loadingText="Redirecting to OTP Verify..."
                icon={ShieldCheckIcon}
                className="w-full"
              >
                Continue to Verify OTP
              </Button>
            </div>
          </form>

          <p className="mt-5 text-center text-sm text-muted">
            Already have an account?{" "}
            <Link to="/login" className="font-bold text-primary hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
