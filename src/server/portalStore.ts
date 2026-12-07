import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { createDefaultPortalState } from '../data/defaultData.ts';
import type { Checkpoint, Pair, PairStatus, PortalState } from '../types.ts';
import type { ApiRequest, ApiResponse } from './types.ts';

const DEFAULT_INSTRUCTOR_PASSWORD =
  process.env.INSTRUCTOR_DEFAULT_PASSWORD || 'ictlab123';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const REDIS_STATE_KEY = 'ict_lab_portal_state';

export interface StoredPortalState extends PortalState {
  instructorPasswordHash?: string;
  sessionSecret?: string;
  instructorPin?: string;
}

let writeQueue: Promise<void> = Promise.resolve();

function getDataPaths(): { dataDir: string; dataFile: string } {
  if (process.env.VERCEL) {
    return {
      dataDir: '/tmp',
      dataFile: '/tmp/ict-lab-portal-state.json',
    };
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  return {
    dataDir,
    dataFile: path.join(dataDir, 'portal-state.json'),
  };
}

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  if (url && token) {
    return { url: url.replace(/\/$/, ''), token };
  }
  return null;
}

async function readStateFromRedis(): Promise<StoredPortalState | null> {
  const redis = getRedisConfig();
  if (!redis) return null;

  const res = await fetch(`${redis.url}/get/${encodeURIComponent(REDIS_STATE_KEY)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${redis.token}`,
    },
  });
  if (!res.ok) {
    throw new Error(`Redis read failed (${res.status})`);
  }
  const data = (await res.json()) as { result?: string | null };
  if (!data.result) return null;
  return JSON.parse(data.result) as StoredPortalState;
}

async function writeStateToRedis(state: StoredPortalState): Promise<void> {
  const redis = getRedisConfig();
  if (!redis) return;

  const res = await fetch(redis.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redis.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', REDIS_STATE_KEY, JSON.stringify(state)]),
  });
  if (!res.ok) {
    throw new Error(`Redis write failed (${res.status})`);
  }
}

export function generateId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${ts}-${rand}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function getEffectiveSigningSecret(state: StoredPortalState): string {
  return process.env.SESSION_SECRET || state.sessionSecret || '';
}

export function createSessionToken(secret: string): string {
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

export function verifySessionToken(token: string | undefined, secret: string): boolean {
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

export function extractBearerToken(req: ApiRequest): string | undefined {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  const headerStr = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!headerStr || !headerStr.startsWith('Bearer ')) return undefined;
  return headerStr.slice(7).trim();
}

export function getGroupMemberIds(pair: Pair): string[] {
  const ids = [pair.student1Id, pair.student2Id];
  if (pair.student3Id) ids.push(pair.student3Id);
  return ids;
}

export function recalculateProgress(pair: Pair, checkpoints: Checkpoint[]): number {
  if (!checkpoints.length) return 0;
  const completedCount = checkpoints.filter(
    (chk) => pair.checkpointSubmissions?.[chk.id]?.completed
  ).length;
  return Math.round((completedCount / checkpoints.length) * 100);
}

export function sanitizeStateForClient(state: StoredPortalState): PortalState {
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

export function isPairActive(status: PairStatus): boolean {
  return status !== 'rejected';
}

async function writeStateFileAtomic(state: StoredPortalState): Promise<void> {
  const { dataDir, dataFile } = getDataPaths();
  await fs.mkdir(dataDir, { recursive: true });
  const tmpFile = `${dataFile}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  await fs.rename(tmpFile, dataFile);
}

async function readRawState(): Promise<StoredPortalState | null> {
  if (getRedisConfig()) {
    return readStateFromRedis();
  }
  const { dataFile } = getDataPaths();
  try {
    const raw = await fs.readFile(dataFile, 'utf-8');
    return JSON.parse(raw) as StoredPortalState;
  } catch {
    return null;
  }
}

async function persistRawState(state: StoredPortalState): Promise<void> {
  if (getRedisConfig()) {
    await writeStateToRedis(state);
    return;
  }
  await writeStateFileAtomic(state);
}

function hydrateState(parsed: StoredPortalState | null): {
  state: StoredPortalState;
  needsSave: boolean;
} {
  if (!parsed || !Array.isArray(parsed.students) || !Array.isArray(parsed.checkpoints)) {
    return {
      state: {
        ...createDefaultPortalState(),
        instructorPasswordHash: hashPassword(DEFAULT_INSTRUCTOR_PASSWORD),
        sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
      },
      needsSave: true,
    };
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
    hydrated.sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
    needsSave = true;
  }

  const chk1 = hydrated.checkpoints.find((c) => c.id === 'chk-1');
  if (chk1 && chk1.title === 'Group Formation & Website Concept') {
    chk1.title = 'Group Formation & Website Idea';
    chk1.description =
      'Form a group of three enrolled classmates and submit your HTML & CSS website idea only (concept and planned pages — no code or website files yet) for instructor approval.';
    needsSave = true;
  }

  return { state: hydrated, needsSave };
}

export async function ensureDataFile(): Promise<StoredPortalState> {
  const raw = await readRawState();
  const { state, needsSave } = hydrateState(raw);
  if (needsSave) {
    await persistRawState(state);
  }
  return state;
}

export async function mutateState<T>(
  mutator: (state: StoredPortalState) => Promise<T> | T
): Promise<T> {
  let result!: T;
  const next = writeQueue.then(async () => {
    const state = await ensureDataFile();
    result = await mutator(state);
    await persistRawState(state);
  });
  writeQueue = next.catch(() => {});
  await next;
  return result;
}

export async function requireInstructor(
  req: ApiRequest,
  res: ApiResponse
): Promise<boolean> {
  const token = extractBearerToken(req);
  const state = await ensureDataFile();
  if (!verifySessionToken(token, getEffectiveSigningSecret(state))) {
    res.status(401).json({
      error: 'Instructor authentication required. Please unlock Instructor View.',
    });
    return false;
  }
  return true;
}
