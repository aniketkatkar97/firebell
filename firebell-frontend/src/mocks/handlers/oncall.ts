import { HttpResponse } from 'msw';
import { DateTime } from 'luxon';
import type { EscalationPolicy, Schedule, UserRef } from '@/api/types';
import { userRef, type OrgData } from '../db';
import { newId } from '../engine';
import { emit } from '../realtime';
import { onCallAt, scheduleShifts } from '../scheduleEngine';
import { audit, fail, invalid, notFound, paginate, route } from './shared';
import { roleAtLeast } from '@/api/types';

const base = '/v1/orgs/:orgId';

type LevelInput = {
  delayMinutes: number;
  targets: { type: 'user' | 'schedule' | 'team'; id: string }[];
};

function targetName(org: OrgData, t: { type: string; id: string }) {
  if (t.type === 'user') return userRef(t.id).name;
  if (t.type === 'team') return org.teams.find((x) => x.id === t.id)?.name ?? 'Unknown team';
  return org.schedules.find((x) => x.id === t.id)?.name ?? 'Unknown schedule';
}

function parsePolicy(org: OrgData, body: Record<string, unknown>) {
  const errors: { path: string[]; message: string }[] = [];
  const name = String(body.name ?? '').trim();
  if (!name) errors.push({ path: ['name'], message: 'Enter a name.' });
  const levels = (body.levels ?? []) as LevelInput[];
  if (levels.length < 1 || levels.length > 10) {
    errors.push({ path: ['levels'], message: 'Use between 1 and 10 levels.' });
  }
  levels.forEach((l, i) => {
    if (!(l.delayMinutes >= 1 && l.delayMinutes <= 1440)) {
      errors.push({
        path: ['levels', String(i), 'delayMinutes'],
        message: 'Use 1 to 1440 minutes.',
      });
    }
    if (l.targets.length === 0) {
      errors.push({ path: ['levels', String(i), 'targets'], message: 'Add at least one target.' });
    }
  });
  if (errors.length) throw invalid(errors);
  return {
    name,
    repeat: (body.repeat ?? 0) as EscalationPolicy['repeat'],
    levels: levels.map((l) => ({
      delayMinutes: l.delayMinutes,
      targets: l.targets.map((t) => ({ type: t.type, id: t.id, name: targetName(org, t) })),
    })),
  };
}

function parseSchedule(body: Record<string, unknown>) {
  const name = String(body.name ?? '').trim();
  if (!name) throw invalid([{ path: ['name'], message: 'Enter a name.' }]);
  const layers = (body.layers ?? []) as (Omit<Schedule['layers'][number], 'participants'> & {
    participants: { id: string }[];
  })[];
  layers.forEach((l, i) => {
    if (!l.participants.length) {
      throw invalid([
        { path: ['layers', String(i), 'participants'], message: 'Add at least one person.' },
      ]);
    }
  });
  return {
    name,
    timeZone: String(body.timeZone ?? 'UTC'),
    layers: layers.map((l) => ({
      ...l,
      participants: l.participants.map((p): UserRef => userRef(p.id)),
    })),
  };
}

export const onCallHandlers = [
  route('get', `${base}/escalation-policies`, 'viewer', ({ org, query }) =>
    paginate(org.policies, query),
  ),
  route('post', `${base}/escalation-policies`, 'admin', (ctx) => {
    const { org, body } = ctx;
    const policy: EscalationPolicy = {
      id: newId(),
      version: 1,
      services: [],
      ...parsePolicy(org, body),
    };
    org.policies.push(policy);
    audit(ctx, 'escalation_policy.created', {
      type: 'escalation_policy',
      id: policy.id,
      label: policy.name,
    });
    return HttpResponse.json(policy, { status: 201 });
  }),
  route('get', `${base}/escalation-policies/:id`, 'viewer', ({ org, params }) => {
    const p = org.policies.find((x) => x.id === params.id);
    if (!p) throw notFound();
    return p;
  }),
  route('put', `${base}/escalation-policies/:id`, 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const p = org.policies.find((x) => x.id === params.id);
    if (!p) throw notFound();
    Object.assign(p, parsePolicy(org, body));
    p.version += 1;
    org.services
      .filter((s) => s.escalationPolicy?.id === p.id)
      .forEach((s) => (s.escalationPolicy = { id: p.id, name: p.name }));
    audit(ctx, 'escalation_policy.updated', { type: 'escalation_policy', id: p.id, label: p.name });
    return p;
  }),
  route('delete', `${base}/escalation-policies/:id`, 'admin', (ctx) => {
    const { org, params } = ctx;
    const p = org.policies.find((x) => x.id === params.id);
    if (!p) throw notFound();
    if (p.services.length) {
      throw fail(
        409,
        'in-use',
        'This policy is in use',
        `Used by ${p.services.map((s) => s.name).join(', ')}. Move them to another policy first.`,
      );
    }
    org.policies = org.policies.filter((x) => x !== p);
    audit(ctx, 'escalation_policy.deleted', { type: 'escalation_policy', id: p.id, label: p.name });
    return undefined;
  }),

  route('get', `${base}/oncall`, 'viewer', ({ org }) =>
    org.schedules.map((s) => {
      const { now, next } = onCallAt(s, DateTime.utc());
      return { schedule: { id: s.id, name: s.name, timeZone: s.timeZone }, now, next };
    }),
  ),
  route('get', `${base}/schedules`, 'viewer', ({ org, query }) => paginate(org.schedules, query)),
  route('post', `${base}/schedules`, 'admin', (ctx) => {
    const schedule: Schedule = { id: newId(), overrides: [], ...parseSchedule(ctx.body) };
    ctx.org.schedules.push(schedule);
    audit(ctx, 'schedule.created', { type: 'schedule', id: schedule.id, label: schedule.name });
    return HttpResponse.json(schedule, { status: 201 });
  }),
  route('get', `${base}/schedules/:id`, 'viewer', ({ org, params }) => {
    const s = org.schedules.find((x) => x.id === params.id);
    if (!s) throw notFound();
    return s;
  }),
  route('put', `${base}/schedules/:id`, 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const s = org.schedules.find((x) => x.id === params.id);
    if (!s) throw notFound();
    Object.assign(s, parseSchedule(body));
    audit(ctx, 'schedule.updated', { type: 'schedule', id: s.id, label: s.name });
    emit(org.org.id, 'oncall.changed', { scheduleId: s.id });
    return s;
  }),
  route('delete', `${base}/schedules/:id`, 'admin', (ctx) => {
    const { org, params } = ctx;
    const inUse = org.policies.filter((p) =>
      p.levels.some((l) => l.targets.some((t) => t.id === params.id)),
    );
    if (inUse.length) {
      throw fail(
        409,
        'in-use',
        'This schedule is in use',
        `Used by ${inUse.map((p) => p.name).join(', ')}.`,
      );
    }
    org.schedules = org.schedules.filter((x) => x.id !== params.id);
    return undefined;
  }),
  route('get', `${base}/schedules/:id/oncall`, 'viewer', ({ org, params, query }) => {
    const s = org.schedules.find((x) => x.id === params.id);
    if (!s) throw notFound();
    const at = query.get('at');
    return onCallAt(s, at ? DateTime.fromISO(at, { zone: 'utc' }) : DateTime.utc()).now;
  }),
  route('get', `${base}/schedules/:id/shifts`, 'viewer', ({ org, params, query }) => {
    const s = org.schedules.find((x) => x.id === params.id);
    if (!s) throw notFound();
    const from = query.get('from');
    const to = query.get('to');
    if (!from || !to) throw invalid([{ path: ['from'], message: 'from and to are required.' }]);
    const days = DateTime.fromISO(to).diff(DateTime.fromISO(from), 'days').days;
    if (days > 35) throw invalid([{ path: ['to'], message: 'The maximum range is 35 days.' }]);
    return scheduleShifts(s, from, to);
  }),
  route('post', `${base}/schedules/:id/overrides`, 'responder', (ctx) => {
    const { org, user, role, params, body } = ctx;
    const s = org.schedules.find((x) => x.id === params.id);
    if (!s) throw notFound();
    const userId = String(body.userId ?? '');
    if (userId !== user.id && !roleAtLeast(role, 'admin')) {
      throw fail(
        403,
        'forbidden',
        'You can only create overrides for yourself',
        'Ask an admin to cover someone else.',
      );
    }
    const start = String(body.start ?? '');
    const end = String(body.end ?? '');
    if (!start || !end || end <= start) {
      throw invalid([{ path: ['end'], message: 'End must be after start.' }]);
    }
    const override = {
      id: newId(),
      user: userRef(userId),
      start,
      end,
      createdBy: userRef(user.id),
    };
    s.overrides.push(override);
    audit(ctx, 'schedule.override_created', { type: 'schedule', id: s.id, label: s.name }, [
      { path: ['override', 'user'], from: null, to: override.user.name },
    ]);
    emit(org.org.id, 'oncall.changed', { scheduleId: s.id });
    return HttpResponse.json(override, { status: 201 });
  }),
  route(
    'delete',
    `${base}/schedules/:id/overrides/:oid`,
    'responder',
    ({ org, user, role, params }) => {
      const s = org.schedules.find((x) => x.id === params.id);
      const o = s?.overrides.find((x) => x.id === params.oid);
      if (!s || !o) throw notFound();
      if (o.createdBy.id !== user.id && !roleAtLeast(role, 'admin')) {
        throw fail(403, 'forbidden', 'Only its creator or an admin can delete this override');
      }
      s.overrides = s.overrides.filter((x) => x !== o);
      emit(org.org.id, 'oncall.changed', { scheduleId: s.id });
      return undefined;
    },
  ),
];
