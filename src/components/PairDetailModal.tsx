import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  MessageSquare,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { portalApi } from '../api/client';
import {
  PROJECT_CATEGORIES,
  type Checkpoint,
  type Pair,
  type PairStatus,
  type PortalState,
} from '../types';
import {
  buildStudentMap,
  formatDateTime,
  formatShortDate,
  getAvatarColor,
  getInitials,
  getPairMemberIds,
} from '../utils/portalHelpers';
import { StatusIndicator } from './OverviewTab';

interface PairDetailModalProps {
  pair: Pair | null;
  state: PortalState;
  isInstructor: boolean;
  onClose: () => void;
  onStateUpdated: (nextState: PortalState, message: string, updatedPair?: Pair) => void;
}

export function PairDetailModal({
  pair,
  state,
  isInstructor,
  onClose,
  onStateUpdated,
}: PairDetailModalProps) {
  const [editingProposal, setEditingProposal] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectCategory, setProjectCategory] = useState('');
  const [projectIdea, setProjectIdea] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [checkpointNotes, setCheckpointNotes] = useState<Record<string, string>>({});
  const [checkpointMarks, setCheckpointMarks] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!pair) return;
    setEditingProposal(false);
    setConfirmDelete(false);
    setError(null);
    setProjectTitle(pair.projectTitle);
    setProjectCategory(pair.projectCategory);
    setProjectIdea(pair.projectIdea);
    setProgressNote(pair.progressNote || '');
    setFeedbackDraft(pair.instructorFeedback || '');

    const notes: Record<string, string> = {};
    const marks: Record<string, string> = {};
    for (const chk of state.checkpoints) {
      const sub = pair.checkpointSubmissions?.[chk.id];
      notes[chk.id] = sub?.note || '';
      marks[chk.id] = sub?.marksAwarded !== undefined ? String(sub.marksAwarded) : '';
    }
    setCheckpointNotes(notes);
    setCheckpointMarks(marks);
  }, [pair, state.checkpoints]);

  if (!pair) return null;

  const studentMap = buildStudentMap(state.students);
  const members = getPairMemberIds(pair).map((id) => studentMap.get(id));
  const submitter = studentMap.get(pair.submittedById);
  const sortedCheckpoints = [...state.checkpoints].sort((a, b) => a.order - b.order);

  const totalEarnedMarks = sortedCheckpoints.reduce((sum, chk) => {
    const sub = pair.checkpointSubmissions?.[chk.id];
    if (typeof sub?.marksAwarded === 'number') return sum + sub.marksAwarded;
    if (sub?.instructorVerified) return sum + chk.maxMarks;
    return sum;
  }, 0);
  const totalPossibleMarks = sortedCheckpoints.reduce((sum, chk) => sum + chk.maxMarks, 0);

  async function handleSaveProposal(e: React.FormEvent) {
    e.preventDefault();
    if (!pair) return;
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.updatePair(pair.id, {
        projectTitle,
        projectCategory,
        projectIdea,
        progressNote,
      });
      setEditingProposal(false);
      onStateUpdated(res.state, 'Website proposal details updated.', res.pair);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(status: PairStatus) {
    if (!pair) return;
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.reviewPair(pair.id, {
        status,
        instructorFeedback: feedbackDraft,
      });
      onStateUpdated(res.state, `Group marked as ${status.replace('_', ' ')}.`, res.pair);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCheckpointUpdate(
    chk: Checkpoint,
    patch: {
      completed?: boolean;
      note?: string;
      instructorVerified?: boolean;
      marksAwarded?: number;
    }
  ) {
    if (!pair) return;
    setBusy(true);
    setError(null);
    try {
      const res = await portalApi.updateCheckpointSubmission(pair.id, chk.id, patch);
      onStateUpdated(res.state, `Updated "${chk.title}".`, res.pair);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteGroup() {
    if (!pair) return;
    setBusy(true);
    setError(null);
    try {
      const nextState = await portalApi.deletePair(pair.id);
      onStateUpdated(nextState, 'Group dissolved and students returned to ungrouped pool.');
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <StatusIndicator status={pair.status} />
              <span className="text-xs text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-xs text-slate-500">{pair.projectCategory}</span>
              <span className="text-xs text-slate-400" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {pair.progressPercent}% Complete
              </span>
            </div>
            <h2
              id="group-modal-title"
              className="text-lg font-semibold text-slate-900 mt-1 truncate"
            >
              {pair.projectTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Group Members (3-Column Grid) */}
          <div
            className={`grid grid-cols-1 ${
              members.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
            } gap-3`}
          >
            {members.map((member, idx) => (
              <div
                key={member?.id || idx}
                className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center gap-3"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarColor(
                    member?.name || 'Student'
                  )}`}
                >
                  {getInitials(member?.name || '?')}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {member?.name || 'Unknown Student'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Member {idx + 1}
                    {submitter?.id === member?.id ? ' · Submitter' : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Proposal Details / Edit Mode */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                HTML &amp; CSS Website Idea
              </h3>
              {!isInstructor && pair.status !== 'rejected' && !editingProposal && (
                <button
                  type="button"
                  onClick={() => setEditingProposal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Idea
                </button>
              )}
            </div>

            {editingProposal ? (
              <form
                onSubmit={handleSaveProposal}
                className="space-y-3 p-4 rounded-lg border border-slate-200 bg-slate-50"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Website Idea Title
                    </label>
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => setProjectTitle(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Website Category
                    </label>
                    <select
                      value={projectCategory}
                      onChange={(e) => setProjectCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {PROJECT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      {!PROJECT_CATEGORIES.includes(
                        projectCategory as (typeof PROJECT_CATEGORIES)[number]
                      ) &&
                        projectCategory && (
                          <option value={projectCategory}>{projectCategory}</option>
                        )}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Website Idea Description (Concept &amp; Planned Pages)
                  </label>
                  <textarea
                    rows={4}
                    value={projectIdea}
                    onChange={(e) => setProjectIdea(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    General Progress Note
                  </label>
                  <input
                    type="text"
                    value={progressNote}
                    onChange={(e) => setProgressNote(e.target.value)}
                    placeholder="Optional HTML/CSS implementation update..."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingProposal(false)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-4 rounded-lg border border-slate-200 bg-white space-y-2">
                <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                  {pair.projectIdea}
                </p>
                {pair.progressNote && (
                  <p className="text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <span className="font-medium text-slate-800">Progress Note:</span>{' '}
                    {pair.progressNote}
                  </p>
                )}
                <div className="pt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400 tabular-nums">
                  <span>Created {formatDateTime(pair.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {formatDateTime(pair.updatedAt)}</span>
                </div>
              </div>
            )}
          </section>

          {/* Instructor Feedback / Review Panel */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-slate-500" />
                Instructor Review &amp; Feedback
              </h3>
              {pair.reviewedAt && (
                <span className="text-xs text-slate-400 tabular-nums">
                  Reviewed {formatDateTime(pair.reviewedAt)}
                </span>
              )}
            </div>

            {isInstructor ? (
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                <textarea
                  rows={2}
                  value={feedbackDraft}
                  onChange={(e) => setFeedbackDraft(e.target.value)}
                  placeholder="Enter feedback for this group (e.g., approved, refine layout plan, ensure responsive CSS Grid)..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReview('approved')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Idea
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReview('revision_requested')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-800 bg-sky-100 hover:bg-sky-200 rounded-md transition-colors cursor-pointer"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      Request Revision
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReview('rejected')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-800 bg-rose-100 hover:bg-rose-200 rounded-md transition-colors cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>

                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Dissolve Group
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-rose-700 font-medium">Confirm delete?</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDeleteGroup}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                      >
                        Yes, Dissolve
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2 py-1 text-xs text-slate-600 hover:bg-slate-200 rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-sm text-slate-700">
                {pair.instructorFeedback ? (
                  pair.instructorFeedback
                ) : (
                  <span className="text-slate-500">
                    Awaiting review from {state.teachers.join(' or ')}.
                  </span>
                )}
              </div>
            )}
          </section>

          {/* Checkpoints & Milestones */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Semester Checkpoints
              </h3>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                Score: {totalEarnedMarks} / {totalPossibleMarks} marks
              </span>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
              {sortedCheckpoints.map((chk) => {
                const sub = pair.checkpointSubmissions?.[chk.id];
                const isCompleted = Boolean(sub?.completed);
                const isVerified = Boolean(sub?.instructorVerified);

                return (
                  <div key={chk.id} className="p-4 bg-white space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-3">
                        {!isInstructor ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleCheckpointUpdate(chk, {
                                completed: !isCompleted,
                                note: checkpointNotes[chk.id] || '',
                              })
                            }
                            aria-label={`Mark ${chk.title} as ${
                              isCompleted ? 'incomplete' : 'complete'
                            }`}
                            className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border transition-colors shrink-0 cursor-pointer ${
                              isCompleted
                                ? 'bg-teal-700 border-teal-700 text-white'
                                : 'bg-white border-slate-300 hover:border-teal-600'
                            }`}
                          >
                            {isCompleted && <Check className="w-3.5 h-3.5" />}
                          </button>
                        ) : (
                          <span
                            className={`mt-0.5 w-5 h-5 rounded flex items-center justify-center border shrink-0 ${
                              isCompleted
                                ? 'bg-teal-50 border-teal-200 text-teal-700'
                                : 'bg-slate-50 border-slate-200 text-slate-300'
                            }`}
                            title={isCompleted ? 'Marked complete by group' : 'Not yet completed by group'}
                          >
                            {isCompleted && <Check className="w-3.5 h-3.5" />}
                          </span>
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-900">
                              {chk.order}. {chk.title}
                            </span>
                            {isVerified && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                Verified
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            Due {formatShortDate(chk.dueDate)} · {chk.maxMarks} marks
                            {isInstructor && (
                              <>
                                {' · '}
                                <span className={isCompleted ? 'text-teal-700 font-medium' : 'text-slate-400'}>
                                  {isCompleted ? 'Submitted by group' : 'Not yet submitted'}
                                </span>
                              </>
                            )}
                            {!isInstructor && typeof sub?.marksAwarded === 'number' && (
                              <>
                                {' · '}
                                <span className="text-emerald-700 font-medium">
                                  Awarded {sub.marksAwarded} / {chk.maxMarks} marks
                                </span>
                              </>
                            )}
                          </p>
                        </div>
                      </div>

                      {isInstructor && (
                        <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={chk.maxMarks}
                              value={checkpointMarks[chk.id] ?? ''}
                              onChange={(e) =>
                                setCheckpointMarks((prev) => ({
                                  ...prev,
                                  [chk.id]: e.target.value,
                                }))
                              }
                              placeholder="—"
                              className="w-14 px-2 py-1 text-xs font-mono tabular-nums bg-slate-50 border border-slate-300 rounded text-right focus:outline-none focus:ring-2 focus:ring-teal-600"
                            />
                            <span className="text-xs text-slate-500 tabular-nums">
                              / {chk.maxMarks}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              const parsedMarks =
                                checkpointMarks[chk.id] !== ''
                                  ? Number(checkpointMarks[chk.id])
                                  : isVerified
                                  ? undefined
                                  : chk.maxMarks;
                              handleCheckpointUpdate(chk, {
                                completed: true,
                                instructorVerified: !isVerified,
                                marksAwarded: parsedMarks,
                                note: checkpointNotes[chk.id] || '',
                              });
                            }}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              isVerified
                                ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {isVerified ? 'Verified' : 'Verify & Grade'}
                          </button>
                        </div>
                      )}
                    </div>

                    {!isInstructor ? (
                      <div className="pl-8 flex items-center gap-2">
                        <input
                          type="text"
                          value={checkpointNotes[chk.id] ?? ''}
                          onChange={(e) =>
                            setCheckpointNotes((prev) => ({
                              ...prev,
                              [chk.id]: e.target.value,
                            }))
                          }
                          placeholder="Add milestone note (e.g., pages planned, CSS layout notes)..."
                          className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:bg-white"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleCheckpointUpdate(chk, {
                              note: checkpointNotes[chk.id] || '',
                            })
                          }
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap cursor-pointer"
                        >
                          Save Note
                        </button>
                      </div>
                    ) : (
                      sub?.note && (
                        <p className="pl-8 text-xs text-slate-600">
                          <span className="font-medium text-slate-800">Student Note:</span>{' '}
                          {sub.note}
                        </p>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
