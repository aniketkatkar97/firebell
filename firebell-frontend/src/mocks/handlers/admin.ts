import { HttpResponse } from 'msw';
import { DateTime } from 'luxon';
import type { Incident, Severity, WebhookDelivery } from '@/api/types';
import { newId, nowIso } from '../engine';
import type { Ctx } from '../http';
import { audit, invalid, notFound, paginate, route } from './shared';

const base = '/v1/orgs/:orgId';

function checkUrl(url: unknown) {
  const value = String(url ?? '');
  let parsed: URL | null = null;
  try {
    parsed = new URL(value);
  } catch {
    /* handled below */
  }
  if (!parsed || parsed.protocol !== 'https:') {
    throw invalid([{ path: ['url'], message: 'Use a full https:// URL.' }]);
  }
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(parsed.hostname)) {
    const err = invalid([
      { path: ['url'], message: 'Private and local addresses are not allowed.' },
    ]);
    err.problem.type = 'url-not-allowed';
    throw err;
  }
  return value;
}

function delivery(
  eventType: string,
  code: number,
  status: WebhookDelivery['status'],
): WebhookDelivery {
  return {
    id: newId(),
    eventType,
    status,
    attempts: [
      { at: nowIso(), responseCode: code, durationMs: Math.round(60 + Math.random() * 240) },
    ],
    nextRetryAt: null,
  };
}

function inRange({ org, query }: Ctx) {
  const from = query.get('from') ?? DateTime.utc().minus({ days: 30 }).toISO()!;
  const to = query.get('to') ?? nowIso();
  const teamId = query.get('teamId');
  const services = teamId
    ? org.services.filter((s) => s.team?.id === teamId).map((s) => s.id)
    : null;
  return org.incidents.filter(
    (i) =>
      i.createdAt >= from && i.createdAt <= to && (!services || services.includes(i.service.id)),
  );
}

const avg = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;
const secondsBetween = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 1000;
const mtta = (rows: Incident[]) =>
  avg(rows.filter((i) => i.ackedAt).map((i) => secondsBetween(i.createdAt, i.ackedAt!)));
const mttr = (rows: Incident[]) =>
  avg(rows.filter((i) => i.resolvedAt).map((i) => secondsBetween(i.createdAt, i.resolvedAt!)));

function alertCounts(rows: Incident[], serviceId: string) {
  const mine = rows.filter((i) => i.service.id === serviceId);
  return { incidentCount: mine.length, alertCount: mine.reduce((n, i) => n + i.alertCount, 0) };
}

export const adminHandlers = [
  route('get', `${base}/webhooks`, 'admin', ({ org, query }) => paginate(org.webhooks, query)),
  route('post', `${base}/webhooks`, 'admin', (ctx) => {
    const { org, body } = ctx;
    const url = checkUrl(body.url);
    const events = (body.events ?? []) as string[];
    if (!events.length)
      throw invalid([{ path: ['events'], message: 'Choose at least one event.' }]);
    const hook = {
      id: newId(),
      url,
      description: typeof body.description === 'string' ? body.description : undefined,
      events,
      status: 'active' as const,
      consecutiveFailures: 0,
      createdAt: nowIso(),
    };
    org.webhooks.push(hook);
    org.webhookDeliveries[hook.id] = [];
    audit(ctx, 'webhook.created', { type: 'webhook', id: hook.id, label: url });
    return HttpResponse.json({ ...hook, signingSecret: `whsec_${newId()}` }, { status: 201 });
  }),
  route('get', `${base}/webhooks/:id`, 'admin', ({ org, params }) => {
    const hook = org.webhooks.find((x) => x.id === params.id);
    if (!hook) throw notFound();
    return hook;
  }),
  route('patch', `${base}/webhooks/:id`, 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const hook = org.webhooks.find((x) => x.id === params.id);
    if (!hook) throw notFound();
    if (body.url !== undefined) hook.url = checkUrl(body.url);
    if (typeof body.description === 'string') hook.description = body.description;
    if (Array.isArray(body.events)) hook.events = body.events as string[];
    if (body.status === 'active' || body.status === 'disabled') {
      hook.status = body.status;
      if (body.status === 'active') hook.consecutiveFailures = 0;
    }
    audit(ctx, 'webhook.updated', { type: 'webhook', id: hook.id, label: hook.url });
    return hook;
  }),
  route('delete', `${base}/webhooks/:id`, 'admin', (ctx) => {
    ctx.org.webhooks = ctx.org.webhooks.filter((x) => x.id !== ctx.params.id);
    audit(ctx, 'webhook.deleted', { type: 'webhook', id: ctx.params.id!, label: ctx.params.id });
    return undefined;
  }),
  route('post', `${base}/webhooks/:id/rotate-secret`, 'admin', (ctx) => {
    const hook = ctx.org.webhooks.find((x) => x.id === ctx.params.id);
    if (!hook) throw notFound();
    audit(ctx, 'webhook.secret_rotated', { type: 'webhook', id: hook.id, label: hook.url });
    return { ...hook, signingSecret: `whsec_${newId()}` };
  }),
  route('post', `${base}/webhooks/:id/test`, 'admin', ({ org, params }) => {
    if (!org.webhooks.some((x) => x.id === params.id)) throw notFound();
    (org.webhookDeliveries[params.id!] ??= []).unshift(delivery('webhook.test', 200, 'succeeded'));
    return new HttpResponse(null, { status: 202 });
  }),
  route('get', `${base}/webhooks/:id/deliveries`, 'admin', ({ org, params, query }) => {
    if (!org.webhooks.some((x) => x.id === params.id)) throw notFound();
    return paginate(org.webhookDeliveries[params.id!] ?? [], query);
  }),
  route('post', `${base}/webhooks/:id/deliveries/:did/redeliver`, 'admin', ({ org, params }) => {
    const list = org.webhookDeliveries[params.id!];
    const d = list?.find((x) => x.id === params.did);
    if (!d) throw notFound();
    d.status = 'succeeded';
    d.nextRetryAt = null;
    d.attempts.push({ at: nowIso(), responseCode: 200, durationMs: 142 });
    return new HttpResponse(null, { status: 202 });
  }),

  route('get', `${base}/audit-logs`, 'admin', ({ org, query }) => {
    const actorId = query.get('actorId');
    const action = query.get('action');
    const from = query.get('from');
    const to = query.get('to');
    const rows = org.audit
      .filter((a) => !actorId || a.actor.id === actorId)
      .filter((a) => !action || a.action === action || a.action.startsWith(`${action}.`))
      .filter((a) => (!from || a.at >= from) && (!to || a.at <= to))
      .sort((a, b) => b.at.localeCompare(a.at));
    return paginate(rows, query);
  }),

  route('get', `${base}/analytics/summary`, 'viewer', (ctx) => {
    const rows = inRange(ctx);
    const count = (s: Severity) => rows.filter((i) => i.severity === s).length;
    const acked = rows.filter((i) => i.ackedAt);
    return {
      incidents: {
        total: rows.length,
        SEV1: count('SEV1'),
        SEV2: count('SEV2'),
        SEV3: count('SEV3'),
        SEV4: count('SEV4'),
      },
      mttaSeconds: mtta(rows),
      mttrSeconds: mttr(rows),
      ackedWithin5mPct: acked.length
        ? Math.round(
            (acked.filter((i) => secondsBetween(i.createdAt, i.ackedAt!) <= 300).length /
              acked.length) *
              1000,
          ) / 10
        : null,
      escalationExhausted: rows.filter((i) => i.escalation.exhausted).length,
    };
  }),
  route('get', `${base}/analytics/services`, 'viewer', (ctx) => {
    const rows = inRange(ctx);
    return ctx.org.services.map((s) => {
      const mine = rows.filter((i) => i.service.id === s.id);
      return {
        service: { id: s.id, name: s.name },
        incidents: mine.length,
        mttaSeconds: mtta(mine),
        mttrSeconds: mttr(mine),
      };
    });
  }),
  route('get', `${base}/analytics/volume`, 'viewer', (ctx) => {
    const interval = ctx.query.get('interval') === 'day' ? 'day' : 'week';
    const buckets = new Map<string, Record<Severity, number>>();
    const from = DateTime.fromISO(
      ctx.query.get('from') ?? DateTime.utc().minus({ days: 30 }).toISO()!,
      { zone: 'utc' },
    );
    const to = DateTime.fromISO(ctx.query.get('to') ?? nowIso(), { zone: 'utc' });
    for (let d = from.startOf(interval); d <= to; d = d.plus({ [`${interval}s`]: 1 })) {
      buckets.set(d.toISO()!, { SEV1: 0, SEV2: 0, SEV3: 0, SEV4: 0 });
    }
    for (const i of inRange(ctx)) {
      const key = DateTime.fromISO(i.createdAt, { zone: 'utc' }).startOf(interval).toISO()!;
      const b = buckets.get(key);
      if (b) b[i.severity] += 1;
    }
    return [...buckets].map(([bucket, counts]) => ({ bucket, ...counts }));
  }),
  route('get', `${base}/analytics/noisy-services`, 'viewer', (ctx) => {
    const rows = inRange(ctx);
    return ctx.org.services
      .map((s) => ({ service: { id: s.id, name: s.name }, ...alertCounts(rows, s.id) }))
      .filter((r) => r.incidentCount > 0)
      .sort((a, b) => b.alertCount - a.alertCount)
      .slice(0, 10);
  }),
];
