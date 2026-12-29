import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.jsx";
import { useTheme } from "../../context/ThemeContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useMotionMode } from "../../hooks/useMotion.js";
import { userApi } from "../../services/user.api.js";
import { authApi } from "../../services/auth.api.js";
import { catalogueApi } from "../../services/catalogue.api.js";
import { curriculumApi } from "../../services/curriculum.api.js";
import {
  extractId,
  getEligibleBoardsForClasses,
  resolveSmartBoardOnClassChange,
  getMatchingCurriculumVersions,
  getEligibleExamsForContext,
} from "../../utils/curriculumIntelligence.js";
import { uploadApi } from "../../services/upload.api.js";
import { formatDateIST, getErrorMessage } from "../../utils/format.js";
import {
  Card,
  Badge,
  Button,
  Field,
  Input,
  Switch,
  Segmented,
  Avatar,
  Skeleton,
  ConfirmDialog,
  PopupSelect,
  PasswordInput,
  PasswordStrengthMeter,
  MascotBanner,
} from "../../components/ui/index.js";
import {
  ShieldCheckIcon,
  SunIcon,
  MoonIcon,
  CameraIcon,
  CloseIcon,
  LogOutIcon,
  SparklesIcon,
  CheckIcon,
  PlusIcon,
} from "../../components/ui/Icons.jsx";

const LANGUAGE_OPTIONS = [
  { value: "EN", label: "English (EN)", sublabel: "Default exam interface" },
  { value: "BN", label: "বাংলা (BN)", sublabel: "Bengali questions & boards" },
];

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const THEME_OPTIONS = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const MOTION_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "full", label: "Full" },
  { value: "reduced", label: "Reduced" },
];

const CLASS_LEVEL_OPTIONS = [
  "6",
  "7",
  "8",
  "9",
  "10",
  "11",
  "12",
  "Dropper",
];

export default function ProfilePage() {
  const { user, refreshUser, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { motionPref, motionMode, setMotionPref } = useMotionMode(
    user?.preferences?.motion
  );
  const toast = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef(null);
  const [phone, setPhone] = useState(user?.phone || "");
  const [language, setLanguage] = useState(user?.preferences?.language || "EN");
  const [classLevels, setClassLevels] = useState(user?.classLevels || []);
  const [targetExamIds, setTargetExamIds] = useState(
    (user?.targetExamIds || []).map((id) => (typeof id === "object" ? id._id : id))
  );
  const [leaderboardOptOut, setLeaderboardOptOut] = useState(
    Boolean(user?.leaderboardOptOut)
  );
  const [exams, setExams] = useState([]);
  const [boards, setBoards] = useState([]);
  const [publishedVersions, setPublishedVersions] = useState([]);
  const [boardId, setBoardId] = useState(
    user?.curriculumProfile?.boardId?._id || user?.curriculumProfile?.boardId || ""
  );
  const [curriculumVersionId, setCurriculumVersionId] = useState(
    user?.curriculumProfile?.curriculumVersionId?._id ||
      user?.curriculumProfile?.curriculumVersionId ||
      ""
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const location = useLocation();
  useEffect(() => {
    const id = location.state?.section;
    if (id) document.getElementById(`profile-section-${id}`)?.scrollIntoView?.({ block: "center" });
  }, [location.key]);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const loadSessions = useCallback(() => {
    setSessionsLoading(true);
    authApi
      .listSessions()
      .then((res) => {
        setSessions(res?.data?.sessions || []);
      })
      .catch(() => setSessions([]))
      .finally(() => setSessionsLoading(false));
  }, []);

  useEffect(() => {
    userApi
      .getProfile()
      .then((res) => {
        const u = res?.data?.user;
        if (u) {
          setFullName(u.fullName || "");
          setAvatarUrl(u.avatarUrl || null);
          setPhone(u.phone || "");
          setLanguage(u.preferences?.language || "EN");
          setClassLevels(u.classLevels || []);
          setTargetExamIds(
            (u.targetExamIds || []).map((id) => (typeof id === "object" ? id._id : id))
          );
          setLeaderboardOptOut(Boolean(u.leaderboardOptOut));
          setBoardId(u.curriculumProfile?.boardId?._id || u.curriculumProfile?.boardId || "");
          setCurriculumVersionId(
            u.curriculumProfile?.curriculumVersionId?._id ||
              u.curriculumProfile?.curriculumVersionId ||
              ""
          );
        }
      })
      .catch(() => {});

    catalogueApi
      .listExams({ isActive: true, limit: 50 })
      .then((res) => setExams(res?.data?.exams || []))
      .catch(() => {});
    curriculumApi
      .getStudentCatalog()
      .then((res) => {
        setBoards(res?.data?.boards || []);
        setPublishedVersions(res?.data?.publishedVersions || []);
      })
      .catch(() => {});

    loadSessions();
  }, [loadSessions]);

  const [showAllProfileExams, setShowAllProfileExams] = useState(false);

  const eligibleProfileBoards = getEligibleBoardsForClasses(boards, classLevels, publishedVersions);
  const matchingProfileVersions = getMatchingCurriculumVersions(publishedVersions, {
    boardId,
    classLevels,
  });
  const { eligibleExams: eligibleProfileExams, hiddenCount: hiddenProfileExamCount, modeHint: profileExamHint } =
    getEligibleExamsForContext(exams, {
      classLevels,
      boardId,
      boards,
      showAllExams: showAllProfileExams,
    });

  const toggleClassLevel = (cls) => {
    setClassLevels((prev) => {
      const next = prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls].slice(0, 5);
      const nextBoard = resolveSmartBoardOnClassChange(boardId, next, boards, publishedVersions);
      if (nextBoard !== boardId) {
        setBoardId(nextBoard);
        const nextVers = getMatchingCurriculumVersions(publishedVersions, {
          boardId: nextBoard,
          classLevels: next,
        });
        setCurriculumVersionId(nextVers[0] ? extractId(nextVers[0]) : "");
      }
      return next;
    });
  };

  const toggleExam = (id) => {
    setTargetExamIds((prev) =>
      prev.includes(id) ? prev.filter((e) => e !== id) : [...prev, id].slice(0, 10)
    );
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      toast.error("Please select a JPG, PNG, or WEBP image.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Profile photo must be 5MB or smaller.");
      e.target.value = "";
      return;
    }
    setAvatarUploading(true);
    try {
      const up = await uploadApi.uploadAvatar(file);
      const nextUrl = up?.data?.asset?.secureUrl || up?.data?.asset?.url;
      if (!nextUrl) throw new Error("Upload did not return an image URL.");
      await userApi.updateProfile({ avatarUrl: nextUrl });
      setAvatarUrl(nextUrl);
      if (refreshUser) await refreshUser();
      toast.success("Profile photo updated!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not upload profile photo"));
    } finally {
      setAvatarUploading(false);
      e.target.value = "";
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarUploading(true);
    try {
      await userApi.updateProfile({ avatarUrl: null });
      setAvatarUrl(null);
      if (refreshUser) await refreshUser();
      toast.success("Profile photo removed.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not remove profile photo"));
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleThemeChange = (nextTheme) => {
    setTheme(nextTheme);
    userApi.updateProfile({ preferences: { theme: nextTheme } }).catch(() => {});
  };

  const handleMotionChange = (nextMotion) => {
    setMotionPref(nextMotion);
    userApi.updateProfile({ preferences: { motion: nextMotion } }).catch(() => {});
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await userApi.updateProfile({
        fullName: fullName.trim(),
        phone: phone.trim() || null,
        classLevels,
        targetExamIds,
        curriculumProfile: (() => {
          const matchedVer = publishedVersions.find(
            (v) => extractId(v) === String(curriculumVersionId)
          );
          return {
            boardId: extractId(matchedVer?.boardId) || boardId || null,
            classId: extractId(matchedVer?.classId) || null,
            academicSessionId: extractId(matchedVer?.academicSessionId) || null,
            curriculumVersionId: curriculumVersionId || null,
          };
        })(),
        leaderboardOptOut,
        preferences: { language, theme, motion: motionPref },
      });
      if (typeof document !== "undefined") {
        document.documentElement.lang = language === "BN" ? "bn" : "en";
      }
      if (refreshUser) await refreshUser();
      toast.success("Profile & preferences saved.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update profile"));
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      await userApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password updated. Other active sessions were signed out.");
      loadSessions();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not change password"));
    } finally {
      setPwSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    try {
      await authApi.logoutAll();
      toast.success("Signed out of all devices.");
      if (logout) await logout();
      navigate("/login");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not sign out everywhere"));
    } finally {
      setLoggingOutAll(false);
      setLogoutAllOpen(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-up">
      {/* Header with Interactive Avatar Upload (max 5MB) */}
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative">
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            disabled={avatarUploading}
            aria-label="Change profile photo"
            className="group relative rounded-full focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-primary/40"
          >
            <Avatar
              src={avatarUrl || user?.avatarUrl}
              name={user?.fullName || "User"}
              size="xl"
              ring
            />
            <span className="absolute -bottom-0.5 -right-0.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-surface bg-primary text-primary-fg shadow-md transition-transform duration-150 group-hover:scale-110">
              <CameraIcon className="h-3.5 w-3.5" />
            </span>
          </button>
          {(avatarUrl || user?.avatarUrl) && !avatarUploading && (
            <button
              type="button"
              onClick={handleRemoveAvatar}
              aria-label="Remove profile photo"
              title="Remove photo"
              className="absolute -top-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-xs hover:bg-danger hover:text-white transition-colors"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          )}
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarUpload}
            className="hidden"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-extrabold text-fg sm:text-3xl">
              Account &amp; Profile
            </h1>
            {user?.role && <Badge tone="primary">{user.role.replace("_", " ")}</Badge>}
          </div>
          <p className="truncate text-sm text-fg-muted">
            @{user?.username} • {user?.email}
          </p>
          <p className="mt-1 text-xs text-subtle">
            {avatarUploading ? "Uploading photo..." : "Tap your avatar to update photo (max 5MB)"}
          </p>
        </div>
      </div>

      {/* Appearance & Motion */}
      <Card id="profile-section-appearance" className="space-y-5">
        <div className="flex items-center gap-2">
          <SparklesIcon className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-bold text-fg">Appearance &amp; Motion</h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-fg-muted">
              {theme === "dark" ? (
                <MoonIcon className="h-3.5 w-3.5" />
              ) : (
                <SunIcon className="h-3.5 w-3.5" />
              )}
              <span>Theme</span>
            </div>
            <Segmented
              options={THEME_OPTIONS}
              value={theme}
              onChange={handleThemeChange}
              className="w-full"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-fg-muted">
              <span>Animations</span>
              <span className="font-mono text-[10px] lowercase text-fg-subtle">
                active: {motionMode}
              </span>
            </div>
            <Segmented
              options={MOTION_OPTIONS}
              value={motionPref}
              onChange={handleMotionChange}
              className="w-full"
            />
          </div>
        </div>
      </Card>

      {/* Personal Details + Target Exams */}
      <form onSubmit={handleSaveProfile}>
        <Card id="profile-section-details" className="space-y-5">
          <h2 className="text-lg font-bold text-fg">Personal Details &amp; Goals</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full Name" htmlFor="profile-fullname">
              <Input
                id="profile-fullname"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>

            <Field label="Phone (Indian)" htmlFor="profile-phone">
              <Input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
              />
            </Field>
          </div>

          <div className="max-w-xs">
            <PopupSelect
              label="Preferred Language"
              value={language}
              onChange={setLanguage}
              options={LANGUAGE_OPTIONS}
            />
          </div>

          {boards.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <PopupSelect
                label="Education Board"
                value={boardId}
                onChange={(nextBoardId) => {
                  setBoardId(nextBoardId);
                  const nextVers = getMatchingCurriculumVersions(publishedVersions, {
                    boardId: nextBoardId,
                    classLevels,
                  });
                  setCurriculumVersionId(nextVers[0] ? extractId(nextVers[0]) : "");
                }}
                options={[
                  { value: "", label: "None / Competitive Focus" },
                  ...eligibleProfileBoards.map((b) => ({
                    value: b._id,
                    label: `${b.shortName || b.code} — ${b.name}`,
                    sublabel: b.state ? `${b.boardType} · ${b.state}` : b.boardType,
                  })),
                ]}
                placeholder="Select your board..."
                searchable
              />
              <PopupSelect
                label="Active Curriculum / Syllabus Version"
                value={curriculumVersionId}
                onChange={setCurriculumVersionId}
                options={[
                  { value: "", label: "Auto / All Published Syllabuses" },
                  ...(boardId ? matchingProfileVersions : publishedVersions)
                    .map((v) => ({
                      value: v._id,
                      label: v.versionLabel,
                      sublabel: `${v.classId?.name || ""} · Session ${v.academicSessionId?.name || ""}`,
                    })),
                ]}
                placeholder="Select syllabus version..."
                searchable
              />
            </div>
          )}

          {/* Class Levels */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wide text-fg-muted">
              Class / Stage
            </p>
            <div className="flex flex-wrap gap-2">
              {CLASS_LEVEL_OPTIONS.map((cls) => {
                const active = classLevels.includes(cls);
                return (
                  <button
                    key={cls}
                    type="button"
                    onClick={() => toggleClassLevel(cls)}
                    className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-primary bg-primary-soft text-primary"
                        : "border-border bg-surface text-fg-muted hover:bg-surface-2"
                    }`}
                  >
                    {active ? <CheckIcon className="h-3.5 w-3.5 inline mr-1" /> : <PlusIcon className="h-3.5 w-3.5 inline mr-1" />}
                    {cls}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Target Exams */}
          {exams.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-fg-muted">
                  Target Exams
                </p>
                {hiddenProfileExamCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllProfileExams((v) => !v)}
                    className="text-xs font-bold text-primary hover:underline"
                  >
                    {showAllProfileExams ? "Filter by class & board" : `Show all exams (+${hiddenProfileExamCount})`}
                  </button>
                )}
              </div>
              {profileExamHint && (
                <p className="text-[11px] font-medium text-fg-muted">{profileExamHint}</p>
              )}
              <div className="flex flex-wrap gap-2">
                {eligibleProfileExams.map((ex) => {
                  const active = targetExamIds.includes(ex._id);
                  return (
                    <button
                      key={ex._id}
                      type="button"
                      onClick={() => toggleExam(ex._id)}
                      className={`min-h-9 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                        active
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-surface text-fg-muted hover:bg-surface-2"
                      }`}
                    >
                      {active ? <CheckIcon className="h-3.5 w-3.5 inline mr-1" /> : <PlusIcon className="h-3.5 w-3.5 inline mr-1" />}
                      {ex.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Leaderboard Privacy */}
          <div className="border-t border-border pt-4">
            <Switch
              checked={leaderboardOptOut}
              onChange={setLeaderboardOptOut}
              label="Hide my name from public leaderboards"
              description="Your points and streaks still track privately on your dashboard."
            />
          </div>

          <div className="flex justify-end pt-1">
            <Button type="submit" variant="primary" loading={saving}>
              Save Changes
            </Button>
          </div>
        </Card>
      </form>

      {/* Change Password */}
      <form onSubmit={handlePasswordChange}>
        <Card id="profile-section-password" className="space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-bold text-fg">Change Password</h2>
              <p className="text-xs text-fg-muted">
                Updating your password signs out all other active devices.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current Password" htmlFor="pw-current">
              <PasswordInput
                id="pw-current"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
              />
            </Field>
            <Field label="New Password" htmlFor="pw-new">
              <PasswordInput
                id="pw-new"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 characters"
              />
              {newPassword && <PasswordStrengthMeter password={newPassword} />}
            </Field>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="submit" variant="primary" loading={pwSaving}>
              Update Password
            </Button>
          </div>
        </Card>
      </form>

      {/* Active Sessions */}
      <Card id="profile-section-sessions" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-fg">Active Sessions</h2>
            <p className="text-xs text-fg-muted">
              Devices currently signed in to your Qurix account.
            </p>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            leftIcon={<LogOutIcon className="h-4 w-4" />}
            onClick={() => setLogoutAllOpen(true)}
          >
            Log out everywhere
          </Button>
        </div>

        {sessionsLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-fg-muted">No active session metadata available.</p>
        ) : (
          <div className="divide-y divide-border rounded-2xl border border-border">
            {sessions.map((s, idx) => (
              <div
                key={s._id || s.id || idx}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold text-fg">
                    {s.userAgent || "Web Browser Session"}
                  </p>
                  <p className="text-fg-muted">
                    {s.ipAddress ? `IP: ${s.ipAddress} • ` : ""}
                    Signed in {formatDateIST(s.createdAt)}
                  </p>
                </div>
                {s.isCurrent && <Badge tone="success">Current</Badge>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={logoutAllOpen}
        onClose={() => setLogoutAllOpen(false)}
        onConfirm={handleLogoutAll}
        loading={loggingOutAll}
        tone="danger"
        title="Log out of all devices?"
        description="This immediately revokes every active session including this browser. You will need to sign in again."
        confirmLabel="Log out everywhere"
      />
    </div>
  );
}
