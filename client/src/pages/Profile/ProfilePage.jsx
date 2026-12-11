import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { userApi } from "../../services/user.api.js";
import { getErrorMessage } from "../../utils/format.js";
import PopupSelect from "../../components/ui/PopupSelect.jsx";
import PasswordInput from "../../components/ui/PasswordInput.jsx";
import {
  UserIcon,
  CheckCircleIcon,
  AlertTriangleIcon,
  ShieldCheckIcon,
} from "../../components/ui/Icons.jsx";

const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)", sublabel: "Default exam interface" },
  { value: "BN", label: "বাংলা (BN)", sublabel: "Bengali questions & boards" },
];

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [language, setLanguage] = useState(user?.preferences?.language || "EN");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [notice, setNotice] = useState({ type: "", text: "" });

  useEffect(() => {
    userApi
      .getProfile()
      .then((res) => {
        const u = res?.data?.user;
        if (u) {
          setFullName(u.fullName || "");
          setPhone(u.phone || "");
          setLanguage(u.preferences?.language || "EN");
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    setSaving(true);
    try {
      await userApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        preferences: { language },
      });
      if (refreshUser) await refreshUser();
      setNotice({ type: "success", text: "Profile updated successfully." });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not update profile") });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setNotice({ type: "", text: "" });
    setPwSaving(true);
    try {
      await userApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setNotice({ type: "success", text: "Password changed successfully." });
    } catch (err) {
      setNotice({ type: "error", text: getErrorMessage(err, "Could not change password") });
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-up">
      <div className="flex items-center gap-3.5">
        <div className="flex h-13 w-13 items-center justify-center rounded-2xl bg-[#0B1A4A] text-white shadow-sm">
          <UserIcon className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1A4A]">
            Account &amp; Profile
          </h1>
          <p className="text-sm text-slate-600">
            @{user?.username} • {user?.email}
          </p>
        </div>
      </div>

      {notice.text && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border p-4 text-sm font-medium ${
            notice.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {notice.type === "error" ? (
            <AlertTriangleIcon className="h-5 w-5 shrink-0" />
          ) : (
            <CheckCircleIcon className="h-5 w-5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <h2 className="text-lg font-bold text-[#0B1A4A]">Personal Details</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Full Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Phone (Indian)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-[15px] outline-none focus:border-blue-600 focus:ring-3 focus:ring-blue-100"
            />
          </div>
        </div>

        <div className="max-w-xs">
          <PopupSelect
            label="Preferred Language"
            value={language}
            onChange={setLanguage}
            options={LANGUAGE_OPTIONS}
          />
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="rounded-2xl bg-[#0B1A4A] px-6 py-3 text-sm font-bold text-white shadow-xs hover:bg-blue-900 disabled:opacity-50 transition-colors"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>

      <form
        onSubmit={handlePasswordChange}
        className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <ShieldCheckIcon className="h-5 w-5 text-blue-600" />
          <h2 className="text-lg font-bold text-[#0B1A4A]">Change Password</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              Current Password
            </label>
            <PasswordInput
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-600">
              New Password
            </label>
            <PasswordInput
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={pwSaving}
            className="rounded-2xl bg-blue-600 px-6 py-3 text-sm font-bold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {pwSaving ? "Updating..." : "Update Password"}
          </button>
        </div>
      </form>
    </div>
  );
}
