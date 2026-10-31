import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { authStore, clearSession, parseResponse, request, setSession } from './client';
import { parseTotalCounts } from './hooks/incidents';
import { isProblem, ProblemError } from './problem';

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const problem = (status: number, type: string, headers?: Record<string, string>) =>
  json({ type, title: type, status }, status, headers);

describe('request', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    setSession('old-token', 900);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    clearSession();
  });

  it('sends the bearer token', async () => {
    fetchMock.mockResolvedValue(json({ ok: true }));
    await request('/v1/thing', { schema: z.object({ ok: z.boolean() }) });
    const headers = fetchMock.mock.calls[0]![1]!.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer old-token');
  });

  it('runs one shared refresh for concurrent 401s, then retries each request once', async () => {
    let refreshes = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.endsWith('/v1/auth/refresh')) {
        refreshes += 1;
        return json({ accessToken: 'new-token', expiresIn: 900 });
      }
      const auth = (init!.headers as Record<string, string>).Authorization;
      return auth === 'Bearer new-token' ? json({ ok: true }) : problem(401, 'unauthorized');
    });
    const schema = z.object({ ok: z.boolean() });
    const results = await Promise.all([
      request('/v1/a', { schema }),
      request('/v1/b', { schema }),
      request('/v1/c', { schema }),
    ]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshes).toBe(1);
    expect(authStore.getToken()).toBe('new-token');
  });

  it('expires the session when the refresh fails', async () => {
    const expired = vi.fn();
    authStore.onSessionExpired(expired);
    fetchMock.mockImplementation(async () => problem(401, 'unauthorized'));
    await expect(request('/v1/a')).rejects.toBeInstanceOf(ProblemError);
    expect(expired).toHaveBeenCalledOnce();
    expect(authStore.getStatus()).toBe('signedOut');
  });

  it('does not refresh for auth endpoints', async () => {
    fetchMock.mockResolvedValue(problem(401, 'invalid-credentials'));
    await expect(request('/v1/auth/login', { method: 'POST', body: {} })).rejects.toSatisfy((e) =>
      isProblem(e, 'invalid-credentials'),
    );
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('parses problem+json and Retry-After', async () => {
    fetchMock.mockResolvedValue(problem(429, 'rate-limited', { 'Retry-After': '120' }));
    const error = await request('/v1/a').catch((e: unknown) => e);
    expect(isProblem(error, 'rate-limited')).toBe(true);
    expect((error as ProblemError).retryAfter).toBe(120);
  });

  it('turns network failures into a problem', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    await expect(request('/v1/a')).rejects.toSatisfy((e) => isProblem(e, 'network'));
  });
});

describe('parseResponse', () => {
  it('throws in tests so drift fails loudly', () => {
    expect(() => parseResponse(z.object({ a: z.number() }), { a: 'x' }, 'GET /a')).toThrow(
      /contract drift.*GET \/a.*a:/,
    );
  });
  it('strips unknown fields', () => {
    expect(parseResponse(z.object({ a: z.number() }), { a: 1, b: 2 }, 'x')).toEqual({ a: 1 });
  });
});

it('parses X-Total-Counts', () => {
  expect(parseTotalCounts('triggered=1,acknowledged=2')).toEqual({
    triggered: 1,
    acknowledged: 2,
    resolved: 0,
  });
  expect(parseTotalCounts(null)).toEqual({ triggered: 0, acknowledged: 0, resolved: 0 });
});
