import {
  CheckCircle2,
  ClipboardCheck,
  Database,
  FolderKanban,
  GraduationCap,
  KeyRound,
  Lightbulb,
  Lock,
  Menu,
  MessageCircle,
  Shield,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  getInstructorToken,
  portalApi,
  setInstructorToken,
} from './api/client';
import { AvailableStudentsTab } from './components/AvailableStudentsTab';
import { BackupSettingsTab } from './components/BackupSettingsTab';
import { CheckpointsTab } from './components/CheckpointsTab';
import { OverviewTab } from './components/OverviewTab';
import { PairDetailModal } from './components/PairDetailModal';
import { RegisterPairTab } from './components/RegisterPairTab';
import { RegisteredIdeasTab } from './components/RegisteredIdeasTab';
import { RosterTab } from './components/RosterTab';
import { ShareStudentLinkModal } from './components/ShareStudentLinkModal';
import type { Pair, PortalState } from './types';
import { getActivePairedStudentIds } from './utils/portalHelpers';

type NavTab =
  | 'overview'
  | 'available'
  | 'ideas'
  | 'register'
  | 'roster'
  | 'checkpoints'
  | 'backup';

function getInitialTabFromUrl(): NavTab {
  if (typeof window === 'undefined') return 'overview';
  const param = new URLSearchParams(window.location.search).get('tab');
  const allowed: NavTab[] = [
    'overview',
    'available',
    'ideas',
    'register',
    'roster',
    'checkpoints',
  ];
  return allowed.includes(param as NavTab) ? (param as NavTab) : 'overview';
}

export default function App() {
  const [state, setState] = useState<PortalState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>(getInitialTabFromUrl);
  const [instructorUnlocked, setInstructorUnlocked] = useState(false);
  const [viewMode, setViewMode] = useState<'student' | 'instructor'>('student');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const isInstructor = instructorUnlocked && viewMode === 'instructor';

  const [selectedPairId, setSelectedPairId] = useState<string | null>(null);
  const [preselectedStudentIds, setPreselectedStudentIds] = useState<string[] | undefined>(
    undefined
  );

  // Unlock modal state
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);

  // Change password modal state
  const [changePwModalOpen, setChangePwModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [changePwError, setChangePwError] = useState<string | null>(null);
  const [changePwBusy, setChangePwBusy] = useState(false);

  // Quick Add Student modal state (Instructor View)
  const [addStudentModalOpen, setAddStudentModalOpen] = useState(false);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentSection, setNewStudentSection] = useState('');
  const [newStudentEnrolled, setNewStudentEnrolled] = useState(true);
  const [addStudentError, setAddStudentError] = useState<string | null>(null);
  const [addStudentBusy, setAddStudentBusy] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchState = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await portalApi.getState();
      setState(data);

      const existingToken = getInstructorToken();
      if (existingToken) {
        const session = await portalApi.checkSession().catch(() => ({ valid: false }));
        if (session.valid) {
          setInstructorUnlocked(true);
          setViewMode('instructor');
        } else {
          setInstructorToken(null);
          setInstructorUnlocked(false);
          setViewMode('student');
        }
      }
    } catch (err) {
      setLoadError((err as Error).message || 'Failed to load portal data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setSelectedPairId(null);
        setUnlockModalOpen(false);
        setChangePwModalOpen(false);
        setAddStudentModalOpen(false);
        setShareModalOpen(false);
        setMobileNavOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const selectedPair =
    state && selectedPairId
      ? state.pairs.find((p) => p.id === selectedPairId) || null
      : null;

  function handleRoleSwitch(targetInstructor: boolean) {
    if (!targetInstructor) {
      if (viewMode === 'student') return;
      setViewMode('student');
      if (activeTab === 'backup') {
        setActiveTab('overview');
      }
      showToast(
        instructorUnlocked
          ? 'Switched to Student View (Instructor View remains unlocked).'
          : 'Switched to Student View.'
      );
      return;
    }

    if (instructorUnlocked) {
      if (viewMode === 'instructor') return;
      setViewMode('instructor');
      if (activeTab === 'register' || activeTab === 'available' || activeTab === 'ideas') {
        setActiveTab('overview');
      }
      showToast('Switched to Instructor View.');
      return;
    }

    setPasswordInput('');
    setUnlockError(null);
    setUnlockModalOpen(true);
  }

  function handleLockInstructor() {
    setInstructorToken(null);
    setInstructorUnlocked(false);
    setViewMode('student');
    if (activeTab === 'backup') {
      setActiveTab('overview');
    }
    showToast('Instructor View locked.');
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUnlockError(null);
    setUnlockBusy(true);
    try {
      const res = await portalApi.verifyPassword(passwordInput);
      if (res.valid && res.token) {
        setInstructorToken(res.token);
        setInstructorUnlocked(true);
        setViewMode('instructor');
        if (activeTab === 'register' || activeTab === 'available' || activeTab === 'ideas') {
          setActiveTab('overview');
        }
        setUnlockModalOpen(false);
        setPasswordInput('');
        showToast('Instructor View unlocked.');
      } else {
        setUnlockError('Incorrect instructor password.');
      }
    } catch (err) {
      setUnlockError((err as Error).message || 'Incorrect instructor password.');
    } finally {
      setUnlockBusy(false);
    }
  }

  function openChangePasswordModal() {
    setCurrentPw('');
    setNewPw('');
    setConfirmPw('');
    setChangePwError(null);
    setChangePwModalOpen(true);
  }

  async function handleChangePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setChangePwError(null);

    if (newPw.trim().length < 4) {
      setChangePwError('New password must be at least 4 characters long.');
      return;
    }
    if (newPw !== confirmPw) {
      setChangePwError('New password and confirmation do not match.');
      return;
    }

    setChangePwBusy(true);
    try {
      const res = await portalApi.changePassword({
        currentPassword: currentPw,
        newPassword: newPw.trim(),
      });
      setInstructorToken(res.token);
      setState(res.state);
      setChangePwModalOpen(false);
      showToast('Instructor password updated successfully.');
    } catch (err) {
      setChangePwError((err as Error).message || 'Unable to change password.');
    } finally {
      setChangePwBusy(false);
    }
  }

  function openAddStudentModal() {
    setNewStudentName('');
    setNewStudentSection(state?.courseTitle || 'ICT-Lab (C)');
    setNewStudentEnrolled(true);
    setAddStudentError(null);
    setAddStudentModalOpen(true);
  }

  async function handleQuickAddStudentSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newStudentName.trim()) {
      setAddStudentError('Student name is required.');
      return;
    }

    setAddStudentBusy(true);
    setAddStudentError(null);
    try {
      const res = await portalApi.addStudents({
        name: newStudentName.trim(),
        section: newStudentSection.trim() || state?.courseTitle || 'ICT-Lab (C)',
        enrolled: newStudentEnrolled,
      });
      setState(res.state);
      setAddStudentModalOpen(false);
      showToast(
        res.addedCount > 0
          ? `Added "${newStudentName.trim()}" to the class roster.`
          : 'A student with that name already exists in the roster.'
      );
    } catch (err) {
      setAddStudentError((err as Error).message || 'Failed to add student.');
    } finally {
      setAddStudentBusy(false);
    }
  }

  function handleStartPairWithStudent(studentId?: string) {
    setPreselectedStudentIds(studentId ? [studentId] : undefined);
    setActiveTab('register');
    setMobileNavOpen(false);
  }

  function handleStartPairWithStudents(studentIds?: string[]) {
    setPreselectedStudentIds(studentIds && studentIds.length > 0 ? studentIds : undefined);
    setActiveTab('register');
    setMobileNavOpen(false);
  }

  function handleStateUpdated(nextState: PortalState, message: string, updatedPair?: Pair) {
    setState(nextState);
    if (updatedPair) {
      setSelectedPairId(updatedPair.id);
    }
    if (message) showToast(message);
  }

  const navItems: { id: NavTab; label: string; icon: typeof FolderKanban }[] = isInstructor
    ? [
        { id: 'overview', label: 'Review Queue & Groups', icon: FolderKanban },
        { id: 'roster', label: 'Manage Roster', icon: Users },
        { id: 'checkpoints', label: 'Rubric & Checkpoints', icon: ClipboardCheck },
        { id: 'backup', label: 'Settings & Backups', icon: Database },
      ]
    : [
        { id: 'overview', label: 'Overview', icon: FolderKanban },
        { id: 'available', label: 'Available Students', icon: UserCheck },
        { id: 'ideas', label: 'Registered Ideas', icon: Lightbulb },
        { id: 'register', label: 'Submit Group & Idea', icon: UserPlus },
        { id: 'roster', label: 'Class Roster', icon: Users },
        { id: 'checkpoints', label: 'Checkpoints', icon: ClipboardCheck },
      ];

  const activeNavLabel = navItems.find((i) => i.id === activeTab)?.label || 'Overview';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="h-5 w-40 bg-slate-200 rounded animate-pulse" />
          <div className="h-4 w-64 bg-slate-100 rounded animate-pulse" />
          <div className="h-24 w-full bg-slate-100 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
          <h1 className="text-base font-semibold text-slate-900">Unable to load course portal</h1>
          <p className="text-sm text-slate-600">{loadError || 'Server returned empty state.'}</p>
          <button
            type="button"
            onClick={fetchState}
            className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const pendingCount = state.pairs.filter(
    (p) => p.status === 'pending' || p.status === 'revision_requested'
  ).length;
  const groupedIds = getActivePairedStudentIds(state.pairs);
  const availableStudentsCount = state.students.filter(
    (s) => s.enrolled && !groupedIds.has(s.id)
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Navigation Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 ${
                isInstructor ? 'bg-slate-900' : 'bg-teal-700'
              }`}
            >
              {isInstructor ? (
                <Shield className="w-4 h-4" />
              ) : (
                <GraduationCap className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {state.courseTitle}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {isInstructor ? 'Instructor Console' : `Student Portal · ${state.semesterLabel}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 text-slate-400 hover:text-slate-700 lg:hidden cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'register') setPreselectedStudentIds(undefined);
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-teal-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {isInstructor && item.id === 'overview' && pendingCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-amber-700">
                    {pendingCount}
                  </span>
                )}
                {!isInstructor && item.id === 'available' && (
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {availableStudentsCount}
                  </span>
                )}
                {!isInstructor && item.id === 'ideas' && (
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {state.pairs.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-2 text-xs text-slate-500">
          <p className="font-medium text-slate-700">Lab Instructors</p>
          {state.teachers.map((t) => (
            <p key={t} className="truncate">
              {t}
            </p>
          ))}
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-lg lg:hidden cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                {state.courseTitle}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 truncate hidden sm:inline">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isInstructor && (
              <>
                <button
                  type="button"
                  onClick={() => setShareModalOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Link
                </button>
                <button
                  type="button"
                  onClick={openAddStudentModal}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                  Add Student
                </button>
                <button
                  type="button"
                  onClick={openChangePasswordModal}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                  Change Password
                </button>
              </>
            )}

            {/* Role Mode Segmented Switcher */}
            <div
              className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
              role="group"
              aria-label="Portal Role"
            >
              <button
                type="button"
                onClick={() => handleRoleSwitch(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isInstructor
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Student View
              </button>
              <button
                type="button"
                onClick={() => handleRoleSwitch(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isInstructor
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {instructorUnlocked ? (
                  <Shield className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                Instructor View
              </button>
            </div>

            {instructorUnlocked && (
              <button
                type="button"
                onClick={handleLockInstructor}
                title="Lock Instructor View"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Lock</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewTab
              state={state}
              isInstructor={isInstructor}
              onSelectPair={(pair) => setSelectedPairId(pair.id)}
              onStartPairWithStudent={handleStartPairWithStudent}
              onOpenStudentSection={(section) => setActiveTab(section)}
              onOpenAddStudent={openAddStudentModal}
              onOpenShareLink={() => setShareModalOpen(true)}
              onStateUpdated={(next, msg) => handleStateUpdated(next, msg)}
            />
          )}

          {activeTab === 'available' && !isInstructor && (
            <AvailableStudentsTab
              state={state}
              onStartPairWithStudents={handleStartPairWithStudents}
            />
          )}

          {activeTab === 'ideas' && !isInstructor && (
            <RegisteredIdeasTab
              state={state}
              onSelectPair={(pair) => setSelectedPairId(pair.id)}
              onStartRegister={() => handleStartPairWithStudents()}
            />
          )}

          {activeTab === 'register' && !isInstructor && (
            <RegisterPairTab
              state={state}
              preselectedStudentIds={preselectedStudentIds}
              onSuccess={(nextState, message) => {
                setState(nextState);
                setPreselectedStudentIds(undefined);
                setActiveTab('ideas');
                showToast(message);
              }}
              onCancel={() => {
                setPreselectedStudentIds(undefined);
                setActiveTab('overview');
              }}
            />
          )}

          {activeTab === 'roster' && (
            <RosterTab
              state={state}
              isInstructor={isInstructor}
              onStateUpdated={(next, msg) => handleStateUpdated(next, msg)}
              onSelectPair={(pair) => setSelectedPairId(pair.id)}
              onStartPairWithStudent={handleStartPairWithStudent}
            />
          )}

          {activeTab === 'checkpoints' && (
            <CheckpointsTab
              state={state}
              isInstructor={isInstructor}
              onStateUpdated={(next, msg) => handleStateUpdated(next, msg)}
            />
          )}

          {activeTab === 'backup' && isInstructor && (
            <BackupSettingsTab
              state={state}
              isInstructor={isInstructor}
              onStateUpdated={(next, msg) => handleStateUpdated(next, msg)}
            />
          )}
        </main>
      </div>

      {/* Group Detail / Review Modal */}
      <PairDetailModal
        pair={selectedPair}
        state={state}
        isInstructor={isInstructor}
        onClose={() => setSelectedPairId(null)}
        onStateUpdated={handleStateUpdated}
      />

      {/* Unlock Instructor View Modal */}
      {unlockModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unlock-modal-title"
        >
          <form
            onSubmit={handleUnlockSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Lock className="w-5 h-5 text-teal-700" />
                <h2 id="unlock-modal-title" className="text-base font-semibold text-slate-900">
                  Unlock Instructor View
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Instructor View is locked. Enter the instructor password to approve proposals, grade checkpoints, add students, or update settings.
            </p>
            {unlockError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {unlockError}
              </p>
            )}
            <div>
              <label htmlFor="instructor-password" className="block text-xs font-medium text-slate-700 mb-1">
                Instructor Password
              </label>
              <input
                id="instructor-password"
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter instructor password..."
                autoFocus
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={unlockBusy}
                className="px-4 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md cursor-pointer"
              >
                {unlockBusy ? 'Verifying...' : 'Unlock'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Change Password Modal */}
      {changePwModalOpen && isInstructor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-pw-title"
        >
          <form
            onSubmit={handleChangePasswordSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-teal-700" />
                <h2 id="change-pw-title" className="text-base font-semibold text-slate-900">
                  Change Instructor Password
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setChangePwModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {changePwError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {changePwError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                  autoFocus
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password (min 4 characters)
                </label>
                <input
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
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
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  minLength={4}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setChangePwModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={changePwBusy}
                className="px-4 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md cursor-pointer"
              >
                {changePwBusy ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Add New Student Modal */}
      {addStudentModalOpen && isInstructor && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-student-title"
        >
          <form
            onSubmit={handleQuickAddStudentSubmit}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <UserPlus className="w-5 h-5 text-teal-700" />
                <h2 id="add-student-title" className="text-base font-semibold text-slate-900">
                  Add New Student
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAddStudentModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600">
              Add a student to the {state.courseTitle} roster so they can join a 3-member group.
            </p>

            {addStudentError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2">
                {addStudentError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Student Full Name
                </label>
                <input
                  type="text"
                  value={newStudentName}
                  onChange={(e) => setNewStudentName(e.target.value)}
                  placeholder="e.g., Abbas Maneka"
                  autoFocus
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Section / Class
                </label>
                <input
                  type="text"
                  value={newStudentSection}
                  onChange={(e) => setNewStudentSection(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newStudentEnrolled}
                  onChange={(e) => setNewStudentEnrolled(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                Enrolled and eligible to join a group
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAddStudentModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addStudentBusy}
                className="px-4 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-md cursor-pointer"
              >
                {addStudentBusy ? 'Adding...' : 'Add Student'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Instructor Share Link (WhatsApp) Modal */}
      <ShareStudentLinkModal
        open={shareModalOpen && isInstructor}
        courseTitle={state.courseTitle}
        semesterLabel={state.semesterLabel}
        onClose={() => setShareModalOpen(false)}
        onCopied={(msg) => showToast(msg)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-lg shadow-lg flex items-center gap-2.5 text-sm max-w-md"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
