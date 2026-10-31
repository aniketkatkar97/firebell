import { delay, http, HttpResponse } from 'msw';
import type { Problem, Role } from '@/api/types';
import { roleAtLeast } from '@/api/types';
import { db, persist, type MockUser, type OrgData } from './db';
import { flushEvents } from './realtime';

export class MockProblem extends Error {
  constructor(
    readonly problem: Omit<Problem, 'requestId'>,
    readonly headers: Record<string, string> = {},
  ) {
    super(problem.title);
  }
}

export const fail = (
  status: number,
  type: string,
  title: string,
  detail?: string,
  errors?: Problem['errors'],
) => new MockProblem({ type, title, status, detail, errors });

export const notFound = () =>
  fail(
    404,
    'not-found',
    'Not found',
    "This resource doesn't exist or you don't have access to it.",
  );

export const invalid = (
  errors: { path: string[]; message: string }[],
  detail = 'Check the highlighted fields.',
) => fail(422, 'validation', 'Validation failed', detail, errors);

export const invalidTransition = (detail: string) =>
  fail(409, 'invalid-transition', "That action isn't possible now", detail);

function requestId() {
  return `req_${Math.random().toString(36).slice(2, 12)}`;
}

export function problemResponse(p: MockProblem) {
  const id = requestId();
  return HttpResponse.json(
    { ...p.problem, requestId: id },
    {
      status: p.problem.status,
      headers: { 'Content-Type': 'application/problem+json', 'X-Request-Id': id, ...p.headers },
    },
  );
}

/** Tokens look like `mock.<userId>.<random>`. */
export function userFromToken(token: string | null | undefined): MockUser | null {
  const id = token?.split('.')[1];
  return db.users.find((u) => u.id === id) ?? null;
}

export type Ctx = {
  request: Request;
  url: URL;
  query: URLSearchParams;
  params: Record<string, string>;
  cookies: Record<string, string>;
  body: Record<string, unknown>;
  user: MockUser;
  org: OrgData;
  role: Role;
};

/** Plain value → 200 JSON, undefined → 204, or return a Response. */
type Resolver = (ctx: Ctx) => unknown;
type Auth = 'public' | 'user' | Role;
type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const pause = () => (import.meta.env.MODE === 'test' ? Promise.resolve() : delay(90));

export function route(method: Method, path: string, auth: Auth, resolver: Resolver) {
  return http[method](path, async ({ request, params, cookies }) => {
    await pause();
    try {
      // e2e hook: forces 500s on matching GET routes, to exercise error states everywhere.
      const forced = localStorage.getItem('firebell-mock-fail');
      if (forced && method === 'get' && new RegExp(forced).test(path)) {
        throw fail(500, 'internal', 'Something went wrong on our side', 'Retry in a moment.');
      }
      const url = new URL(request.url);
      let body: Record<string, unknown> = {};
      if (method !== 'get' && request.headers.get('content-type')?.includes('json')) {
        body = (await request.clone().json()) as Record<string, unknown>;
      }
      const ctx = {
        request,
        url,
        query: url.searchParams,
        params,
        cookies,
        body,
      } as unknown as Ctx;
      if (auth !== 'public') {
        const header = request.headers.get('Authorization');
        const user = userFromToken(header?.replace('Bearer ', ''));
        if (!user) throw fail(401, 'unauthorized', 'Log in to continue');
        ctx.user = user;
        const orgId = params.orgId as string | undefined;
        if (orgId) {
          const org = db.orgs[orgId];
          const member = org?.members.find((m) => m.userId === user.id);
          // Another tenant's org looks exactly like one that doesn't exist.
          if (!org || !member) throw notFound();
          ctx.org = org;
          ctx.role = member.role;
          if (auth !== 'user' && !roleAtLeast(member.role, auth)) {
            throw fail(
              403,
              'forbidden',
              "You don't have permission to do this",
              `This needs the ${auth} role or higher.`,
            );
          }
        }
      }
      const out = await resolver(ctx);
      if (method !== 'get') persist();
      flushEvents();
      if (out instanceof Response) return out as never;
      if (out === undefined) return new HttpResponse(null, { status: 204 });
      return HttpResponse.json(out as never);
    } catch (error) {
      if (error instanceof MockProblem) return problemResponse(error);
      throw error;
    }
  });
}

export function paginate<T>(items: T[], query: URLSearchParams) {
  const limit = Math.min(100, Math.max(1, Number(query.get('limit')) || 25));
  const start = Number(atob(query.get('cursor') ?? '') || 0);
  const data = items.slice(start, start + limit);
  const end = start + data.length;
  return { data, nextCursor: end < items.length ? btoa(String(end)) : null };
}
