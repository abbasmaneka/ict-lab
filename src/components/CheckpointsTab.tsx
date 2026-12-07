import { Calendar, CheckCircle2, Edit3, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { portalApi } from '../api/client';
import type { Checkpoint, PortalState } from '../types';
import { formatShortDate } from '../utils/portalHelpers';

interface CheckpointsTabProps {
  state: PortalState;
  isInstructor: boolean;
  onStateUpdated: (nextState: PortalState, message: string) => void;
}

export function CheckpointsTab({
  state,
  isInstructor,
  onStateUpdated,
}: CheckpointsTabProps) {
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('2027-01-20');
  const [maxMarks, setMaxMarks] = useState('10');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sorted = [...state.checkpoints].sort((a, b) => a.order - b.order);
  const totalMarks = sorted.reduce((acc, c) => acc + c.maxMarks, 0);
  const activePairs = state.pairs.filter((p) => p.status !== 'rejected');

  function startEdit(chk: Checkpoint) {
    setCreating(false);
    setEditingId(chk.id);
    setTitle(chk.title);
    setDescription(chk.description);
    setDueDate(chk.dueDate);
    setMaxMarks(String(chk.maxMarks));
    setError(null);
  }

  function startCreate() {
    setEditingId(null);
    setCreating(true);
    setTitle('');
    setDescription('');
    setDueDate(new Date().toISOString().slice(0, 10));
    setMaxMarks('15');
    setError(null);
  }

  async function handleSaveNew(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.createCheckpoint({
        title,
        description,
        dueDate,
        maxMarks: Number(maxMarks) || 0,
      });
      setCreating(false);
      onStateUpdated(next, 'Checkpoint added.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingId) return;
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.updateCheckpoint(editingId, {
        title,
        description,
        dueDate,
        maxMarks: Number(maxMarks) || 0,
      });
      setEditingId(null);
      onStateUpdated(next, 'Checkpoint updated.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(chk: Checkpoint) {
    setBusy(true);
    setError(null);
    try {
      const next = await portalApi.deleteCheckpoint(chk.id);
      onStateUpdated(next, `Deleted checkpoint "${chk.title}".`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {isInstructor
              ? 'Rubric & Checkpoints Manager'
              : 'Semester Milestones & Grading Rubric'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 tabular-nums">
            {isInstructor
              ? `Create, edit, or reorder the ${sorted.length} grading milestones (${totalMarks} total marks) for ${state.courseTitle}.`
              : `${sorted.length} milestones totaling ${totalMarks} marks for ${state.courseTitle}.`}
          </p>
        </div>

        {isInstructor && !creating && (
          <button
            type="button"
            onClick={startCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Checkpoint
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
          {error}
        </div>
      )}

      {(creating || editingId) && isInstructor && (
        <form
          onSubmit={creating ? handleSaveNew : handleSaveEdit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            {creating ? 'New Checkpoint' : 'Edit Checkpoint'}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Max Marks</label>
              <input
                type="number"
                min={0}
                value={maxMarks}
                onChange={(e) => setMaxMarks(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditingId(null);
              }}
              className="px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {creating ? 'Create Checkpoint' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      <div className="space-y-3">
        {sorted.map((chk) => {
          const completedPairs = activePairs.filter(
            (p) => p.checkpointSubmissions?.[chk.id]?.completed
          ).length;
          const verifiedPairs = activePairs.filter(
            (p) => p.checkpointSubmissions?.[chk.id]?.instructorVerified
          ).length;

          return (
            <div
              key={chk.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                  <span className="font-mono font-semibold text-teal-700">
                    Milestone {String(chk.order).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Due {formatShortDate(chk.dueDate)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700">{chk.maxMarks} marks</span>
                </div>

                <h3 className="text-base font-semibold text-slate-900">{chk.title}</h3>
                <p className="text-sm text-slate-600">{chk.description}</p>
              </div>

              {isInstructor && (
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      {completedPairs}/{activePairs.length} groups submitted · {verifiedPairs} verified
                    </span>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(chk)}
                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                      title="Edit checkpoint"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(chk)}
                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                      title="Delete checkpoint"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
