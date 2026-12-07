import {
  AlertTriangle,
  CheckCircle2,
  Download,
  KeyRound,
  Lock,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { portalApi, setInstructorToken } from '../api/client';
import type { BackupPayload, PortalState } from '../types';
import { downloadBackupJson } from '../utils/portalHelpers';

interface BackupSettingsTabProps {
  state: PortalState;
  isInstructor: boolean;
  onStateUpdated: (nextState: PortalState, message: string) => void;
}

export function BackupSettingsTab({
  state,
  isInstructor,
  onStateUpdated,
}: BackupSettingsTabProps) {
  const [courseTitle, setCourseTitle] = useState(state.courseTitle);
  const [semesterLabel, setSemesterLabel] = useState(state.semesterLabel);
  const [teachersText, setTeachersText] = useState(state.teachers.join(', '));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const [pendingBackup, setPendingBackup] = useState<BackupPayload | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const teachers = teachersText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const next = await portalApi.updateCourse({
        courseTitle,
        semesterLabel,
        teachers,
      });
      onStateUpdated(next, 'Course configuration saved.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.trim().length < 4) {
      setError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setPwBusy(true);
    try {
      const res = await portalApi.changePassword({
        currentPassword,
        newPassword: newPassword.trim(),
      });
      setInstructorToken(res.token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onStateUpdated(res.state, 'Instructor password changed successfully.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPwBusy(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as BackupPayload;
        if (
          !parsed ||
          typeof parsed.courseTitle !== 'string' ||
          !Array.isArray(parsed.students) ||
          !Array.isArray(parsed.pairs) ||
          !Array.isArray(parsed.checkpoints)
        ) {
          throw new Error(
            'Invalid backup file. Expected courseTitle, students, pairs, and checkpoints.'
          );
        }
        setPendingBackup(parsed);
      } catch (err) {
        setPendingBackup(null);
        setError((err as Error).message || 'Could not parse JSON backup file.');
      }
    };
    reader.readAsText(file);
  }

  async function handleConfirmImport() {
    if (!pendingBackup) return;
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.importBackup(pendingBackup);
      setPendingBackup(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onStateUpdated(
        next,
        `Imported backup for "${next.courseTitle}" (${next.students.length} students, ${next.pairs.length} groups).`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.resetDefaults();
      setConfirmReset(false);
      setCourseTitle(next.courseTitle);
      setSemesterLabel(next.semesterLabel);
      setTeachersText(next.teachers.join(', '));
      onStateUpdated(next, 'Portal reset to default ICT-Lab (C) roster and checkpoints.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Instructor Password Settings (Instructor Only) */}
      {isInstructor && (
        <form
          onSubmit={handleChangePassword}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-teal-700" />
                Instructor Security &amp; Password
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Instructor View is always password-protected. Update your password below.
              </p>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
              <Lock className="w-3.5 h-3.5" />
              Protected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Current Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                New Password
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 4 characters..."
                minLength={4}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat new password..."
                minLength={4}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pwBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {pwBusy ? 'Updating...' : 'Change Password'}
            </button>
          </div>
        </form>
      )}

      {/* JSON Export & Import */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">JSON Backup &amp; Restore</h1>
          <p className="text-sm text-slate-600 mt-1">
            Export the full course state (students, 3-member groups, website proposals, and checkpoints) as a portable JSON backup, or restore from an existing backup file.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Export Course Backup</h2>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {state.students.length} students · {state.pairs.length} groups ·{' '}
                {state.checkpoints.length} checkpoints
              </p>
            </div>
            <button
              type="button"
              onClick={() => downloadBackupJson(state)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download JSON Backup
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Import Backup File</h2>
              <p className="text-xs text-slate-500 mt-1">
                {isInstructor
                  ? 'Supports standard course backup JSON exports.'
                  : 'Unlock Instructor View to restore from a backup file.'}
              </p>
            </div>
            <label
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
                isInstructor
                  ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100 cursor-pointer'
                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Upload className="w-4 h-4" />
              Select JSON File
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                disabled={!isInstructor}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {pendingBackup && isInstructor && (
          <div className="p-4 rounded-lg border border-teal-200 bg-teal-50/60 space-y-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <div className="text-sm text-slate-800">
                <p className="font-semibold">
                  Ready to import &ldquo;{pendingBackup.courseTitle}&rdquo;
                </p>
                <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                  {pendingBackup.students.length} students · {pendingBackup.pairs.length} groups ·{' '}
                  {pendingBackup.checkpoints.length} checkpoints
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmImport}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
              >
                {busy ? 'Importing...' : 'Replace Current Data & Import'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingBackup(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Course Settings (Instructor Only) */}
      {isInstructor && (
        <>
          <form
            onSubmit={handleSaveSettings}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">Course Configuration</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Update course header details and lab instructor names.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Course Title
                </label>
                <input
                  type="text"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Semester Label
                </label>
                <input
                  type="text"
                  value={semesterLabel}
                  onChange={(e) => setSemesterLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Lab Instructors (comma-separated)
              </label>
              <input
                type="text"
                value={teachersText}
                onChange={(e) => setTeachersText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                Save Configuration
              </button>
            </div>
          </form>

          {/* Reset Section */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Reset to ICT-Lab (C) Defaults
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Clears submitted groups and restores the default 38-student ICT-Lab (C) roster and 4 HTML/CSS checkpoints.
                </p>
              </div>
            </div>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Portal
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReset}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
