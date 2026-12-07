import crypto from 'crypto';
import { createDefaultPortalState } from '../data/defaultData.ts';
import type {
  BackupPayload,
  Checkpoint,
  Pair,
  PairStatus,
  Student,
} from '../types.ts';
import {
  createSessionToken,
  ensureDataFile,
  extractBearerToken,
  generateId,
  getEffectiveSigningSecret,
  getGroupMemberIds,
  hashPassword,
  isPairActive,
  mutateState,
  recalculateProgress,
  requireInstructor,
  sanitizeStateForClient,
  verifyPassword,
  verifySessionToken,
} from './portalStore.ts';
import { type ApiRequest, type ApiResponse, getParam, readJsonBody } from './types.ts';

export async function handleGetState(_req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const state = await ensureDataFile();
    res.status(200).json(sanitizeStateForClient(state));
  } catch (err) {
    res.status(500).json({ error: (err as Error).message || 'Failed to load state' });
  }
}

export async function handleGetSession(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const state = await ensureDataFile();
    const token = extractBearerToken(req);
    res.status(200).json({
      valid: verifySessionToken(token, getEffectiveSigningSecret(state)),
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function handleVerifyPin(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const { pin, password } = await readJsonBody<{ pin?: string; password?: string }>(req);
    const candidate = String(password ?? pin ?? '');
    const state = await ensureDataFile();
    const valid =
      Boolean(state.instructorPasswordHash) &&
      verifyPassword(candidate, state.instructorPasswordHash!);

    if (!valid) {
      res.status(401).json({ valid: false, error: 'Incorrect instructor password.' });
      return;
    }

    const token = createSessionToken(getEffectiveSigningSecret(state));
    res.status(200).json({ valid: true, token });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}

export async function handleChangePassword(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const { currentPassword, newPassword } = await readJsonBody<{
      currentPassword?: string;
      newPassword?: string;
    }>(req);

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }
    if (newPassword.trim().length < 4) {
      res.status(400).json({ error: 'New password must be at least 4 characters long.' });
      return;
    }

    const result = await mutateState((state) => {
      if (
        !state.instructorPasswordHash ||
        !verifyPassword(currentPassword, state.instructorPasswordHash)
      ) {
        throw new Error('Current instructor password is incorrect.');
      }

      state.instructorPasswordHash = hashPassword(newPassword.trim());
      if (!process.env.SESSION_SECRET) {
        state.sessionSecret = crypto.randomBytes(32).toString('hex');
      }
      const nextToken = createSessionToken(getEffectiveSigningSecret(state));

      return {
        token: nextToken,
        state: sanitizeStateForClient(state),
      };
    });

    res.status(200).json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Failed to update password.' });
  }
}

export async function handleCreatePair(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const {
      student1Id,
      student2Id,
      student3Id,
      submittedById,
      projectTitle,
      projectCategory,
      projectIdea,
    } = await readJsonBody<{
      student1Id?: string;
      student2Id?: string;
      student3Id?: string;
      submittedById?: string;
      projectTitle?: string;
      projectCategory?: string;
      projectIdea?: string;
    }>(req);

    if (!student1Id || !student2Id || !student3Id) {
      res.status(400).json({ error: 'All three group members are required.' });
      return;
    }
    if (new Set([student1Id, student2Id, student3Id]).size !== 3) {
      res.status(400).json({ error: 'All three group members must be distinct students.' });
      return;
    }
    if (!projectTitle?.trim() || !projectIdea?.trim()) {
      res.status(400).json({ error: 'Website project title and proposal are required.' });
      return;
    }

    const created = await mutateState((state) => {
      const selectedIds = [student1Id, student2Id, student3Id];
      const allEnrolled = selectedIds.every((id) =>
        state.students.some((s) => s.id === id && s.enrolled)
      );
      if (!allEnrolled) {
        throw new Error('All three students must be currently enrolled in the course.');
      }

      const conflict = state.pairs.find(
        (p) =>
          isPairActive(p.status) &&
          getGroupMemberIds(p).some((memberId) => selectedIds.includes(memberId))
      );
      if (conflict) {
        throw new Error(
          'One or more selected students are already assigned to an active group.'
        );
      }

      const now = new Date().toISOString();
      const firstCheckpoint = [...state.checkpoints].sort((a, b) => a.order - b.order)[0];
      const checkpointSubmissions: Pair['checkpointSubmissions'] = {};
      if (firstCheckpoint) {
        checkpointSubmissions[firstCheckpoint.id] = {
          completed: true,
          note: '3-member group formed and HTML/CSS website idea submitted.',
          updatedAt: now,
          instructorVerified: false,
        };
      }

      const newPair: Pair = {
        id: generateId('grp'),
        student1Id,
        student2Id,
        student3Id,
        submittedById:
          submittedById && selectedIds.includes(submittedById) ? submittedById : student1Id,
        projectTitle: projectTitle.trim().slice(0, 140),
        projectCategory: (projectCategory || 'Portfolio & Personal Site').trim().slice(0, 80),
        projectIdea: projectIdea.trim().slice(0, 2000),
        status: 'pending',
        instructorFeedback: '',
        reviewedAt: null,
        progressPercent: 0,
        progressNote: '',
        checkpointSubmissions,
        createdAt: now,
        updatedAt: now,
      };
      newPair.progressPercent = recalculateProgress(newPair, state.checkpoints);

      state.pairs.unshift(newPair);
      return { pair: newPair, state: sanitizeStateForClient(state) };
    });

    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message || 'Unable to register group.' });
  }
}

export async function handleUpdatePair(req: ApiRequest, res: ApiResponse): Promise<void> {
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Group ID is required.' });
      return;
    }

    const {
      projectTitle,
      projectCategory,
      projectIdea,
      progressNote,
      student1Id,
      student2Id,
      student3Id,
    } = await readJsonBody<{
      projectTitle?: string;
      projectCategory?: string;
      projectIdea?: string;
      progressNote?: string;
      student1Id?: string;
      student2Id?: string;
      student3Id?: string;
    }>(req);

    const updated = await mutateState((state) => {
      const pair = state.pairs.find((p) => p.id === id);
      if (!pair) {
        throw new Error('Group not found.');
      }

      if (student1Id && student2Id && student3Id) {
        const selectedIds = [student1Id, student2Id, student3Id];
        if (new Set(selectedIds).size !== 3) {
          throw new Error('Group members must be three different students.');
        }
        const conflict = state.pairs.find(
          (p) =>
            p.id !== id &&
            isPairActive(p.status) &&
            getGroupMemberIds(p).some((memberId) => selectedIds.includes(memberId))
        );
        if (conflict) {
          throw new Error('One or more selected students are already in another active group.');
        }
        pair.student1Id = student1Id;
        pair.student2Id = student2Id;
        pair.student3Id = student3Id;
      }

      if (typeof projectTitle === 'string' && projectTitle.trim()) {
        pair.projectTitle = projectTitle.trim().slice(0, 140);
      }
      if (typeof projectCategory === 'string' && projectCategory.trim()) {
        pair.projectCategory = projectCategory.trim().slice(0, 80);
      }
      if (typeof projectIdea === 'string' && projectIdea.trim()) {
        pair.projectIdea = projectIdea.trim().slice(0, 2000);
      }
      if (typeof progressNote === 'string') {
        pair.progressNote = progressNote.trim().slice(0, 1000);
      }

      if (pair.status === 'revision_requested' && (projectTitle || projectIdea)) {
        pair.status = 'pending';
      }

      pair.updatedAt = new Date().toISOString();
      pair.progressPercent = recalculateProgress(pair, state.checkpoints);
      return { pair, state: sanitizeStateForClient(state) };
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleReviewPair(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 1);
    if (!id) {
      res.status(400).json({ error: 'Group ID is required.' });
      return;
    }

    const { status, instructorFeedback } = await readJsonBody<{
      status?: PairStatus;
      instructorFeedback?: string;
    }>(req);

    if (!status || !['approved', 'rejected', 'revision_requested', 'pending'].includes(status)) {
      res.status(400).json({ error: 'Invalid review status.' });
      return;
    }

    const updated = await mutateState((state) => {
      const pair = state.pairs.find((p) => p.id === id);
      if (!pair) {
        throw new Error('Group not found.');
      }

      const now = new Date().toISOString();
      pair.status = status;
      pair.reviewedAt = status === 'pending' ? null : now;
      pair.updatedAt = now;

      if (typeof instructorFeedback === 'string' && instructorFeedback.trim()) {
        pair.instructorFeedback = instructorFeedback.trim().slice(0, 1000);
      } else if (status === 'approved') {
        pair.instructorFeedback =
          'Website idea approved. You may proceed to the upcoming HTML & CSS design checkpoints.';
      } else if (status === 'revision_requested') {
        pair.instructorFeedback = 'Please refine your website idea and resubmit.';
      } else if (status === 'rejected') {
        pair.instructorFeedback = 'Website idea rejected by instructor.';
      }

      const firstCheckpoint = [...state.checkpoints].sort((a, b) => a.order - b.order)[0];
      if (firstCheckpoint && status === 'approved') {
        pair.checkpointSubmissions[firstCheckpoint.id] = {
          completed: true,
          note:
            pair.checkpointSubmissions[firstCheckpoint.id]?.note ||
            '3-member group formed and HTML/CSS website idea submitted.',
          updatedAt: now,
          instructorVerified: true,
          marksAwarded:
            pair.checkpointSubmissions[firstCheckpoint.id]?.marksAwarded ??
            firstCheckpoint.maxMarks,
        };
      }

      pair.progressPercent = recalculateProgress(pair, state.checkpoints);
      return { pair, state: sanitizeStateForClient(state) };
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleUpdateCheckpointSubmission(
  req: ApiRequest,
  res: ApiResponse
): Promise<void> {
  try {
    const id = getParam(req, 'id', 2);
    const checkpointId = getParam(req, 'checkpointId', 0);
    if (!id || !checkpointId) {
      res.status(400).json({ error: 'Group ID and Checkpoint ID are required.' });
      return;
    }

    const { completed, note, instructorVerified, marksAwarded } = await readJsonBody<{
      completed?: boolean;
      note?: string;
      instructorVerified?: boolean;
      marksAwarded?: number;
    }>(req);

    const isInstructorFieldRequested =
      typeof instructorVerified === 'boolean' || typeof marksAwarded === 'number';
    if (isInstructorFieldRequested && !(await requireInstructor(req, res))) {
      return;
    }

    const updated = await mutateState((state) => {
      const pair = state.pairs.find((p) => p.id === id);
      if (!pair) throw new Error('Group not found.');

      const checkpoint = state.checkpoints.find((c) => c.id === checkpointId);
      if (!checkpoint) throw new Error('Checkpoint not found.');

      const now = new Date().toISOString();
      const existing = pair.checkpointSubmissions[checkpointId] || {
        completed: false,
        note: '',
        updatedAt: now,
        instructorVerified: false,
      };

      const nextSubmission = {
        completed: typeof completed === 'boolean' ? completed : existing.completed,
        note: typeof note === 'string' ? note.trim().slice(0, 1000) : existing.note,
        updatedAt: now,
        instructorVerified:
          typeof instructorVerified === 'boolean'
            ? instructorVerified
            : existing.instructorVerified,
        marksAwarded:
          typeof marksAwarded === 'number' && !Number.isNaN(marksAwarded)
            ? Math.max(0, Math.min(checkpoint.maxMarks, marksAwarded))
            : existing.marksAwarded,
      };

      pair.checkpointSubmissions[checkpointId] = nextSubmission;
      pair.updatedAt = now;
      pair.progressPercent = recalculateProgress(pair, state.checkpoints);

      return { pair, state: sanitizeStateForClient(state) };
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleDeletePair(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Group ID is required.' });
      return;
    }

    const updated = await mutateState((state) => {
      const before = state.pairs.length;
      state.pairs = state.pairs.filter((p) => p.id !== id);
      if (state.pairs.length === before) {
        throw new Error('Group not found.');
      }
      return sanitizeStateForClient(state);
    });
    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleAddStudents(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const { name, names, section, enrolled } = await readJsonBody<{
      name?: string;
      names?: string[];
      section?: string;
      enrolled?: boolean;
    }>(req);

    const rawNames = Array.isArray(names)
      ? names
      : typeof name === 'string'
      ? [name]
      : [];

    const cleaned = rawNames
      .filter((n): n is string => typeof n === 'string')
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    if (cleaned.length === 0) {
      res.status(400).json({ error: 'Provide at least one student name.' });
      return;
    }

    const updated = await mutateState((state) => {
      const now = new Date().toISOString();
      const existingLower = new Set(state.students.map((s) => s.name.toLowerCase()));
      let addedCount = 0;

      for (const studentName of cleaned) {
        if (existingLower.has(studentName.toLowerCase())) continue;
        existingLower.add(studentName.toLowerCase());
        const newStudent: Student = {
          id: generateId('stu'),
          name: studentName.slice(0, 100),
          section: (section || state.courseTitle).trim().slice(0, 80),
          enrolled: typeof enrolled === 'boolean' ? enrolled : true,
          addedAt: now,
        };
        state.students.push(newStudent);
        addedCount += 1;
      }

      state.students.sort((a, b) => a.name.localeCompare(b.name));
      return { addedCount, state: sanitizeStateForClient(state) };
    });

    res.status(201).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleUpdateStudent(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Student ID is required.' });
      return;
    }

    const { name, enrolled, section } = await readJsonBody<{
      name?: string;
      enrolled?: boolean;
      section?: string;
    }>(req);

    const updated = await mutateState((state) => {
      const student = state.students.find((s) => s.id === id);
      if (!student) throw new Error('Student not found.');

      if (typeof name === 'string' && name.trim()) {
        student.name = name.trim().slice(0, 100);
      }
      if (typeof enrolled === 'boolean') {
        student.enrolled = enrolled;
      }
      if (typeof section === 'string' && section.trim()) {
        student.section = section.trim().slice(0, 80);
      }

      state.students.sort((a, b) => a.name.localeCompare(b.name));
      return sanitizeStateForClient(state);
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleDeleteStudent(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Student ID is required.' });
      return;
    }

    const updated = await mutateState((state) => {
      const inActiveGroup = state.pairs.some(
        (p) => isPairActive(p.status) && getGroupMemberIds(p).includes(id)
      );
      if (inActiveGroup) {
        throw new Error('Cannot remove a student currently assigned to an active group.');
      }
      const before = state.students.length;
      state.students = state.students.filter((s) => s.id !== id);
      if (state.students.length === before) {
        throw new Error('Student not found.');
      }
      return sanitizeStateForClient(state);
    });
    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleCreateCheckpoint(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const { title, description, dueDate, maxMarks } = await readJsonBody<{
      title?: string;
      description?: string;
      dueDate?: string;
      maxMarks?: number;
    }>(req);

    if (!title?.trim()) {
      res.status(400).json({ error: 'Checkpoint title is required.' });
      return;
    }

    const updated = await mutateState((state) => {
      const maxOrder = state.checkpoints.reduce((m, c) => Math.max(m, c.order), 0);
      const newCheckpoint: Checkpoint = {
        id: generateId('chk'),
        title: title.trim().slice(0, 120),
        description: (description || '').trim().slice(0, 500),
        dueDate: dueDate || new Date().toISOString().slice(0, 10),
        maxMarks: Math.max(0, Number(maxMarks) || 10),
        order: maxOrder + 1,
        createdAt: new Date().toISOString(),
      };
      state.checkpoints.push(newCheckpoint);
      for (const pair of state.pairs) {
        pair.progressPercent = recalculateProgress(pair, state.checkpoints);
      }
      return sanitizeStateForClient(state);
    });

    res.status(201).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleUpdateCheckpoint(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Checkpoint ID is required.' });
      return;
    }

    const { title, description, dueDate, maxMarks, order } = await readJsonBody<
      Partial<Checkpoint>
    >(req);

    const updated = await mutateState((state) => {
      const chk = state.checkpoints.find((c) => c.id === id);
      if (!chk) throw new Error('Checkpoint not found.');

      if (typeof title === 'string' && title.trim()) chk.title = title.trim().slice(0, 120);
      if (typeof description === 'string') chk.description = description.trim().slice(0, 500);
      if (typeof dueDate === 'string' && dueDate.trim()) chk.dueDate = dueDate.trim();
      if (typeof maxMarks === 'number' && !Number.isNaN(maxMarks)) {
        chk.maxMarks = Math.max(0, maxMarks);
      }
      if (typeof order === 'number' && !Number.isNaN(order)) {
        chk.order = order;
      }

      state.checkpoints.sort((a, b) => a.order - b.order);
      return sanitizeStateForClient(state);
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleDeleteCheckpoint(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const id = getParam(req, 'id', 0);
    if (!id) {
      res.status(400).json({ error: 'Checkpoint ID is required.' });
      return;
    }

    const updated = await mutateState((state) => {
      const before = state.checkpoints.length;
      state.checkpoints = state.checkpoints.filter((c) => c.id !== id);
      if (state.checkpoints.length === before) {
        throw new Error('Checkpoint not found.');
      }
      state.checkpoints.forEach((c, idx) => {
        c.order = idx + 1;
      });
      for (const pair of state.pairs) {
        delete pair.checkpointSubmissions[id];
        pair.progressPercent = recalculateProgress(pair, state.checkpoints);
      }
      return sanitizeStateForClient(state);
    });
    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleUpdateCourse(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const { courseTitle, semesterLabel, teachers } = await readJsonBody<{
      courseTitle?: string;
      semesterLabel?: string;
      teachers?: string[];
    }>(req);

    const updated = await mutateState((state) => {
      if (typeof courseTitle === 'string' && courseTitle.trim()) {
        state.courseTitle = courseTitle.trim().slice(0, 80);
      }
      if (typeof semesterLabel === 'string' && semesterLabel.trim()) {
        state.semesterLabel = semesterLabel.trim().slice(0, 80);
      }
      if (Array.isArray(teachers)) {
        const cleaned = teachers
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim())
          .filter(Boolean);
        if (cleaned.length > 0) state.teachers = cleaned;
      }
      return sanitizeStateForClient(state);
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleImportBackup(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const payload = await readJsonBody<BackupPayload>(req);
    if (
      !payload ||
      typeof payload.courseTitle !== 'string' ||
      !Array.isArray(payload.students) ||
      !Array.isArray(payload.pairs) ||
      !Array.isArray(payload.checkpoints)
    ) {
      res.status(400).json({
        error:
          'Invalid backup format. Expected courseTitle, students, pairs, and checkpoints arrays.',
      });
      return;
    }

    const updated = await mutateState((state) => {
      state.courseTitle = payload.courseTitle.trim() || 'ICT-Lab (C)';
      state.semesterLabel = (payload.semesterLabel || 'Current Semester').trim();
      if (Array.isArray(payload.teachers) && payload.teachers.length > 0) {
        state.teachers = payload.teachers;
      }
      state.students = [...payload.students].sort((a, b) => a.name.localeCompare(b.name));
      state.checkpoints = [...payload.checkpoints].sort((a, b) => a.order - b.order);
      state.pairs = payload.pairs.map((p) => ({
        ...p,
        progressPercent:
          typeof p.progressPercent === 'number'
            ? p.progressPercent
            : recalculateProgress(p, state.checkpoints),
      }));
      return sanitizeStateForClient(state);
    });

    res.status(200).json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
}

export async function handleResetBackup(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (!(await requireInstructor(req, res))) return;
  try {
    const updated = await mutateState((state) => {
      const defaults = createDefaultPortalState();
      state.courseTitle = defaults.courseTitle;
      state.semesterLabel = defaults.semesterLabel;
      state.teachers = defaults.teachers;
      state.students = defaults.students;
      state.pairs = defaults.pairs;
      state.checkpoints = defaults.checkpoints;
      return sanitizeStateForClient(state);
    });
    res.status(200).json(updated);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
}
