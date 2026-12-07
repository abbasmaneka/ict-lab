import type {
  BackupPayload,
  Checkpoint,
  Pair,
  PairStatus,
  PortalState,
} from '../types';

const TOKEN_STORAGE_KEY = 'ict_lab_instructor_token';

export function getInstructorToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setInstructorToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getInstructorToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const portalApi = {
  getState: () => request<PortalState>('/api/state'),

  checkSession: () => request<{ valid: boolean }>('/api/auth/session'),

  verifyPassword: (password: string) =>
    request<{ valid: boolean; token: string }>('/api/auth/verify-pin', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    request<{ token: string; state: PortalState }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  createPair: (payload: {
    student1Id: string;
    student2Id: string;
    student3Id: string;
    submittedById: string;
    projectTitle: string;
    projectCategory: string;
    projectIdea: string;
  }) =>
    request<{ pair: Pair; state: PortalState }>('/api/pairs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePair: (
    id: string,
    payload: {
      projectTitle?: string;
      projectCategory?: string;
      projectIdea?: string;
      progressNote?: string;
      student1Id?: string;
      student2Id?: string;
      student3Id?: string;
    }
  ) =>
    request<{ pair: Pair; state: PortalState }>(`/api/pairs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  reviewPair: (
    id: string,
    payload: { status: PairStatus; instructorFeedback?: string }
  ) =>
    request<{ pair: Pair; state: PortalState }>(`/api/pairs/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCheckpointSubmission: (
    pairId: string,
    checkpointId: string,
    payload: {
      completed?: boolean;
      note?: string;
      instructorVerified?: boolean;
      marksAwarded?: number;
    }
  ) =>
    request<{ pair: Pair; state: PortalState }>(
      `/api/pairs/${pairId}/checkpoints/${checkpointId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  deletePair: (id: string) =>
    request<PortalState>(`/api/pairs/${id}`, {
      method: 'DELETE',
    }),

  addStudents: (payload: {
    name?: string;
    names?: string[];
    section?: string;
    enrolled?: boolean;
  }) =>
    request<{ addedCount: number; state: PortalState }>('/api/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateStudent: (
    id: string,
    payload: { name?: string; enrolled?: boolean; section?: string }
  ) =>
    request<PortalState>(`/api/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteStudent: (id: string) =>
    request<PortalState>(`/api/students/${id}`, {
      method: 'DELETE',
    }),

  createCheckpoint: (payload: {
    title: string;
    description: string;
    dueDate: string;
    maxMarks: number;
  }) =>
    request<PortalState>('/api/checkpoints', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCheckpoint: (id: string, payload: Partial<Checkpoint>) =>
    request<PortalState>(`/api/checkpoints/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteCheckpoint: (id: string) =>
    request<PortalState>(`/api/checkpoints/${id}`, {
      method: 'DELETE',
    }),

  updateCourse: (payload: {
    courseTitle?: string;
    semesterLabel?: string;
    teachers?: string[];
  }) =>
    request<PortalState>('/api/course', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  importBackup: (payload: BackupPayload) =>
    request<PortalState>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetDefaults: () =>
    request<PortalState>('/api/backup/reset', {
      method: 'POST',
    }),
};
