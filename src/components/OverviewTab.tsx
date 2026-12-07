import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FolderKanban,
  MessageCircle,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { portalApi } from '../api/client';
import type { Pair, PairStatus, PortalState, Student } from '../types';
import {
  buildStudentMap,
  formatShortDate,
  getActivePairedStudentIds,
  getAvatarColor,
  getInitials,
  getPairMemberIds,
  getStatusLabel,
} from '../utils/portalHelpers';

interface OverviewTabProps {
  state: PortalState;
  isInstructor: boolean;
  onSelectPair: (pair: Pair) => void;
  onStartPairWithStudent: (studentId?: string) => void;
  onOpenStudentSection?: (section: 'available' | 'ideas') => void;
  onOpenAddStudent?: () => void;
  onOpenShareLink?: () => void;
  onStateUpdated?: (nextState: PortalState, message: string) => void;
}

type StatusFilter = 'all' | PairStatus;

export function StatusIndicator({ status }: { status: PairStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {getStatusLabel(status)}
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {getStatusLabel(status)}
      </span>
    );
  }
  if (status === 'revision_requested') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {getStatusLabel(status)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 whitespace-nowrap">
      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {getStatusLabel(status)}
    </span>
  );
}

export function OverviewTab({
  state,
  isInstructor,
  onSelectPair,
  onStartPairWithStudent,
  onOpenStudentSection,
  onOpenAddStudent,
  onOpenShareLink,
  onStateUpdated,
}: OverviewTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [quickApprovingId, setQuickApprovingId] = useState<string | null>(null);

  const studentMap = useMemo(() => buildStudentMap(state.students), [state.students]);
  const enrolledStudents = useMemo(
    () => state.students.filter((s) => s.enrolled),
    [state.students]
  );
  const groupedStudentIds = useMemo(
    () => getActivePairedStudentIds(state.pairs),
    [state.pairs]
  );

  const ungroupedStudents = useMemo(
    () => enrolledStudents.filter((s) => !groupedStudentIds.has(s.id)),
    [enrolledStudents, groupedStudentIds]
  );

  const stats = useMemo(() => {
    const approved = state.pairs.filter((p) => p.status === 'approved').length;
    const pending = state.pairs.filter(
      (p) => p.status === 'pending' || p.status === 'revision_requested'
    ).length;
    const totalMarks = state.checkpoints.reduce((acc, c) => acc + c.maxMarks, 0);
    return {
      enrolled: enrolledStudents.length,
      groupedCount: groupedStudentIds.size,
      ungroupedCount: ungroupedStudents.length,
      totalGroups: state.pairs.filter((p) => p.status !== 'rejected').length,
      approved,
      pending,
      totalMarks,
    };
  }, [
    enrolledStudents.length,
    groupedStudentIds.size,
    ungroupedStudents.length,
    state.pairs,
    state.checkpoints,
  ]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.pairs.filter((group) => {
      if (statusFilter !== 'all' && group.status !== statusFilter) return false;
      if (!q) return true;
      const memberNames = getPairMemberIds(group)
        .map((id) => studentMap.get(id)?.name.toLowerCase() || '')
        .join(' ');
      return (
        group.projectTitle.toLowerCase().includes(q) ||
        group.projectCategory.toLowerCase().includes(q) ||
        group.projectIdea.toLowerCase().includes(q) ||
        memberNames.includes(q)
      );
    });
  }, [state.pairs, statusFilter, searchQuery, studentMap]);

  const filterCounts = useMemo(() => {
    return {
      all: state.pairs.length,
      pending: state.pairs.filter((p) => p.status === 'pending').length,
      approved: state.pairs.filter((p) => p.status === 'approved').length,
      revision_requested: state.pairs.filter((p) => p.status === 'revision_requested').length,
      rejected: state.pairs.filter((p) => p.status === 'rejected').length,
    };
  }, [state.pairs]);

  async function handleQuickApprove(e: React.MouseEvent, group: Pair) {
    e.stopPropagation();
    setQuickApprovingId(group.id);
    try {
      const res = await portalApi.reviewPair(group.id, {
        status: 'approved',
      });
      onStateUpdated?.(res.state, `Approved "${group.projectTitle}".`);
    } catch {
      onSelectPair(group);
    } finally {
      setQuickApprovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Role-Specific Overview Banner */}
      {isInstructor ? (
        <section className="bg-slate-900 text-white border border-slate-800 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span>Instructor Review Console</span>
              <span aria-hidden="true">·</span>
              <span>{state.courseTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{state.teachers.join(' · ')}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Website Idea Review Queue &amp; Grading
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Review submitted 3-member group website ideas, approve or request revisions, verify checkpoint milestones, and manage the class roster.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenShareLink && (
              <button
                type="button"
                onClick={onOpenShareLink}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                Share on WhatsApp
              </button>
            )}
            {onOpenAddStudent && (
              <button
                type="button"
                onClick={onOpenAddStudent}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-900 bg-white hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-teal-700 shrink-0" />
                Add New Student
              </button>
            )}
            {filterCounts.pending > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('pending')}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Review Pending ({filterCounts.pending})
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{state.semesterLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Lab Instructors: {state.teachers.join(' · ')}</span>
              <span aria-hidden="true">·</span>
              <span>Project: HTML &amp; CSS Website Idea</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {state.courseTitle} Student Directory &amp; Website Ideas
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl">
              Find two classmates, register your 3-member group, and submit your HTML &amp; CSS website idea only for instructor approval before starting implementation.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onStartPairWithStudent()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              Submit Group &amp; Idea
            </button>
          </div>
        </section>
      )}

      {/* Role-Specific KPI Strip */}
      {isInstructor ? (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Needs Instructor Review</p>
            <p className="mt-1.5 text-2xl font-semibold text-amber-700 tabular-nums">
              {stats.pending}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {filterCounts.pending} new · {filterCounts.revision_requested} revised
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Approved Ideas</p>
            <p className="mt-1.5 text-2xl font-semibold text-emerald-700 tabular-nums">
              {stats.approved}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Out of {stats.totalGroups} active groups
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Roster Coverage</p>
            <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.groupedCount} / {stats.enrolled}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.ungroupedCount} students still ungrouped
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Grading Rubric</p>
            <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.totalMarks} pts
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Across {state.checkpoints.length} checkpoints
            </p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Available Classmates</p>
            <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.ungroupedCount}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {stats.groupedCount} of {stats.enrolled} already grouped
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Groups Formed (3/Team)</p>
            <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.totalGroups}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              Up to {Math.floor(stats.enrolled / 3)} full groups
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Approved Ideas</p>
            <p className="mt-1.5 text-2xl font-semibold text-emerald-700 tabular-nums">
              {stats.approved}
            </p>
            <p className="mt-1 text-xs text-slate-500">Cleared by instructor</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500">Awaiting Review</p>
            <p className="mt-1.5 text-2xl font-semibold text-amber-700 tabular-nums">
              {stats.pending}
            </p>
            <p className="mt-1 text-xs text-slate-500">Pending instructor decision</p>
          </div>
        </section>
      )}

      {/* Main Layout: Full-Width Review Queue for Instructor, Split Finder+Directory for Students */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section
          className={`${
            isInstructor ? 'xl:col-span-12' : 'xl:col-span-8'
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="p-5 border-b border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    {isInstructor
                      ? 'Instructor Review Queue & Group Progress'
                      : 'Registered Ideas'}
                  </h2>
                  {!isInstructor && onOpenStudentSection && (
                    <button
                      type="button"
                      onClick={() => onOpenStudentSection('ideas')}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      View all
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isInstructor
                    ? 'Select any group to approve or request revisions on their idea, or grade checkpoint deliverables.'
                    : 'Click any group row to view website idea details, instructor feedback, or update milestone notes.'}
                </p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search student or website idea..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>
            </div>

            {/* Segmented Filter Bar */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(
                [
                  { id: 'all', label: `All (${filterCounts.all})` },
                  { id: 'pending', label: `Pending (${filterCounts.pending})` },
                  { id: 'approved', label: `Approved (${filterCounts.approved})` },
                  {
                    id: 'revision_requested',
                    label: `Revision (${filterCounts.revision_requested})`,
                  },
                  { id: 'rejected', label: `Rejected (${filterCounts.rejected})` },
                ] as { id: StatusFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredGroups.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
                <FolderKanban className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                {state.pairs.length === 0
                  ? 'No website ideas submitted yet'
                  : 'No groups match your current filter'}
              </h3>
              <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                {state.pairs.length === 0
                  ? isInstructor
                    ? `Once students in ${state.courseTitle} form 3-member groups and submit their HTML & CSS website ideas, they will appear here for review.`
                    : `Form a group of three classmates in ${state.courseTitle} and submit your HTML & CSS website idea to get started.`
                  : 'Try clearing your search term or switching the status filter.'}
              </p>
              {!isInstructor && state.pairs.length === 0 && (
                <button
                  type="button"
                  onClick={() => onStartPairWithStudent()}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Submit First Idea
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredGroups.map((group) => {
                const memberNames = getPairMemberIds(group)
                  .map((id) => studentMap.get(id)?.name || 'Unknown')
                  .join(' · ');
                const needsReview =
                  group.status === 'pending' || group.status === 'revision_requested';

                return (
                  <div
                    key={group.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectPair(group)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectPair(group);
                      }
                    }}
                    className="w-full text-left p-5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="text-sm font-semibold text-slate-900 truncate">
                          {group.projectTitle}
                        </h3>
                        <span className="text-xs text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {group.projectCategory}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2">{group.projectIdea}</p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-600">
                        <span className="font-medium text-slate-800">{memberNames}</span>
                        <span className="text-slate-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="tabular-nums text-slate-500">
                          Submitted {formatShortDate(group.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-2.5">
                        <StatusIndicator status={group.status} />
                        {isInstructor && needsReview && (
                          <button
                            type="button"
                            disabled={quickApprovingId === group.id}
                            onClick={(e) => handleQuickApprove(e, group)}
                            className="px-2.5 py-1 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md whitespace-nowrap cursor-pointer"
                          >
                            {quickApprovingId === group.id ? 'Approving...' : 'Approve'}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 w-28">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full transition-all"
                            style={{ width: `${group.progressPercent}%` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-600 w-9 text-right">
                          {group.progressPercent}%
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Student-Only: Ungrouped Classmates Quick Finder */}
        {!isInstructor && (
          <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-900">
                    Available Students
                  </h2>
                  {onOpenStudentSection && (
                    <button
                      type="button"
                      onClick={() => onOpenStudentSection('available')}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
                    >
                      View all
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {ungroupedStudents.length} enrolled students not yet in a group
                </p>
              </div>
              <Users className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            {ungroupedStudents.length === 0 ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-2" />
                <p className="text-sm font-medium text-slate-900">All enrolled students grouped</p>
                <p className="text-xs text-slate-500 mt-1">
                  Every student in {state.courseTitle} belongs to an active group.
                </p>
              </div>
            ) : (
              <div className="max-h-[480px] overflow-y-auto divide-y divide-slate-100">
                {ungroupedStudents.map((student: Student) => (
                  <div
                    key={student.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColor(
                          student.name
                        )}`}
                      >
                        {getInitials(student.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {student.name}
                        </p>
                        <p className="text-xs text-slate-500">{student.section}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onStartPairWithStudent(student.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Group
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
