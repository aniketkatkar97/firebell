import type { z } from 'zod';
import { ProblemError, type Problem } from './problem';
import { authTokenSchema } from './schemas';

const API_ORIGIN: string = import.meta.env.VITE_API_URL ?? '';

export type AuthStatus = 'unknown' | 'signedIn' | 'signedOut';

// The access token lives in this closure only, never in storage (CLAUDE.md rule 2).
let accessToken: string | null = null;
let status: AuthStatus = 'unknown';
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let refreshInFlight: Promise<string> | null = null;
let bootPromise: Promise<void> | null = null;

const statusListeners = new Set<() => void>();
const tokenListeners = new Set<(token: string | null) => void>();
let sessionExpiredHandler: () => void = () => undefined;

function setStatus(next: AuthStatus) {
  if (status === next) return;
  status = next;
  statusListeners.forEach((l) => l());
}

export const authStore = {
  getStatus: () => status,
  getToken: () => accessToken,
  subscribe(listener: () => void) {
    statusListeners.add(listener);
    return () => statusListeners.delete(listener);
  },
  /** Fires after login and after each refresh, so the socket can reconnect with the new token. */
  onToken(listener: (token: string | null) => void) {
    tokenListeners.add(listener);
    return () => tokenListeners.delete(listener);
  },
  /** Called once when a refresh fails mid-session: clear the cache and go to /login?next=… */
  onSessionExpired(handler: () => void) {
    sessionExpiredHandler = handler;
  },
};

export function setSession(token: string, expiresIn: number) {
  accessToken = token;
  clearTimeout(refreshTimer);
  // Proactive refresh about 60 s before the token expires.
  const delay = Math.max(expiresIn - 60, 5) * 1000;
  refreshTimer = setTimeout(() => void refreshAccessToken().catch(expireSession), delay);
  setStatus('signedIn');
  tokenListeners.forEach((l) => l(token));
}

export function clearSession() {
  accessToken = null;
  clearTimeout(refreshTimer);
  setStatus('signedOut');
  tokenListeners.forEach((l) => l(null));
}

function expireSession() {
  if (status === 'signedOut') return;
  clearSession();
  sessionExpiredHandler();
}

async function toProblemError(res: Response): Promise<ProblemError> {
  const retry = res.headers.get('Retry-After');
  const retryAfter = retry ? Number(retry) : null;
  let problem: Problem;
  try {
    problem = (await res.json()) as Problem;
    if (typeof problem.type !== 'string') throw new Error('not a problem document');
  } catch {
    problem = {
      type: 'unexpected-response',
      title: `Request failed (${res.status})`,
      status: res.status,
      detail: 'The server sent an unexpected response.',
    };
  }
  return new ProblemError(
    { ...problem, requestId: problem.requestId ?? res.headers.get('X-Request-Id') ?? undefined },
    retryAfter,
  );
}

/** One shared refresh: every concurrent 401 awaits the same promise. */
export function refreshAccessToken(): Promise<string> {
  refreshInFlight ??= (async () => {
    const res = await fetch(`${API_ORIGIN}/v1/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) throw await toProblemError(res);
    const body = parseResponse(authTokenSchema, await res.json(), 'POST /v1/auth/refresh');
    setSession(body.accessToken, body.expiresIn);
    return body.accessToken;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** Restores the session on app boot. Resolves whether or not a session exists. */
export function bootSession(): Promise<void> {
  bootPromise ??= refreshAccessToken().then(
    () => undefined,
    () => clearSession(),
  );
  return bootPromise;
}

/**
 * Contract drift detector. Throws in tests, warns in dev, and lets the raw data through in
 * production so an additive backend change never takes the UI down.
 */
export function parseResponse<S extends z.ZodType>(
  schema: S,
  data: unknown,
  label: string,
): z.infer<S> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issues = result.error.issues
    .slice(0, 5)
    .map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    .join('; ');
  const message = `[contract drift] ${label}: ${issues}`;
  if (import.meta.env.MODE === 'test') throw new Error(message);
  if (import.meta.env.DEV) console.warn(message, data);
  return data as z.infer<S>;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export type RequestOptions<S extends z.ZodType = z.ZodType> = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Query;
  body?: unknown;
  headers?: Record<string, string>;
  schema?: S;
  signal?: AbortSignal;
  /** Public endpoints never send a token or attempt a refresh. */
  anonymous?: boolean;
};

function buildUrl(path: string, query?: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${API_ORIGIN}${path}${qs ? `?${qs}` : ''}`;
}

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!opts.anonymous && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  try {
    return await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: 'include',
      signal: opts.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ProblemError({
      type: 'network',
      title: "Can't reach Firebell",
      status: 0,
      detail: 'Check your connection and try again.',
    });
  }
}

/** A 2xx that isn't JSON means something other than the API answered, such as a misrouted proxy. */
async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    throw new ProblemError({
      type: 'unexpected-response',
      title: 'Unexpected response from the server',
      status: res.status,
      detail: 'The server did not send JSON. Check that the API is running and try again.',
    });
  }
}

const isAuthPath = (path: string) => path.startsWith('/v1/auth/');

async function sendWithRefresh(path: string, opts: RequestOptions): Promise<Response> {
  const res = await send(path, opts);
  if (res.status !== 401 || opts.anonymous || isAuthPath(path)) return res;
  try {
    await refreshAccessToken();
  } catch {
    expireSession();
    return res;
  }
  const retried = await send(path, opts);
  if (retried.status === 401) expireSession();
  return retried;
}

/** A request's parsed body plus its headers, for X-Total-Counts and friends. */
export async function requestWithHeaders<S extends z.ZodType>(
  path: string,
  opts: RequestOptions<S> & { schema: S },
): Promise<{ data: z.infer<S>; headers: Headers }> {
  const res = await sendWithRefresh(path, opts);
  if (!res.ok) throw await toProblemError(res);
  const label = `${opts.method ?? 'GET'} ${path}`;
  return { data: parseResponse(opts.schema, await readJson(res), label), headers: res.headers };
}

export async function request<S extends z.ZodType>(
  path: string,
  opts: RequestOptions<S> & { schema: S },
): Promise<z.infer<S>>;
export async function request(path: string, opts?: RequestOptions): Promise<void>;
export async function request(path: string, opts: RequestOptions = {}): Promise<unknown> {
  const res = await sendWithRefresh(path, opts);
  if (!res.ok) throw await toProblemError(res);
  if (!opts.schema || res.status === 204) return undefined;
  return parseResponse(opts.schema, await readJson(res), `${opts.method ?? 'GET'} ${path}`);
}

/** Downloads a file through the authenticated client. */
export async function requestBlob(path: string, query?: Query): Promise<Blob> {
  const res = await sendWithRefresh(path, { query, headers: { Accept: 'text/csv' } });
  if (!res.ok) throw await toProblemError(res);
  return res.blob();
}

export type UploadOptions = {
  url: string;
  method: string;
  headers: Record<string, string>;
  file: File;
  onProgress?: (fraction: number) => void;
};

/** Direct PUT to a presigned URL. Uses XHR because fetch has no upload progress. */
export function uploadToPresignedUrl({ url, method, headers, file, onProgress }: UploadOptions) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status < 300
        ? resolve()
        : reject(
            new ProblemError({
              type: 'upload-failed',
              title: 'Upload failed',
              status: xhr.status,
              detail: 'The file could not be stored. Try again.',
            }),
          );
    xhr.onerror = () =>
      reject(
        new ProblemError({
          type: 'network',
          title: 'Upload failed',
          status: 0,
          detail: 'Check your connection and try again.',
        }),
      );
    xhr.send(file);
  });
}
