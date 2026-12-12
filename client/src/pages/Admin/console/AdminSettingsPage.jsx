import { useCallback, useEffect, useState } from "react";
import { useToast } from "../../../context/ToastContext.jsx";
import { adminApi } from "../../../services/admin.api.js";
import { getErrorMessage } from "../../../utils/format.js";
import {
  Card,
  Button,
  Field,
  Input,
  Switch,
  Skeleton,
  ErrorState,
  ConfirmDialog,
} from "../../../components/ui/index.js";
import { ShieldCheckIcon, AlertTriangleIcon } from "../../../components/ui/Icons.jsx";

export default function AdminSettingsPage() {
  const toast = useToast();
  const [settings, setSettings] = useState({
    registrationOpen: true,
    maintenanceMode: false,
    maintenanceMessage:
      "Qurix is undergoing scheduled maintenance. Please check back shortly.",
    requireReviewForTeachers: true,
    allowSelfApprove: false,
    hideLeaderboardNames: false,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [syncOpen, setSyncOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const fetchSettings = useCallback(() => {
    setLoading(true);
    setError("");
    adminApi
      .getSettings()
      .then((res) => {
        if (res?.data?.settings) {
          setSettings((prev) => ({ ...prev, ...res.data.settings }));
        }
      })
      .catch((err) => setError(getErrorMessage(err, "Could not load settings")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        registrationOpen: Boolean(settings.registrationOpen),
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceMessage: settings.maintenanceMessage.trim(),
        requireReviewForTeachers: Boolean(settings.requireReviewForTeachers),
        allowSelfApprove: Boolean(settings.allowSelfApprove),
        hideLeaderboardNames: Boolean(settings.hideLeaderboardNames),
      };
      const res = await adminApi.updateSettings(payload);
      if (res?.data?.settings) {
        setSettings((prev) => ({ ...prev, ...res.data.settings }));
      }
      toast.success("Platform settings saved.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  const handleSyncSyllabus = async () => {
    setSyncing(true);
    try {
      const res = await adminApi.seedOfficialSyllabus();
      toast.success(res?.message || "Official syllabus synced.");
      setSyncOpen(false);
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not sync syllabus"));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6 animate-fade-up">
      <div className="flex items-center gap-2.5">
        <ShieldCheckIcon className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-extrabold text-fg sm:text-3xl">
            Platform Settings
          </h1>
          <p className="text-sm text-fg-muted">
            Super Admin controls for registration, maintenance mode, and moderation policies.
          </p>
        </div>
      </div>

      {error && (
        <ErrorState title="Could not load settings" description={error} onRetry={fetchSettings} />
      )}

      {loading ? (
        <Card className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : (
        <form onSubmit={handleSave}>
          <Card className="space-y-5">
            <Switch
              checked={settings.registrationOpen}
              onChange={(v) => setSettings((s) => ({ ...s, registrationOpen: v }))}
              label="Open New Registrations"
              description="When turned off, new student signups are blocked (existing users can still log in)."
            />

            <div className="border-t border-border pt-4 space-y-3">
              <Switch
                checked={settings.maintenanceMode}
                onChange={(v) => setSettings((s) => ({ ...s, maintenanceMode: v }))}
                label="Maintenance Mode"
                description="Temporarily pauses non-admin traffic and shows the banner below."
              />
              <Field label="Maintenance Banner Message" htmlFor="maint-msg">
                <Input
                  id="maint-msg"
                  type="text"
                  maxLength={300}
                  value={settings.maintenanceMessage}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, maintenanceMessage: e.target.value }))
                  }
                />
              </Field>
            </div>

            <div className="border-t border-border pt-4 space-y-4">
              <Switch
                checked={settings.requireReviewForTeachers}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, requireReviewForTeachers: v }))
                }
                label="Require Admin Review for Teacher Questions"
                description="Teacher-authored questions must pass review before going live."
              />
              <Switch
                checked={settings.allowSelfApprove}
                onChange={(v) => setSettings((s) => ({ ...s, allowSelfApprove: v }))}
                label="Allow Admins to Self-Approve Own Questions"
                description="Off by default for four-eyes review quality."
              />
              <Switch
                checked={settings.hideLeaderboardNames}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, hideLeaderboardNames: v }))
                }
                label="Anonymize Public Leaderboard Names"
                description="Replaces full names with handles across public leaderboards."
              />
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button type="submit" variant="primary" loading={saving}>
                Save Platform Settings
              </Button>
            </div>
          </Card>
        </form>
      )}

      {/* Danger Zone */}
      <Card className="border-danger/35 space-y-3">
        <div className="flex items-center gap-2 text-danger">
          <AlertTriangleIcon className="h-5 w-5" />
          <h2 className="text-base font-bold">Danger Zone &amp; Maintenance</h2>
        </div>
        <p className="text-xs text-fg-muted">
          Re-sync the official JEE, NEET, WBJEE &amp; Board subjects, chapters, exams, and blueprints (idempotent upsert).
        </p>
        <Button type="button" variant="danger" size="sm" onClick={() => setSyncOpen(true)}>
          Sync Official Syllabus
        </Button>
      </Card>

      <ConfirmDialog
        open={syncOpen}
        onClose={() => setSyncOpen(false)}
        onConfirm={handleSyncSyllabus}
        loading={syncing}
        tone="danger"
        title="Sync Official Syllabus & Blueprints?"
        description="This upserts official exams, subjects, chapters, and blueprints into MongoDB. Existing custom questions are preserved."
        confirmLabel="Run Syllabus Sync"
      />
    </div>
  );
}
