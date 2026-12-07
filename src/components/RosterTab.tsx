import {
  CheckCircle2,
  Search,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { portalApi } from '../api/client';
import type { Pair, PortalState, Student } from '../types';
import {
  formatShortDate,
  getAvatarColor,
  getInitials,
  getStudentPair,
} from '../utils/portalHelpers';

interface RosterTabProps {
  state: PortalState;
  isInstructor: boolean;
  onStateUpdated: (nextState: PortalState, message: string) => void;
  onSelectPair: (pair: Pair) => void;
  onStartPairWithStudent: (studentId: string) => void;
}

type RosterFilter = 'all' | 'grouped' | 'ungrouped' | 'inactive';

export function RosterTab({
  state,
  isInstructor,
  onStateUpdated,
  onSelectPair,
  onStartPairWithStudent,
}: RosterTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<RosterFilter>('all');
  const [newStudentName, setNewStudentName] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.students.filter((student) => {
      const group = getStudentPair(student.id, state.pairs);
      if (filter === 'grouped' && (!student.enrolled || !group)) return false;
      if (filter === 'ungrouped' && (!student.enrolled || Boolean(group))) return false;
      if (filter === 'inactive' && student.enrolled) return false;
      if (!q) return true;
      return (
        student.name.toLowerCase().includes(q) ||
        student.section.toLowerCase().includes(q) ||
        (group?.projectTitle.toLowerCase().includes(q) ?? false)
      );
    });
  }, [state.students, state.pairs, filter, searchQuery]);

  async function handleAddSingle(e: React.FormEvent) {
    e.preventDefault();
    if (!newStudentName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.addStudents({
        name: newStudentName.trim(),
        section: state.courseTitle,
      });
      setNewStudentName('');
      onStateUpdated(
        res.state,
        res.addedCount > 0 ? 'Student added to roster.' : 'Student already exists in roster.'
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBulkImport(e: React.FormEvent) {
    e.preventDefault();
    const names = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.addStudents({ names, section: state.courseTitle });
      setBulkText('');
      setBulkOpen(false);
      onStateUpdated(res.state, `Added ${res.addedCount} new student(s) to roster.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleEnrolled(student: Student) {
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.updateStudent(student.id, {
        enrolled: !student.enrolled,
      });
      onStateUpdated(
        next,
        `${student.name} marked as ${!student.enrolled ? 'enrolled' : 'inactive'}.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStudent(student: Student) {
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.deleteStudent(student.id);
      onStateUpdated(next, `Removed ${student.name} from roster.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Student View: Teachers Card */}
      {!isInstructor && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Instructors</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {state.teachers.length} teachers
            </span>
          </div>
          <div className="divide-y divide-slate-200">
            {state.teachers.map((teacher, idx) => (
              <div key={teacher} className="px-5 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
                      idx === 0 ? 'bg-rose-800 text-white' : 'bg-cyan-700 text-white'
                    }`}
                  >
                    {getInitials(teacher)}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-900">{teacher}</p>
                    <p className="text-xs text-slate-500">Course Instructor · {state.courseTitle}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Instructor Add Student Controls */}
      {isInstructor && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Manage Roster</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add missing students individually or paste multiple names from Google Classroom.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBulkOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {bulkOpen ? 'Hide Bulk Import' : 'Bulk Import Names'}
            </button>
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <form onSubmit={handleAddSingle} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="Enter student full name..."
              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
            <button
              type="submit"
              disabled={busy || !newStudentName.trim()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Student
            </button>
          </form>

          {bulkOpen && (
            <form
              onSubmit={handleBulkImport}
              className="pt-3 border-t border-slate-200 space-y-2.5"
            >
              <label className="block text-xs font-medium text-slate-700">
                Paste student names (one per line)
              </label>
              <textarea
                rows={4}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={'Ali Abbas Saqib\nMuhammad Bilal\nJaveria Bibi'}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy || !bulkText.trim()}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-md cursor-pointer"
                >
                  Import Students
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Classmates Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isInstructor ? 'Enrolled Students' : 'Classmates Roster'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Showing {filteredStudents.length} of {state.students.length} students
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by name or website..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'grouped', label: 'Grouped' },
                { id: 'ungrouped', label: 'Ungrouped' },
                { id: 'inactive', label: 'Inactive' },
              ] as { id: RosterFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900">No students match this filter</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-5">#</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Group Status</th>
                  <th className="py-3 px-4">Added</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStudents.map((student, index) => {
                  const group = getStudentPair(student.id, state.pairs);
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 text-xs font-mono text-slate-400 tabular-nums w-12">
                        {String(index + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColor(
                              student.name
                            )}`}
                          >
                            {getInitials(student.name)}
                          </div>
                          <div>
                            <p className="font-medium text-slate-900">{student.name}</p>
                            <p className="text-xs text-slate-500">
                              {student.section}
                              {!student.enrolled ? ' · Inactive' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {group ? (
                          <button
                            type="button"
                            onClick={() => onSelectPair(group)}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline text-left cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                            <span className="truncate max-w-[220px]">{group.projectTitle}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-slate-500">
                            {student.enrolled ? 'Available for a group' : 'Not enrolled'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDate(student.addedAt)}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {!isInstructor && student.enrolled && !group && (
                            <button
                              type="button"
                              onClick={() => onStartPairWithStudent(student.id)}
                              className="px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md cursor-pointer"
                            >
                              Form Group
                            </button>
                          )}
                          {isInstructor && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleEnrolled(student)}
                                title={student.enrolled ? 'Mark inactive' : 'Re-enroll'}
                                className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md cursor-pointer"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                              {!group && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDeleteStudent(student)}
                                  title="Remove student"
                                  className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
