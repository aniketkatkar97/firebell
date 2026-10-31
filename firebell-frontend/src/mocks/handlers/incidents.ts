import { HttpResponse } from 'msw';
import { DateTime } from 'luxon';
import { z } from 'zod';
import { severitySchema } from '@/api/schemas';
import type { Incident, Postmortem, PublicUpdatePhase, Severity } from '@/api/types';
import { userRef, type OrgData } from '../db';
import {
  acknowledge,
  addEvent,
  createIncident,
  escalate,
  incidentOut,
  newId,
  nowIso,
  reopen,
  resolve,
  toSummary,
  unacknowledge,
  userActor,
} from '../engine';
import { emit } from '../realtime';
import type { Ctx } from '../http';
import { fail, invalid, invalidTransition, notFound, paginate, route } from './shared';

const base = '/v1/orgs/:orgId/incidents';

function find(org: OrgData, id: string | undefined): Incident {
  const incident = org.incidents.find((i) => i.id === id);
  if (!incident) throw notFound();
  return incident;
}

/** Filters per the contract. `status` is applied separately so counts can ignore it. */
function filterIncidents(ctx: Ctx, ignoreStatus: boolean): Incident[] {
  const { org, query, user } = ctx;
  const severity = query.get('severity')?.split(',');
  const status = query.get('status')?.split(',');
  const serviceId = query.get('serviceId');
  const teamId = query.get('teamId');
  const assigneeId = query.get('assigneeId');
  const q = query.get('q')?.toLowerCase();
  const from = query.get('from');
  const to = query.get('to');
  const teamServices = teamId
    ? org.services.filter((s) => s.team?.id === teamId).map((s) => s.id)
    : null;
  return org.incidents.filter((i) => {
    if (!ignoreStatus && status && !status.includes(i.status)) return false;
    if (severity && !severity.includes(i.severity)) return false;
    if (serviceId && i.service.id !== serviceId) return false;
    if (teamServices && !teamServices.includes(i.service.id)) return false;
    if (assigneeId === 'me' && i.assignee?.id !== user.id) return false;
    if (assigneeId === 'unassigned' && i.assignee) return false;
    if (
      assigneeId &&
      assigneeId !== 'me' &&
      assigneeId !== 'unassigned' &&
      i.assignee?.id !== assigneeId
    )
      return false;
    if (q && !i.title.toLowerCase().includes(q) && !String(i.number).includes(q)) return false;
    if (from && i.createdAt < from) return false;
    if (to && i.createdAt > to) return false;
    return true;
  });
}

function totalCounts(rows: Incident[]) {
  const n = (status: Incident['status']) => rows.filter((i) => i.status === status).length;
  return `triggered=${n('triggered')},acknowledged=${n('acknowledged')},resolved=${n('resolved')}`;
}

function createPostmortem(org: OrgData, i: Incident, authorId: string): Postmortem {
  const pm: Postmortem = {
    id: newId(),
    incident: toSummary(i),
    status: 'draft',
    dueAt: DateTime.utc().plus({ days: 7 }).toISO(),
    author: userRef(authorId),
    summary: '',
    impact: '',
    rootCause: '',
    timeline: [],
    wentWell: '',
    wentPoorly: '',
    actionItems: [],
    attachments: [],
    updatedAt: nowIso(),
  };
  org.postmortems.unshift(pm);
  i.postmortemId = pm.id;
  addEvent(org, i, 'postmortem.created', { type: 'system' }, { postmortemId: pm.id });
  return pm;
}

function bump(org: OrgData, i: Incident) {
  i.version += 1;
  emit(org.org.id, 'incident.updated', { ...incidentOut(org, i), orgId: org.org.id });
}

export const incidentHandlers = [
  route('get', `${base}/export.csv`, 'viewer', (ctx) => {
    const rows = filterIncidents(ctx, false);
    const csv = [
      'number,title,severity,status,service,createdAt,resolvedAt',
      ...rows.map((i) =>
        [
          `INC-${i.number}`,
          JSON.stringify(i.title),
          i.severity,
          i.status,
          JSON.stringify(i.service.name),
          i.createdAt,
          i.resolvedAt ?? '',
        ].join(','),
      ),
    ].join('\n');
    return new HttpResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': 'attachment; filename="incidents.csv"',
      },
    });
  }),

  route('post', `${base}/acknowledge`, 'responder', ({ org, user, body }) => {
    const ids = (body.ids ?? []) as string[];
    const results = ids.map((id) => {
      const i = org.incidents.find((x) => x.id === id);
      if (!i) {
        return { id, ok: false, problem: { type: 'not-found', title: 'Not found', status: 404 } };
      }
      if (i.status === 'resolved') {
        return {
          id,
          ok: false,
          problem: {
            type: 'invalid-transition',
            title: 'Already resolved',
            status: 409,
            detail: `INC-${i.number} is already resolved.`,
          },
        };
      }
      acknowledge(org, i, userActor(userRef(user.id)));
      return { id, ok: true };
    });
    return { results };
  }),

  route('get', base, 'viewer', (ctx) => {
    const page = paginate(filterIncidents(ctx, false).map(toSummary), ctx.query);
    return HttpResponse.json(page, {
      headers: { 'X-Total-Counts': totalCounts(filterIncidents(ctx, true)) },
    });
  }),
  route('post', base, 'responder', ({ org, user, body }) => {
    const title = String(body.title ?? '').trim();
    const errors: { path: string[]; message: string }[] = [];
    if (!title) errors.push({ path: ['title'], message: 'Enter a title.' });
    const service = org.services.find((s) => s.id === body.serviceId);
    if (!service) errors.push({ path: ['serviceId'], message: 'Choose a service.' });
    const severity = severitySchema.safeParse(body.severity);
    if (!severity.success) errors.push({ path: ['severity'], message: 'Choose a severity.' });
    if (errors.length || !service || !severity.success) throw invalid(errors);
    const incident = createIncident(org, {
      title,
      severity: severity.data,
      service,
      description: typeof body.description === 'string' ? body.description : undefined,
      actor: userActor(userRef(user.id)),
    });
    return HttpResponse.json(incidentOut(org, incident), { status: 201 });
  }),

  route('get', `${base}/:id`, 'viewer', ({ org, params }) =>
    incidentOut(org, find(org, params.id)),
  ),
  route('patch', `${base}/:id`, 'responder', ({ org, user, params, body, request }) => {
    const i = find(org, params.id);
    const ifMatch = request.headers.get('If-Match');
    if (ifMatch && Number(ifMatch) !== i.version) {
      throw fail(
        412,
        'version-conflict',
        'Someone else just changed this incident',
        'Review the latest version and try again.',
      );
    }
    const actor = userActor(userRef(user.id));
    if (typeof body.title === 'string') {
      if (!body.title.trim()) throw invalid([{ path: ['title'], message: 'Enter a title.' }]);
      i.title = body.title;
    }
    if (body.severity && body.severity !== i.severity) {
      const from = i.severity;
      i.severity = body.severity as Severity;
      i.postmortemRequired = i.severity === 'SEV1' || i.severity === 'SEV2';
      addEvent(org, i, 'incident.severity_changed', actor, { from, to: i.severity });
    }
    if (body.assigneeId !== undefined) {
      i.assignee = body.assigneeId ? userRef(String(body.assigneeId)) : null;
      addEvent(org, i, 'incident.assigned', actor, {
        userId: i.assignee?.id ?? null,
        userName: i.assignee?.name ?? null,
      });
    }
    bump(org, i);
    return incidentOut(org, i);
  }),

  route('post', `${base}/:id/acknowledge`, 'responder', ({ org, user, params }) => {
    const i = find(org, params.id);
    if (i.status === 'resolved') {
      throw invalidTransition(`INC-${i.number} is already resolved. Reopen it to acknowledge it.`);
    }
    acknowledge(org, i, userActor(userRef(user.id)));
    return incidentOut(org, i);
  }),
  route('post', `${base}/:id/unacknowledge`, 'responder', ({ org, user, params }) => {
    const i = find(org, params.id);
    if (i.status !== 'acknowledged') {
      throw invalidTransition(`INC-${i.number} is ${i.status}, so it can't be unacknowledged.`);
    }
    unacknowledge(org, i, userActor(userRef(user.id)));
    return incidentOut(org, i);
  }),
  route('post', `${base}/:id/resolve`, 'responder', ({ org, user, params, body }) => {
    const i = find(org, params.id);
    if (i.status === 'resolved') throw invalidTransition(`INC-${i.number} is already resolved.`);
    resolve(
      org,
      i,
      userActor(userRef(user.id)),
      typeof body.resolution === 'string' ? body.resolution : undefined,
    );
    if (i.postmortemRequired && !i.postmortemId) createPostmortem(org, i, user.id);
    return incidentOut(org, i);
  }),
  route('post', `${base}/:id/reopen`, 'responder', ({ org, user, params }) => {
    const i = find(org, params.id);
    if (i.status !== 'resolved') throw invalidTransition(`INC-${i.number} is not resolved.`);
    if (i.resolvedAt && DateTime.fromISO(i.resolvedAt) < DateTime.utc().minus({ days: 7 })) {
      throw fail(
        409,
        'reopen-window-expired',
        "This incident can't be reopened",
        'Incidents can only be reopened within 7 days of resolving. Open a new incident instead.',
      );
    }
    reopen(org, i, userActor(userRef(user.id)));
    return incidentOut(org, i);
  }),
  route('post', `${base}/:id/escalate`, 'responder', ({ org, user, params }) => {
    const i = find(org, params.id);
    if (i.status === 'resolved') throw invalidTransition(`INC-${i.number} is already resolved.`);
    escalate(org, i, userActor(userRef(user.id)), `escalated by ${userRef(user.id).name}`);
    return incidentOut(org, i);
  }),
  route('post', `${base}/:id/responders`, 'responder', ({ org, user, params, body }) => {
    const i = find(org, params.id);
    const added = userRef(String(body.userId));
    if (!org.members.some((m) => m.userId === added.id)) {
      throw invalid([{ path: ['userId'], message: 'Choose a member of this organization.' }]);
    }
    if (!i.responders.some((r) => r.id === added.id)) i.responders.push(added);
    addEvent(org, i, 'responder.added', userActor(userRef(user.id)), {
      userId: added.id,
      userName: added.name,
      message: body.message,
    });
    bump(org, i);
    return incidentOut(org, i);
  }),

  route('get', `${base}/:id/timeline`, 'viewer', ({ org, params, query }) => {
    find(org, params.id);
    const events = org.timelines[params.id!] ?? [];
    const ordered = query.get('order') === 'desc' ? [...events].reverse() : events;
    return paginate(ordered, query);
  }),
  route('post', `${base}/:id/notes`, 'responder', ({ org, user, params, body }) => {
    const i = find(org, params.id);
    const text = String(body.body ?? '').trim();
    if (!text) throw invalid([{ path: ['body'], message: 'Write a note first.' }]);
    return HttpResponse.json(
      addEvent(org, i, 'note.added', userActor(userRef(user.id)), { body: text }),
      { status: 201 },
    );
  }),
  route('post', `${base}/:id/status-updates`, 'responder', ({ org, user, params, body }) => {
    const i = find(org, params.id);
    const message = String(body.message ?? '').trim();
    const phase = z
      .enum(['investigating', 'identified', 'monitoring', 'resolved'])
      .safeParse(body.phase);
    const errors: { path: string[]; message: string }[] = [];
    if (!message) errors.push({ path: ['message'], message: 'Write an update first.' });
    if (!phase.success) errors.push({ path: ['phase'], message: 'Choose a phase.' });
    if (errors.length || !phase.success) throw invalid(errors);
    return HttpResponse.json(
      addEvent(org, i, 'status_update.posted', userActor(userRef(user.id)), {
        phase: phase.data as PublicUpdatePhase,
        message,
      }),
      { status: 201 },
    );
  }),
  route('get', `${base}/:id/alerts`, 'viewer', ({ org, params, query }) => {
    find(org, params.id);
    return paginate(
      org.alerts
        .filter((a) => a.incidentId === params.id)
        .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
      query,
    );
  }),
  route('get', `${base}/:id/deliveries`, 'viewer', ({ org, params }) => {
    find(org, params.id);
    return [...(org.deliveries[params.id!] ?? [])].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }),
  route('post', `${base}/:id/postmortem`, 'responder', ({ org, user, params }) => {
    const i = find(org, params.id);
    const existing = org.postmortems.find((p) => p.id === i.postmortemId);
    return HttpResponse.json(existing ?? createPostmortem(org, i, user.id), {
      status: existing ? 200 : 201,
    });
  }),
];
