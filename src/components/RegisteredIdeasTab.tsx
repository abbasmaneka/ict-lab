import { FolderKanban, MessageSquare, Search, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PROJECT_CATEGORIES, type Pair, type PairStatus, type PortalState } from '../types';
import {
  buildStudentMap,
  formatShortDate,
  getPairMemberIds,
} from '../utils/portalHelpers';
import { StatusIndicator } from './OverviewTab';

interface RegisteredIdeasTabProps {
  state: PortalState;
  onSelectPair: (pair: Pair) => void;
  onStartRegister: () => void;
}

type StatusFilter = 'all' | PairStatus;

export function RegisteredIdeasTab({
  state,
  onSelectPair,
  onStartRegister,
}: RegisteredIdeasTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const studentMap = useMemo(() => buildStudentMap(state.students), [state.students]);

  const counts = useMemo(
    () => ({
      all: state.pairs.length,
      pending: state.pairs.filter((p) => p.status === 'pending').length,
      approved: state.pairs.filter((p) => p.status === 'approved').length,
      revision_requested: state.pairs.filter((p) => p.status === 'revision_requested').length,
      rejected: state.pairs.filter((p) => p.status === 'rejected').length,
    }),
    [state.pairs]
  );

  const availableCategories = useMemo(() => {
    const set = new Set<string>(PROJECT_CATEGORIES);
    for (const pair of state.pairs) {
      if (pair.projectCategory) set.add(pair.projectCategory);
    }
    return Array.from(set);
  }, [state.pairs]);

  const filteredIdeas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.pairs.filter((group) => {
      if (statusFilter !== 'all' && group.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && group.projectCategory !== categoryFilter) return false;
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
  }, [state.pairs, statusFilter, categoryFilter, searchQuery, studentMap]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>{state.courseTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{counts.all} registered ideas</span>
            <span aria-hidden="true">·</span>
            <span>{counts.approved} approved</span>
            <span aria-hidden="true">·</span>
            <span>{counts.pending + counts.revision_requested} awaiting review</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Registered Website Ideas
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Browse HTML &amp; CSS website concepts registered by 3-member groups, check approval statuses and instructor feedback, or open your group to edit your idea and milestone notes.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartRegister}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start lg:self-auto"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          Submit Group &amp; Idea
        </button>
      </section>

      {/* Filters & Idea Directory */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'pending', label: `Pending (${counts.pending})` },
                  { id: 'approved', label: `Approved (${counts.approved})` },
                  {
                    id: 'revision_requested',
                    label: `Revision (${counts.revision_requested})`,
                  },
                  { id: 'rejected', label: `Rejected (${counts.rejected})` },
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

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter by website category"
                className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
              >
                <option value="all">All Categories</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search idea or group member..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                />
              </div>
            </div>
          </div>
        </div>

        {filteredIdeas.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
              <FolderKanban className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">
              {state.pairs.length === 0
                ? 'No registered website ideas yet'
                : 'No registered ideas match your filters'}
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              {state.pairs.length === 0
                ? `Form a 3-member group in ${state.courseTitle} and register your HTML & CSS website idea to see it listed here.`
                : 'Try clearing your search term or resetting the status and category filters.'}
            </p>
            {state.pairs.length === 0 ? (
              <button
                type="button"
                onClick={onStartRegister}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Register First Idea
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                }}
                className="mt-4 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredIdeas.map((group) => {
              const memberNames = getPairMemberIds(group)
                .map((id) => studentMap.get(id)?.name || 'Unknown')
                .join(' · ');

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
                  className="p-5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-semibold text-slate-900">
                        {group.projectTitle}
                      </h3>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-500 whitespace-nowrap">
                        {group.projectCategory}
                      </span>
                    </div>

                    <p className="text-sm text-slate-600 line-clamp-2">{group.projectIdea}</p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-xs text-slate-600">
                      <span className="font-medium text-slate-800">{memberNames}</span>
                      <span className="text-slate-300" aria-hidden="true">
                        ·
                      </span>
                      <span className="tabular-nums text-slate-500">
                        Registered {formatShortDate(group.createdAt)}
                      </span>
                    </div>

                    {group.instructorFeedback && (
                      <p className="text-xs text-slate-600 pt-1 flex items-start gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                        <span className="line-clamp-1">
                          <span className="font-medium text-slate-700">Instructor note:</span>{' '}
                          {group.instructorFeedback}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                    <StatusIndicator status={group.status} />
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
    </div>
  );
}
