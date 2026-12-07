export type PairStatus = 'pending' | 'approved' | 'revision_requested' | 'rejected';

export interface Student {
  id: string;
  name: string;
  section: string;
  enrolled: boolean;
  addedAt: string;
}

export interface CheckpointSubmission {
  completed: boolean;
  note: string;
  updatedAt: string;
  instructorVerified: boolean;
  marksAwarded?: number;
}

export interface Pair {
  id: string;
  student1Id: string;
  student2Id: string;
  student3Id?: string | null;
  submittedById: string;
  projectTitle: string;
  projectCategory: string;
  projectIdea: string;
  status: PairStatus;
  instructorFeedback: string;
  reviewedAt: string | null;
  progressPercent: number;
  progressNote: string;
  checkpointSubmissions: Record<string, CheckpointSubmission>;
  createdAt: string;
  updatedAt: string;
}

export interface Checkpoint {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  maxMarks: number;
  order: number;
  createdAt: string;
}

export interface PortalState {
  exportedAt?: string;
  courseTitle: string;
  semesterLabel: string;
  teachers: string[];
  students: Student[];
  pairs: Pair[];
  checkpoints: Checkpoint[];
  hasInstructorPin?: boolean;
}

export interface BackupPayload {
  exportedAt: string;
  courseTitle: string;
  semesterLabel: string;
  teachers?: string[];
  students: Student[];
  pairs: Pair[];
  checkpoints: Checkpoint[];
}

export const PROJECT_CATEGORIES = [
  'Portfolio & Personal Site',
  'Landing Page & Marketing',
  'E-Commerce / Storefront',
  'Educational & Informational',
  'Blog & Editorial',
  'Restaurant & Hospitality',
  'Dashboard & UI Showcase',
  'Other HTML/CSS Website',
] as const;
