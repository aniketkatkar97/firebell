import { HttpResponse } from 'msw';
import type { Me } from '@/api/types';
import { db, type MockUser } from '../db';
import { newId } from '../engine';
import { fail, invalid, MockProblem, notFound, paginate, route } from '../http';

const EXPIRES_IN = 900;
const COOKIE = 'firebell_mock_refresh';
const MAX_ATTEMPTS = 5;
const failures = new Map<string, number>();

const token = (u: MockUser) => `mock.${u.id}.${Math.random().toString(36).slice(2)}`;

export function meOut(u: MockUser): Me {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    timeZone: u.timeZone,
    emailVerified: u.emailVerified,
    twoFactor: !!u.totp,
    avatarColor: u.avatarColor,
    memberships: Object.values(db.orgs).flatMap((o) => {
      const m = o.members.find((x) => x.userId === u.id);
      return m ? [{ orgId: o.org.id, orgName: o.org.name, orgSlug: o.org.slug, role: m.role }] : [];
    }),
  };
}

function withCookie(body: unknown, userId: string) {
  return HttpResponse.json(body as never, {
    headers: { 'Set-Cookie': `${COOKIE}=${userId}; Path=/; SameSite=Lax` },
  });
}

export const authHandlers = [
  route('post', '/v1/auth/signup', 'public', ({ body }) => {
    const email = String(body.email ?? '').toLowerCase();
    const password = String(body.password ?? '');
    const errors = [];
    if (!/^\S+@\S+\.\S+$/.test(email))
      errors.push({ path: ['email'], message: 'Enter a valid email.' });
    if (password.length < 12)
      errors.push({ path: ['password'], message: 'Use at least 12 characters.' });
    if (errors.length) throw invalid(errors);
    let user = db.users.find((u) => u.email === email);
    if (!user) {
      user = {
        id: newId(),
        name: String(body.name ?? email),
        email,
        password,
        timeZone: 'UTC',
        emailVerified: false,
        contactMethods: [
          { id: newId(), type: 'email', label: 'Email', address: email, verified: false },
        ],
        rules: [],
        sessions: [],
      };
      db.users.push(user);
    }
    // Always 201, so signup can't reveal which emails exist.
    return HttpResponse.json({ user: { id: user.id, email } }, { status: 201 });
  }),

  route('post', '/v1/auth/verify-email', 'public', ({ body }) => {
    if (body.token === 'expired')
      throw fail(400, 'invalid-token', 'This link has expired', 'Sign up again to get a new link.');
    db.users.filter((u) => !u.emailVerified).forEach((u) => (u.emailVerified = true));
    return undefined;
  }),

  route('post', '/v1/auth/login', 'public', ({ body }) => {
    const email = String(body.email ?? '').toLowerCase();
    const attempts = failures.get(email) ?? 0;
    if (attempts >= MAX_ATTEMPTS) {
      throw new MockProblem(
        {
          type: 'rate-limited',
          title: 'Too many attempts',
          status: 429,
          detail: 'Wait before trying again.',
        },
        { 'Retry-After': '300' },
      );
    }
    const user = db.users.find((u) => u.email === email);
    if (!user || user.password !== body.password) {
      failures.set(email, attempts + 1);
      throw fail(401, 'invalid-credentials', 'Email or password is incorrect');
    }
    if (user.totp) {
      const recovery = body.recoveryCode
        ? user.recoveryCodes?.includes(String(body.recoveryCode))
        : false;
      if (!body.totp && !body.recoveryCode) {
        throw fail(401, 'totp-required', 'Enter your authentication code');
      }
      if (body.totp !== user.totp && !recovery) {
        failures.set(email, attempts + 1);
        throw fail(
          401,
          'invalid-totp',
          'That code is not correct',
          'Check your authenticator app and try again.',
        );
      }
    }
    failures.delete(email);
    return withCookie(
      { accessToken: token(user), expiresIn: EXPIRES_IN, user: meOut(user) },
      user.id,
    );
  }),

  route('post', '/v1/auth/refresh', 'public', ({ cookies }) => {
    const user = db.users.find((u) => u.id === cookies[COOKIE]);
    if (!user) throw fail(401, 'unauthorized', 'Log in to continue');
    return withCookie({ accessToken: token(user), expiresIn: EXPIRES_IN }, user.id);
  }),

  route(
    'post',
    '/v1/auth/logout',
    'public',
    () =>
      new HttpResponse(null, {
        status: 204,
        headers: { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0` },
      }),
  ),

  route(
    'post',
    '/v1/auth/forgot-password',
    'public',
    () => new HttpResponse(null, { status: 202 }),
  ),

  route('post', '/v1/auth/reset-password', 'public', ({ body }) => {
    if (body.token === 'expired')
      throw fail(400, 'invalid-token', 'This link has expired', 'Request a new reset link.');
    if (String(body.password ?? '').length < 12) {
      throw invalid([{ path: ['password'], message: 'Use at least 12 characters.' }]);
    }
    return undefined;
  }),

  route('get', '/v1/me', 'user', ({ user }) => meOut(user)),
  route('patch', '/v1/me', 'user', ({ user, body }) => {
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw invalid([{ path: ['name'], message: 'Enter your name.' }]);
      user.name = body.name;
    }
    if (typeof body.timeZone === 'string') user.timeZone = body.timeZone;
    return meOut(user);
  }),

  route('get', '/v1/me/sessions', 'user', ({ user, query }) => paginate(user.sessions, query)),
  route('delete', '/v1/me/sessions/:id', 'user', ({ user, params }) => {
    const before = user.sessions.length;
    user.sessions = user.sessions.filter((s) => s.id !== params.id);
    if (user.sessions.length === before) throw notFound();
  }),

  route('post', '/v1/me/2fa/setup', 'user', ({ user }) => ({
    otpauthUrl: `otpauth://totp/Firebell:${user.email}?secret=DEMOSECRET&issuer=Firebell`,
    qrSvg: DEMO_QR,
  })),
  route('post', '/v1/me/2fa/enable', 'user', ({ user, body }) => {
    if (body.code !== '123456')
      throw invalid([
        { path: ['code'], message: 'That code is not correct. In mock mode it is 123456.' },
      ]);
    user.totp = '123456';
    user.recoveryCodes = Array.from({ length: 10 }, () => newId().slice(0, 10));
    return { recoveryCodes: user.recoveryCodes };
  }),
  route('post', '/v1/me/2fa/disable', 'user', ({ user, body }) => {
    if (body.code !== user.totp)
      throw invalid([{ path: ['code'], message: 'That code is not correct.' }]);
    delete user.totp;
    delete user.recoveryCodes;
    return undefined;
  }),

  route('get', '/v1/me/contact-methods', 'user', ({ user }) => user.contactMethods),
  route('post', '/v1/me/contact-methods', 'user', ({ user, body }) => {
    const address = String(body.address ?? '');
    if (!/^\S+@\S+\.\S+$/.test(address))
      throw invalid([{ path: ['address'], message: 'Enter a valid email.' }]);
    const method = {
      id: newId(),
      type: 'email' as const,
      label: 'Email',
      address,
      verified: false,
    };
    user.contactMethods.push(method);
    return HttpResponse.json(method, { status: 201 });
  }),
  route('post', '/v1/me/push-subscriptions', 'user', ({ user, body }) => {
    const method = {
      id: newId(),
      type: 'push' as const,
      label: String(body.label ?? 'This device'),
      verified: true,
    };
    user.contactMethods.push(method);
    return HttpResponse.json(method, { status: 201 });
  }),
  route('delete', '/v1/me/contact-methods/:id', 'user', ({ user, params }) => {
    user.contactMethods = user.contactMethods.filter((m) => m.id !== params.id);
  }),
  route('post', '/v1/me/contact-methods/:id/test', 'user', ({ user, params }) => {
    if (!user.contactMethods.some((m) => m.id === params.id)) throw notFound();
    return new HttpResponse(null, { status: 202 });
  }),

  route('get', '/v1/me/notification-rules', 'user', ({ user }) => ({ rules: user.rules })),
  route('put', '/v1/me/notification-rules', 'user', ({ user, body }) => {
    user.rules = body.rules as MockUser['rules'];
    return { rules: user.rules };
  }),
];

// A decorative stand-in QR: the mock has no real TOTP secret to encode.
const DEMO_QR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29" shape-rendering="crispEdges"><rect width="29" height="29" fill="#fff"/><path fill="#14171c" d="M1 1h7v7H1zM2 2v5h5V2zM3 3h3v3H3zM21 1h7v7h-7zM22 2v5h5V2zM23 3h3v3h-3zM1 21h7v7H1zM2 22v5h5v-5zM3 23h3v3H3zM10 1h2v2h-2zM13 2h3v1h-3zM17 1h2v3h-2zM10 4h1v3h-1zM12 5h4v1h-4zM17 6h2v2h-2zM1 10h3v1H1zM6 10h4v2H6zM12 9h2v3h-2zM16 10h3v1h-3zM21 10h2v2h-2zM25 10h3v1h-3zM2 13h2v3H2zM6 14h3v1H6zM11 14h5v2h-5zM18 13h2v3h-2zM22 14h4v1h-4zM27 13h1v4h-1zM1 18h4v1H1zM7 17h3v2H7zM12 18h2v3h-2zM16 18h3v1h-3zM21 17h2v2h-2zM25 18h2v2h-2zM10 22h3v1h-3zM15 21h2v3h-2zM19 22h4v2h-4zM25 22h3v1h-3zM10 25h2v3h-2zM14 26h4v1h-4zM20 26h3v2h-3zM25 25h3v3h-3z"/></svg>`;
