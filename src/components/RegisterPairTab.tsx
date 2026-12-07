import { AlertCircle, CheckCircle2, Send, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { portalApi } from '../api/client';
import { PROJECT_CATEGORIES, type PortalState } from '../types';
import { getActivePairedStudentIds, getAvatarColor, getInitials } from '../utils/portalHelpers';

interface RegisterPairTabProps {
  state: PortalState;
  preselectedStudentIds?: string[];
  onSuccess: (nextState: PortalState, message: string) => void;
  onCancel: () => void;
}

export function RegisterPairTab({
  state,
  preselectedStudentIds,
  onSuccess,
  onCancel,
}: RegisterPairTabProps) {
  const groupedIds = useMemo(() => getActivePairedStudentIds(state.pairs), [state.pairs]);

  const availableStudents = useMemo(
    () => state.students.filter((s) => s.enrolled && !groupedIds.has(s.id)),
    [state.students, groupedIds]
  );

  const [student1Id, setStudent1Id] = useState(preselectedStudentIds?.[0] || '');
  const [student2Id, setStudent2Id] = useState(preselectedStudentIds?.[1] || '');
  const [student3Id, setStudent3Id] = useState(preselectedStudentIds?.[2] || '');
  const [submittedById, setSubmittedById] = useState(preselectedStudentIds?.[0] || '');
  const [projectTitle, setProjectTitle] = useState('');
  const [projectCategory, setProjectCategory] = useState<string>(PROJECT_CATEGORIES[0]);
  const [projectIdea, setProjectIdea] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preselectedStudentIds || preselectedStudentIds.length === 0) return;
    const valid = preselectedStudentIds.filter((id) =>
      availableStudents.some((s) => s.id === id)
    );
    if (valid[0]) {
      setStudent1Id(valid[0]);
      setSubmittedById(valid[0]);
    }
    if (valid[1]) setStudent2Id(valid[1]);
    if (valid[2]) setStudent3Id(valid[2]);
  }, [preselectedStudentIds, availableStudents]);

  const member2Options = useMemo(
    () => availableStudents.filter((s) => s.id !== student1Id && s.id !== student3Id),
    [availableStudents, student1Id, student3Id]
  );

  const member3Options = useMemo(
    () => availableStudents.filter((s) => s.id !== student1Id && s.id !== student2Id),
    [availableStudents, student1Id, student2Id]
  );

  const student1 = availableStudents.find((s) => s.id === student1Id);
  const student2 = availableStudents.find((s) => s.id === student2Id);
  const student3 = availableStudents.find((s) => s.id === student3Id);
  const selectedMembers = [student1, student2, student3].filter(
    (s): s is NonNullable<typeof s> => Boolean(s)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!student1Id || !student2Id || !student3Id) {
      setError('Please select all three group members.');
      return;
    }
    if (new Set([student1Id, student2Id, student3Id]).size !== 3) {
      setError('All three group members must be different students.');
      return;
    }
    if (!projectTitle.trim()) {
      setError('Please enter a website project title.');
      return;
    }
    if (!projectIdea.trim()) {
      setError('Please describe your HTML & CSS website proposal.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await portalApi.createPair({
        student1Id,
        student2Id,
        student3Id,
        submittedById: submittedById || student1Id,
        projectTitle: projectTitle.trim(),
        projectCategory,
        projectIdea: projectIdea.trim(),
      });
      onSuccess(
        res.state,
        `Group registered: "${res.pair.projectTitle}" submitted for instructor review.`
      );
    } catch (err) {
      setError((err as Error).message || 'Failed to submit group proposal.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Register 3-Member Group &amp; Website Idea
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Form a group of three enrolled classmates from {state.courseTitle} and submit your HTML &amp; CSS website idea only for instructor approval. No website code or files are needed right now.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-medium text-slate-500">Available Students</p>
            <p className="text-lg font-semibold text-slate-900 tabular-nums">
              {availableStudents.length}
            </p>
          </div>
        </div>

        {availableStudents.length < 3 ? (
          <div className="py-10 text-center space-y-3">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <h2 className="text-base font-semibold text-slate-900">
              Fewer than three ungrouped students available
            </h2>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              There must be at least three ungrouped enrolled students available to form a new 3-member group, or an instructor can add students in the Class Roster.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="pt-6 space-y-6">
            {error && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-sm text-rose-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* 3-Member Selection */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="student1"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Member 1 (Lead)
                </label>
                <select
                  id="student1"
                  value={student1Id}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStudent1Id(val);
                    if (val === student2Id) setStudent2Id('');
                    if (val === student3Id) setStudent3Id('');
                    if (!submittedById || submittedById === student1Id) {
                      setSubmittedById(val);
                    }
                  }}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                >
                  <option value="">Select Member 1...</option>
                  {availableStudents
                    .filter((s) => s.id !== student2Id && s.id !== student3Id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="student2"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Member 2
                </label>
                <select
                  id="student2"
                  value={student2Id}
                  onChange={(e) => setStudent2Id(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                >
                  <option value="">Select Member 2...</option>
                  {member2Options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="student3"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Member 3
                </label>
                <select
                  id="student3"
                  value={student3Id}
                  onChange={(e) => setStudent3Id(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                >
                  <option value="">Select Member 3...</option>
                  {member3Options.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Selected Group Preview Strip */}
            {selectedMembers.length > 0 && (
              <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  {selectedMembers.map((member, idx) => (
                    <div key={member.id} className="flex items-center gap-2">
                      {idx > 0 && <span className="text-xs font-medium text-slate-400">+</span>}
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold ${getAvatarColor(
                          member.name
                        )}`}
                      >
                        {getInitials(member.name)}
                      </span>
                      <span className="text-sm font-medium text-slate-900">{member.name}</span>
                    </div>
                  ))}
                </div>

                {student1 && student2 && student3 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <label htmlFor="submittedBy" className="text-xs text-slate-500">
                      Submitted by:
                    </label>
                    <select
                      id="submittedBy"
                      value={submittedById}
                      onChange={(e) => setSubmittedById(e.target.value)}
                      className="text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      <option value={student1.id}>{student1.name}</option>
                      <option value={student2.id}>{student2.name}</option>
                      <option value={student3.id}>{student3.name}</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Website Project Proposal Fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="projectTitle"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Website Idea Title
                </label>
                <input
                  id="projectTitle"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="e.g., Campus Tech Club & Event Showcase Website"
                  maxLength={140}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="projectCategory"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  Website Category
                </label>
                <select
                  id="projectCategory"
                  value={projectCategory}
                  onChange={(e) => setProjectCategory(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {PROJECT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="projectIdea" className="block text-sm font-medium text-slate-800">
                  Website Idea Only (Concept &amp; Planned Pages)
                </label>
                <span className="text-xs text-slate-400 tabular-nums">
                  {projectIdea.length}/2000
                </span>
              </div>
              <textarea
                id="projectIdea"
                rows={5}
                value={projectIdea}
                onChange={(e) => setProjectIdea(e.target.value)}
                maxLength={2000}
                placeholder="Describe your HTML & CSS website idea only — the topic, target audience, and planned pages (e.g., Home, About, Gallery, Contact). Do not submit code or website files yet."
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600"
                required
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-4 border-t border-slate-200">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Only your group &amp; website idea are submitted now (Checkpoint 1).</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Submitting...' : 'Submit Website Idea'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
