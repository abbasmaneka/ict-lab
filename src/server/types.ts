import type { IncomingMessage } from 'http';

export interface ApiRequest {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  params?: Record<string, string | undefined>;
  body?: unknown;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  end: (body?: string) => void;
}

export function getParam(
  req: ApiRequest,
  name: string,
  fallbackSegmentsFromEnd?: number
): string {
  const fromParams = req.params?.[name];
  if (typeof fromParams === 'string' && fromParams.length > 0) {
    return decodeURIComponent(fromParams);
  }

  const fromQuery = req.query?.[name];
  if (typeof fromQuery === 'string' && fromQuery.length > 0) {
    return decodeURIComponent(fromQuery);
  }
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string' && fromQuery[0].length > 0) {
    return decodeURIComponent(fromQuery[0]);
  }

  if (typeof fallbackSegmentsFromEnd === 'number' && req.url) {
    const cleanPath = req.url.split('?')[0] || '';
    const segments = cleanPath.split('/').filter(Boolean);
    const idx = segments.length - 1 - fallbackSegmentsFromEnd;
    if (idx >= 0 && segments[idx]) {
      return decodeURIComponent(segments[idx]);
    }
  }

  return '';
}

export async function readJsonBody<T = Record<string, unknown>>(req: ApiRequest): Promise<T> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return (req.body.trim() ? JSON.parse(req.body) : {}) as T;
    }
    if (Buffer.isBuffer(req.body)) {
      const str = req.body.toString('utf-8').trim();
      return (str ? JSON.parse(str) : {}) as T;
    }
    return req.body as T;
  }

  const stream = req as unknown as IncomingMessage;
  if (typeof stream.on !== 'function') {
    return {} as T;
  }

  const chunks: Buffer[] = [];
  let totalBytes = 0;
  const maxBytes = 5 * 1024 * 1024;

  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new Error('Request payload exceeds 5MB limit.');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

export function sendMethodNotAllowed(res: ApiResponse, allowed: string[]): void {
  res.setHeader('Allow', allowed.join(', '));
  res.status(405).json({ error: `Method not allowed. Expected: ${allowed.join(', ')}` });
}
