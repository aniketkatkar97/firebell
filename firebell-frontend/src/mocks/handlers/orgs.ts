import { HttpResponse } from 'msw';
import { DateTime } from 'luxon';
import { roleAtLeast, type Member, type Role, type Team } from '@/api/types';
import { db, userRef, type OrgData } from '../db';
import { newId, nowIso } from '../engine';
import { audit, fail, invalid, notFound, route } from './shared';
import { meOut } from './auth';

const memberOut = (m: OrgData['members'][number]): Member => ({
  user: userRef(m.userId),
  role: m.role,
  joinedAt: m.joinedAt,
});
const teamOut = (t: OrgData['teams'][number]): Team => ({
  id: t.id,
  name: t.name,
  members: t.memberIds.map(userRef),
});
const inviteOut = ({ token: _token, ...i }: OrgData['invitations'][number]) => i;

const SLUG_RE = /^[a-z0-9-]{2,40}$/;
const slugTaken = (slug: string) => Object.values(db.orgs).some((o) => o.org.slug === slug);

const DELETION_STEPS = [
  'Stop escalations and pages',
  'Revoke integrations and webhooks',
  'Delete incidents and alerts',
  'Delete schedules and policies',
  'Remove members',
];
const STEP_MS = 1200;

function newOrgData(
  id: string,
  name: string,
  slug: string,
  timeZone: string,
  userId: string,
): OrgData {
  return {
    org: { id, name, slug, timeZone, status: 'active', settings: { weeklyReport: true } },
    members: [{ userId, role: 'owner', joinedAt: nowIso() }],
    invitations: [],
    teams: [],
    services: [],
    integrations: [],
    alerts: [],
    incidents: [],
    timelines: {},
    deliveries: {},
    policies: [],
    schedules: [],
    statusPages: [],
    uptime: {},
    postmortems: [],
    uploads: {},
    webhooks: [],
    webhookDeliveries: {},
    audit: [],
    slack: { connected: false },
    reportSettings: { weeklyEnabled: false, recipients: ['owners'] },
    deletion: null,
    nextIncidentNumber: 1,
  };
}

function assertCanChange(
  org: OrgData,
  actorRole: Role,
  target: OrgData['members'][number],
  next?: Role,
) {
  if (!roleAtLeast(actorRole, target.role) || (next && !roleAtLeast(actorRole, next))) {
    throw fail(
      403,
      'role-above-own',
      "You can't change this role",
      "You can't assign or change a role above your own.",
    );
  }
  const owners = org.members.filter((m) => m.role === 'owner');
  if (target.role === 'owner' && owners.length === 1 && next !== 'owner') {
    throw fail(409, 'last-owner', 'This is the last owner', 'Make someone else an owner first.');
  }
}

export const orgHandlers = [
  route('get', '/v1/orgs/slug-available', 'user', ({ query }) => ({
    available: !slugTaken(query.get('slug') ?? ''),
  })),
  route('get', '/v1/orgs', 'user', ({ user }) => meOut(user).memberships),
  route('post', '/v1/orgs', 'user', ({ user, body }) => {
    const name = String(body.name ?? '').trim();
    const slug = String(body.slug ?? '');
    const errors = [];
    if (!name) errors.push({ path: ['name'], message: 'Enter a name.' });
    if (!SLUG_RE.test(slug))
      errors.push({ path: ['slug'], message: 'Use 2-40 lowercase letters, numbers and dashes.' });
    if (errors.length) throw invalid(errors);
    if (slugTaken(slug))
      throw fail(409, 'slug-taken', 'That slug is taken', 'Choose a different slug.');
    const id = newId();
    db.orgs[id] = newOrgData(id, name, slug, String(body.timeZone ?? 'UTC'), user.id);
    return HttpResponse.json(db.orgs[id]!.org, { status: 201 });
  }),

  route('get', '/v1/orgs/:orgId', 'viewer', ({ org }) => org.org),
  route('patch', '/v1/orgs/:orgId', 'admin', (ctx) => {
    const { org, body } = ctx;
    if (typeof body.name === 'string' && body.name !== org.org.name) {
      if (!body.name.trim()) throw invalid([{ path: ['name'], message: 'Enter a name.' }]);
      audit(ctx, 'org.updated', { type: 'org', id: org.org.id, label: body.name }, [
        { path: ['name'], from: org.org.name, to: body.name },
      ]);
      org.org.name = body.name;
    }
    if (typeof body.timeZone === 'string' && body.timeZone !== org.org.timeZone) {
      audit(ctx, 'org.updated', { type: 'org', id: org.org.id, label: org.org.name }, [
        { path: ['timeZone'], from: org.org.timeZone, to: body.timeZone },
      ]);
      org.org.timeZone = body.timeZone;
    }
    return org.org;
  }),
  route('delete', '/v1/orgs/:orgId', 'owner', ({ org, body }) => {
    if (body.confirmSlug !== org.org.slug) {
      throw invalid([{ path: ['confirmSlug'], message: 'The slug does not match.' }]);
    }
    org.org.status = 'deleting';
    org.deletion = { startedAt: nowIso() };
    return HttpResponse.json({ deletionId: newId(), status: 'running' }, { status: 202 });
  }),
  route('get', '/v1/orgs/:orgId/deletion', 'viewer', ({ org }) => {
    if (!org.deletion) throw notFound();
    const elapsed = Date.now() - Date.parse(org.deletion.startedAt);
    const doneCount = Math.floor(elapsed / STEP_MS);
    const finished = doneCount >= DELETION_STEPS.length;
    if (finished) delete db.orgs[org.org.id];
    return {
      status: finished ? 'done' : 'running',
      steps: DELETION_STEPS.map((name, i) => ({
        name,
        status: i < doneCount ? 'done' : i === doneCount ? 'running' : 'pending',
      })),
    };
  }),

  route('get', '/v1/orgs/:orgId/members', 'viewer', ({ org }) => org.members.map(memberOut)),
  route('patch', '/v1/orgs/:orgId/members/:userId', 'admin', (ctx) => {
    const { org, role, params, body } = ctx;
    const target = org.members.find((m) => m.userId === params.userId);
    if (!target) throw notFound();
    const next = body.role as Role;
    assertCanChange(org, role, target, next);
    audit(
      ctx,
      'member.role_changed',
      { type: 'member', id: target.userId, label: userRef(target.userId).name },
      [{ path: ['role'], from: target.role, to: next }],
    );
    target.role = next;
    return memberOut(target);
  }),
  route('delete', '/v1/orgs/:orgId/members/:userId', 'admin', (ctx) => {
    const { org, role, params } = ctx;
    const target = org.members.find((m) => m.userId === params.userId);
    if (!target) throw notFound();
    assertCanChange(org, role, target);
    audit(
      ctx,
      'member.removed',
      { type: 'member', id: target.userId, label: userRef(target.userId).name },
      [],
    );
    org.members = org.members.filter((m) => m !== target);
    return undefined;
  }),

  route('get', '/v1/orgs/:orgId/invitations', 'admin', ({ org }) => org.invitations.map(inviteOut)),
  route('post', '/v1/orgs/:orgId/invitations', 'admin', (ctx) => {
    const { org, user, role, body } = ctx;
    const email = String(body.email ?? '').toLowerCase();
    const inviteRole = (body.role ?? 'responder') as Role;
    if (!/^\S+@\S+\.\S+$/.test(email))
      throw invalid([{ path: ['email'], message: 'Enter a valid email.' }]);
    if (!roleAtLeast(role, inviteRole)) {
      throw fail(403, 'role-above-own', "You can't invite someone above your own role");
    }
    const inv = {
      id: newId(),
      email,
      role: inviteRole,
      invitedBy: userRef(user.id),
      expiresAt: DateTime.utc().plus({ days: 7 }).toISO()!,
      token: newId(),
    };
    org.invitations.push(inv);
    audit(ctx, 'invitation.created', { type: 'invitation', id: inv.id, label: email }, [
      { path: ['role'], from: null, to: inviteRole },
    ]);
    return HttpResponse.json(inviteOut(inv), { status: 201 });
  }),
  route('delete', '/v1/orgs/:orgId/invitations/:id', 'admin', (ctx) => {
    const { org, params } = ctx;
    const inv = org.invitations.find((i) => i.id === params.id);
    if (!inv) throw notFound();
    audit(ctx, 'invitation.cancelled', { type: 'invitation', id: inv.id, label: inv.email });
    org.invitations = org.invitations.filter((i) => i !== inv);
    return undefined;
  }),

  // Not in the contract; see docs/contract-drift.md.
  route('get', '/v1/invitations/:token', 'public', ({ params }) => {
    for (const o of Object.values(db.orgs)) {
      const inv = o.invitations.find((i) => i.token === params.token);
      if (inv) return { orgName: o.org.name, role: inv.role, email: inv.email };
    }
    throw fail(
      404,
      'invalid-token',
      'This invitation is not valid',
      'Ask an admin to send a new one.',
    );
  }),
  route('post', '/v1/invitations/accept', 'user', ({ user, body }) => {
    for (const o of Object.values(db.orgs)) {
      const inv = o.invitations.find((i) => i.token === body.token);
      if (!inv) continue;
      if (inv.email !== user.email) {
        throw fail(
          409,
          'email-mismatch',
          'This invitation is for a different email',
          `It was sent to ${inv.email}.`,
        );
      }
      o.members.push({ userId: user.id, role: inv.role, joinedAt: nowIso() });
      o.invitations = o.invitations.filter((i) => i !== inv);
      return { orgId: o.org.id, role: inv.role };
    }
    throw fail(
      404,
      'invalid-token',
      'This invitation is not valid',
      'Ask an admin to send a new one.',
    );
  }),

  route('get', '/v1/orgs/:orgId/teams', 'viewer', ({ org }) => org.teams.map(teamOut)),
  route('post', '/v1/orgs/:orgId/teams', 'admin', (ctx) => {
    const { org, body } = ctx;
    const name = String(body.name ?? '').trim();
    if (!name) throw invalid([{ path: ['name'], message: 'Enter a team name.' }]);
    const team = { id: newId(), name, memberIds: (body.memberIds ?? []) as string[] };
    org.teams.push(team);
    audit(ctx, 'team.created', { type: 'team', id: team.id, label: name });
    return HttpResponse.json(teamOut(team), { status: 201 });
  }),
  route('patch', '/v1/orgs/:orgId/teams/:teamId', 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const team = org.teams.find((t) => t.id === params.teamId);
    if (!team) throw notFound();
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw invalid([{ path: ['name'], message: 'Enter a team name.' }]);
      team.name = body.name.trim();
    }
    if (Array.isArray(body.memberIds)) team.memberIds = body.memberIds as string[];
    audit(ctx, 'team.updated', { type: 'team', id: team.id, label: team.name });
    return teamOut(team);
  }),
  route('delete', '/v1/orgs/:orgId/teams/:teamId', 'admin', (ctx) => {
    const { org, params } = ctx;
    const inUse = org.services.some((s) => s.team?.id === params.teamId);
    if (inUse)
      throw fail(409, 'in-use', 'This team is in use', 'Move its services to another team first.');
    const team = org.teams.find((t) => t.id === params.teamId);
    if (!team) throw notFound();
    audit(ctx, 'team.deleted', { type: 'team', id: team.id, label: team.name });
    org.teams = org.teams.filter((t) => t !== team);
    return undefined;
  }),

  route('get', '/v1/orgs/:orgId/slack', 'admin', ({ org }) => org.slack),
  route('get', '/v1/orgs/:orgId/slack/install', 'public', ({ params }) => {
    const org = db.orgs[params.orgId!];
    if (org) org.slack = { connected: true, teamName: `${org.org.name} Workspace` };
    return HttpResponse.redirect(`/orgs/${params.orgId}/settings`);
  }),
  route('delete', '/v1/orgs/:orgId/slack', 'admin', (ctx) => {
    audit(ctx, 'slack.disconnected', {
      type: 'slack',
      id: ctx.org.org.id,
      label: ctx.org.slack.teamName,
    });
    ctx.org.slack = { connected: false };
    return undefined;
  }),

  route('get', '/v1/orgs/:orgId/report-settings', 'admin', ({ org }) => org.reportSettings),
  route('put', '/v1/orgs/:orgId/report-settings', 'admin', ({ org, body }) => {
    org.reportSettings = body as OrgData['reportSettings'];
    return org.reportSettings;
  }),
];
