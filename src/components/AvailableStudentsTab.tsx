import { ArrowRight, Check, CheckCircle2, Search, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PortalState, Student } from '../types';
import { getActivePairedStudentIds, getAvatarColor, getInitials } from '../utils/portalHelpers';

interface AvailableStudentsTabProps {
  state: PortalState;
  onStartPairWithStudents: (studentIds?: string[]) => void;
}

export function AvailableStudentsTab({
  state,
  onStartPairWithStudents,
}: AvailableStudentsTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const groupedIds = useMemo(() => getActivePairedStudentIds(state.pairs), [state.pairs]);

  const enrolledStudents = useMemo(
    () => state.students.filter((s) => s.enrolled),
    [state.students]
  );

  const availableStudents = useMemo(
    () => enrolledStudents.filter((s) => !groupedIds.has(s.id)),
    [enrolledStudents, groupedIds]
  );

  const filteredAvailable = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return availableStudents;
    return availableStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || s.section.toLowerCase().includes(q)
    );
  }, [availableStudents, searchQuery]);

  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => availableStudents.some((s) => s.id === id)),
    [selectedIds, availableStudents]
  );

  function toggleStudent(studentId: string) {
    setSelectedIds((prev) => {
      const cleaned = prev.filter((id) => availableStudents.some((s) => s.id === id));
      if (cleaned.includes(studentId)) {
        return cleaned.filter((id) => id !== studentId);
      }
      if (cleaned.length >= 3) {
        return [...cleaned.slice(1), studentId];
      }
      return [...cleaned, studentId];
    });
  }

  return (
    <div className="space-y-6">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{state.courseTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{availableStudents.length} available students</span>
            <span aria-hidden="true">·</span>
            <span>{enrolledStudents.length - availableStudents.length} already grouped</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Available Students
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Enrolled classmates who are not yet in a 3-member group. Select up to three teammates or click Form Group on any classmate to start registering your HTML &amp; CSS website idea.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {validSelectedIds.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear ({validSelectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => onStartPairWithStudents(validSelectedIds)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                Use Selected ({validSelectedIds.length}/3)
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onStartPairWithStudents()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              Submit Group &amp; Idea
            </button>
          )}
        </div>
      </section>

      {/* Search + Grid */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Ungrouped Classmates
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Showing {filteredAvailable.length} of {availableStudents.length} available students
              {validSelectedIds.length > 0
                ? ` · ${validSelectedIds.length} of 3 selected for new group`
                : ''}
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search available classmates..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
            />
          </div>
        </div>

        {availableStudents.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2.5" />
            <h3 className="text-sm font-semibold text-slate-900">
              All enrolled students are grouped
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Every enrolled student in {state.courseTitle} currently belongs to an active group.
            </p>
          </div>
        ) : filteredAvailable.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="w-7 h-7 text-slate-400 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              No available classmates match your search
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              Try a different name or clear the search input.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200">
            {filteredAvailable.map((student: Student) => {
              const isSelected = validSelectedIds.includes(student.id);
              const selectionOrder = validSelectedIds.indexOf(student.id) + 1;

              return (
                <div
                  key={student.id}
                  className={`p-4 flex items-center justify-between gap-3 transition-colors ${
                    isSelected ? 'bg-teal-50/70' : 'bg-white hover:bg-slate-50/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleStudent(student.id)}
                    className="flex items-center gap-3 min-w-0 text-left flex-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded-md"
                  >
                    <div
                      className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColor(
                        student.name
                      )}`}
                    >
                      {getInitials(student.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {student.name}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {student.section}
                        {isSelected ? ` · Member ${selectionOrder}` : ' · Available'}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleStudent(student.id)}
                      aria-label={isSelected ? `Deselect ${student.name}` : `Select ${student.name}`}
                      className={`w-7 h-7 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-teal-700 border-teal-700 text-white'
                          : 'bg-white border-slate-300 text-transparent hover:border-teal-600'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPairWithStudents([student.id])}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Form Group
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
