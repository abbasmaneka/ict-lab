import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { createDefaultPortalState } from './src/data/defaultData.ts';
import type {
  BackupPayload,
  Checkpoint,
  Pair,
  PairStatus,
  PortalState,
  Student,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'portal-state.json');

const DEFAULT_INSTRUCTOR_PASSWORD =
  process.env.INSTRUCTOR_DEFAULT_PASSWORD || 'ictlab123';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface StoredPortalState extends PortalState {
  instructorPasswordHash?: string;
  sessionSecret?: string;
  instructorPin?: string;
}

let writeQueue: Promise<void> = Promise.resolve();

function generateId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${ts}-${rand}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function createSessionToken(secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'instructor',
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string | undefined, secret: string): boolean {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf-8')
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'instructor' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
  return authHeader.slice(7).trim();
}

function getGroupMemberIds(pair: Pair): string[] {
  const ids = [pair.student1Id, pair.student2Id];
  if (pair.student3Id) ids.push(pair.student3Id);
  return ids;
}

function recalculateProgress(pair: Pair, checkpoints: Checkpoint[]): number {
  if (!checkpoints.length) return 0;
  const completedCount = checkpoints.filter(
    (chk) => pair.checkpointSubmissions?.[chk.id]?.completed
  ).length;
  return Math.round((completedCount / checkpoints.length) * 100);
}

function sanitizeStateForClient(state: StoredPortalState): PortalState {
  const {
    instructorPasswordHash: _hash,
    sessionSecret: _secret,
    instructorPin: _legacyPin,
    ...rest
  } = state;
  return {
    ...rest,
    hasInstructorPin: true,
  };
}

async function writeStateAtomic(state: StoredPortalState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.${Date.now()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tmpFile, DATA_FILE);
}

async function ensureDataFile(): Promise<StoredPortalState> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as StoredPortalState;
    if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.checkpoints)) {
      throw new Error('Invalid stored portal state');
    }

    let needsSave = false;
    const hydrated: StoredPortalState = {
      ...createDefaultPortalState(),
      ...parsed,
      teachers:
        Array.isArray(parsed.teachers) && parsed.teachers.length > 0
          ? parsed.teachers
          : ['Muhammad Waleed Ahmad', 'Sania Khalid'],
    };

    if (!hydrated.instructorPasswordHash) {
      const seedPass =
        hydrated.instructorPin && hydrated.instructorPin.trim().length > 0
          ? hydrated.instructorPin.trim()
          : DEFAULT_INSTRUCTOR_PASSWORD;
      hydrated.instructorPasswordHash = hashPassword(seedPass);
      delete hydrated.instructorPin;
      needsSave = true;
    }

    if (!hydrated.sessionSecret) {
      hydrated.sessionSecret = crypto.randomBytes(32).toString('hex');
      needsSave = true;
    }

    const chk1 = hydrated.checkpoints.find((c) => c.id === 'chk-1');
    if (chk1 && chk1.title === 'Group Formation & Website Concept') {
      chk1.title = 'Group Formation & Website Idea';
      chk1.description =
        'Form a group of three enrolled classmates and submit your HTML & CSS website idea only (concept and planned pages — no code or website files yet) for instructor approval.';
      needsSave = true;
    }

    if (needsSave) {
      await writeStateAtomic(hydrated);
    }
    return hydrated;
  } catch {
    const initial: StoredPortalState = {
      ...createDefaultPortalState(),
      instructorPasswordHash: hashPassword(DEFAULT_INSTRUCTOR_PASSWORD),
      sessionSecret: crypto.randomBytes(32).toString('hex'),
    };
    await writeStateAtomic(initial);
    return initial;
  }
}

async function mutateState<T>(
  mutator: (state: StoredPortalState) => Promise<T> | T
): Promise<T> {
  let result!: T;
  const next = writeQueue.then(async () => {
    const state = await ensureDataFile();
    result = await mutator(state);
    await writeStateAtomic(state);
  });
  writeQueue = next.catch(() => {});
  await next;
  return result;
}

function isPairActive(status: PairStatus): boolean {
  return status !== 'rejected';
}

async function requireInstructor(req: Request, res: Response): Promise<boolean> {
  const token = extractBearerToken(req);
  const state = await ensureDataFile();
  if (!verifySessionToken(token, state.sessionSecret || '')) {
    res.status(401).json({
      error: 'Instructor authentication required. Please unlock Instructor View.',
    });
    return false;
  }
  return true;
}

async function startServer() {
  await ensureDataFile();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/state', async (_req, res) => {
    try {
      const state = await ensureDataFile();
      res.json(sanitizeStateForClient(state));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message || 'Failed to load state' });
    }
  });

  app.get('/api/auth/session', async (req, res) => {
    try {
      const state = await ensureDataFile();
      const token = extractBearerToken(req);
      res.json({
        valid: verifySessionToken(token, state.sessionSecret || ''),
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/verify-pin', async (req, res) => {
    try {
      const { pin, password } = req.body as { pin?: string; password?: string };
      const candidate = String(password ?? pin ?? '');
      const state = await ensureDataFile();
      const valid =
        Boolean(state.instructorPasswordHash) &&
        verifyPassword(candidate, state.instructorPasswordHash!);

      if (!valid) {
        res.status(401).json({ valid: false, error: 'Incorrect instructor password.' });
        return;
      }

      const token = createSessionToken(state.sessionSecret!);
      res.json({ valid: true, token });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/auth/change-password', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { currentPassword, newPassword } = req.body as {
        currentPassword?: string;
        newPassword?: string;
      };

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
        state.sessionSecret = crypto.randomBytes(32).toString('hex');
        const nextToken = createSessionToken(state.sessionSecret);

        return {
          token: nextToken,
          state: sanitizeStateForClient(state),
        };
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Failed to update password.' });
    }
  });

  app.post('/api/pairs', async (req, res) => {
    try {
      const {
        student1Id,
        student2Id,
        student3Id,
        submittedById,
        projectTitle,
        projectCategory,
        projectIdea,
      } = req.body as {
        student1Id?: string;
        student2Id?: string;
        student3Id?: string;
        submittedById?: string;
        projectTitle?: string;
        projectCategory?: string;
        projectIdea?: string;
      };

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
  });

  app.patch('/api/pairs/:id', async (req, res) => {
    try {
      const { id } = req.params;
      const {
        projectTitle,
        projectCategory,
        projectIdea,
        progressNote,
        student1Id,
        student2Id,
        student3Id,
      } = req.body as {
        projectTitle?: string;
        projectCategory?: string;
        projectIdea?: string;
        progressNote?: string;
        student1Id?: string;
        student2Id?: string;
        student3Id?: string;
      };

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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/pairs/:id/review', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
      const { status, instructorFeedback } = req.body as {
        status?: PairStatus;
        instructorFeedback?: string;
      };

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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/pairs/:id/checkpoints/:checkpointId', async (req, res) => {
    try {
      const { id, checkpointId } = req.params;
      const { completed, note, instructorVerified, marksAwarded } = req.body as {
        completed?: boolean;
        note?: string;
        instructorVerified?: boolean;
        marksAwarded?: number;
      };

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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/pairs/:id', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
      const updated = await mutateState((state) => {
        const before = state.pairs.length;
        state.pairs = state.pairs.filter((p) => p.id !== id);
        if (state.pairs.length === before) {
          throw new Error('Group not found.');
        }
        return sanitizeStateForClient(state);
      });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/students', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { name, names, section, enrolled } = req.body as {
        name?: string;
        names?: string[];
        section?: string;
        enrolled?: boolean;
      };

      const rawNames = Array.isArray(names)
        ? names
        : typeof name === 'string'
        ? [name]
        : [];

      const cleaned = rawNames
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
            section: (section || state.courseTitle).trim(),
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
  });

  app.patch('/api/students/:id', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
      const { name, enrolled, section } = req.body as {
        name?: string;
        enrolled?: boolean;
        section?: string;
      };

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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/students/:id', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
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
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/checkpoints', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { title, description, dueDate, maxMarks } = req.body as {
        title?: string;
        description?: string;
        dueDate?: string;
        maxMarks?: number;
      };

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
  });

  app.patch('/api/checkpoints/:id', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
      const { title, description, dueDate, maxMarks, order } = req.body as Partial<Checkpoint>;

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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/checkpoints/:id', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { id } = req.params;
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
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.patch('/api/course', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const { courseTitle, semesterLabel, teachers } = req.body as {
        courseTitle?: string;
        semesterLabel?: string;
        teachers?: string[];
      };

      const updated = await mutateState((state) => {
        if (typeof courseTitle === 'string' && courseTitle.trim()) {
          state.courseTitle = courseTitle.trim().slice(0, 80);
        }
        if (typeof semesterLabel === 'string' && semesterLabel.trim()) {
          state.semesterLabel = semesterLabel.trim().slice(0, 80);
        }
        if (Array.isArray(teachers)) {
          const cleaned = teachers.map((t) => t.trim()).filter(Boolean);
          if (cleaned.length > 0) state.teachers = cleaned;
        }
        return sanitizeStateForClient(state);
      });

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/backup/import', async (req, res) => {
    if (!(await requireInstructor(req, res))) return;
    try {
      const payload = req.body as BackupPayload;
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

      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/backup/reset', async (req, res) => {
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
      res.json(updated);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
