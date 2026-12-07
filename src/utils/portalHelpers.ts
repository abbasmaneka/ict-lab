import type { BackupPayload, Pair, PairStatus, PortalState, Student } from '../types';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_PALETTE = [
  'bg-teal-700 text-white',
  'bg-slate-700 text-white',
  'bg-sky-700 text-white',
  'bg-indigo-700 text-white',
  'bg-amber-700 text-white',
  'bg-rose-700 text-white',
  'bg-emerald-700 text-white',
  'bg-cyan-700 text-white',
];

export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export function formatShortDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStatusLabel(status: PairStatus): string {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'pending':
      return 'Pending Review';
    case 'revision_requested':
      return 'Revision Requested';
    case 'rejected':
      return 'Rejected';
  }
}

export function getPairMemberIds(pair: Pair): string[] {
  const ids = [pair.student1Id, pair.student2Id];
  if (pair.student3Id) {
    ids.push(pair.student3Id);
  }
  return ids;
}

export function getActivePairedStudentIds(pairs: Pair[]): Set<string> {
  const ids = new Set<string>();
  for (const pair of pairs) {
    if (pair.status !== 'rejected') {
      for (const memberId of getPairMemberIds(pair)) {
        ids.add(memberId);
      }
    }
  }
  return ids;
}

export function getStudentPair(studentId: string, pairs: Pair[]): Pair | undefined {
  return pairs.find(
    (p) => p.status !== 'rejected' && getPairMemberIds(p).includes(studentId)
  );
}

export function buildStudentMap(students: Student[]): Map<string, Student> {
  const map = new Map<string, Student>();
  for (const s of students) {
    map.set(s.id, s);
  }
  return map;
}

export function downloadBackupJson(state: PortalState): void {
  const payload: BackupPayload = {
    exportedAt: new Date().toISOString(),
    courseTitle: state.courseTitle,
    semesterLabel: state.semesterLabel,
    teachers: state.teachers,
    students: state.students,
    pairs: state.pairs,
    checkpoints: state.checkpoints,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const slug = state.courseTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'course'}-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
