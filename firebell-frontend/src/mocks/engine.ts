import { faker } from '@faker-js/faker';
import { DateTime } from 'luxon';
import type {
  Alert,
  Channel,
  ComponentStatus,
  Delivery,
  EscalationPolicy,
  Incident,
  IncidentSummary,
  Service,
  Severity,
  TimelineEvent,
  UserRef,
} from '@/api/types';
import { db, userRef, type OrgData, type StoredService } from './db';
import { emit } from './realtime';
import { onCallAt } from './scheduleEngine';

export const newId = () => faker.string.hexadecimal({ length: 24, prefix: '', casing: 'lower' });
export const nowIso = () => new Date().toISOString();

export type Actor = TimelineEvent['actor'];
export const systemActor: Actor = { type: 'system' };
export const userActor = (u: UserRef): Actor => ({
  type: 'user',
  id: u.id,
  name: u.name,
  via: 'web',
});

export function toSummary(i: Incident): IncidentSummary {
  return {
    id: i.id,
    number: i.number,
    title: i.title,
    status: i.status,
    severity: i.severity,
    service: i.service,
    assignee: i.assignee,
    alertCount: i.alertCount,
    createdAt: i.createdAt,
    ackedAt: i.ackedAt,
    resolvedAt: i.resolvedAt,
    escalation: {
      currentLevel: i.escalation.currentLevel,
      nextAt: i.escalation.nextAt,
      exhausted: i.escalation.exhausted,
    },
  };
}

export function serviceOut(o: OrgData, s: StoredService): Service {
  return {
    ...s,
    openIncidentCount: o.incidents.filter((i) => i.service.id === s.id && i.status !== 'resolved')
      .length,
  };
}

const SEV_TO_COMPONENT: Record<Severity, ComponentStatus> = {
  SEV1: 'major_outage',
  SEV2: 'partial_outage',
  SEV3: 'degraded',
  SEV4: 'degraded',
};
const SEVERITY_RANK: ComponentStatus[] = [
  'operational',
  'maintenance',
  'degraded',
  'partial_outage',
  'major_outage',
];

export function worstStatus(all: ComponentStatus[]): ComponentStatus {
  return all.reduce<ComponentStatus>(
    (w, s) => (SEVERITY_RANK.indexOf(s) > SEVERITY_RANK.indexOf(w) ? s : w),
    'operational',
  );
}

/** Live status from open incidents, unless a manual override is active. */
export function componentStatus(
  o: OrgData,
  c: { serviceIds: string[]; override?: { status: ComponentStatus; until: string | null } },
): ComponentStatus {
  if (c.override && (!c.override.until || c.override.until > nowIso())) return c.override.status;
  const open = o.incidents.filter(
    (i) => i.status !== 'resolved' && c.serviceIds.includes(i.service.id),
  );
  return worstStatus(open.map((i) => SEV_TO_COMPONENT[i.severity]));
}

export function incidentOut(o: OrgData, i: Incident): Incident {
  const statusPages = o.statusPages.flatMap((p) =>
    p.components
      .filter((c) => c.serviceIds.includes(i.service.id))
      .map((c) => ({
        id: p.id,
        title: p.title,
        componentName: c.name,
        componentStatus: componentStatus(o, c),
      })),
  );
  return { ...i, statusPages };
}

export function resolveTargets(o: OrgData, policy: EscalationPolicy, levelIdx: number): UserRef[] {
  const level = policy.levels[levelIdx];
  if (!level) return [];
  const users = new Map<string, UserRef>();
  for (const t of level.targets) {
    if (t.type === 'user') users.set(t.id, userRef(t.id));
    if (t.type === 'team') {
      o.teams.find((x) => x.id === t.id)?.memberIds.forEach((id) => users.set(id, userRef(id)));
    }
    if (t.type === 'schedule') {
      const s = o.schedules.find((x) => x.id === t.id);
      const u = s && onCallAt(s, DateTime.utc()).now.user;
      if (u) users.set(u.id, u);
    }
  }
  return [...users.values()];
}

export function levelLabel(policy: EscalationPolicy, levelIdx: number): string {
  return (
    policy.levels[levelIdx]?.targets
      .map((t) => (t.type === 'team' ? `Team: ${t.name}` : t.name))
      .join(', ') ?? ''
  );
}

export function addEvent(
  o: OrgData,
  incident: Incident,
  type: TimelineEvent['type'],
  actor: Actor,
  data: Record<string, unknown> = {},
  at = nowIso(),
): TimelineEvent {
  const event: TimelineEvent = { id: newId(), at, type, actor, data };
  (o.timelines[incident.id] ??= []).push(event);
  emit(o.org.id, 'incident.timeline', { incidentId: incident.id, event });
  return event;
}

const CHANNELS: Channel[] = ['push', 'slack'];

function page(o: OrgData, incident: Incident, users: UserRef[], target: string) {
  const list = (o.deliveries[incident.id] ??= []);
  for (const user of users) {
    for (const channel of CHANNELS) {
      const at = nowIso();
      const delivery: Delivery = {
        id: newId(),
        user,
        channel,
        status: 'sent',
        attempts: [{ at, ok: true }],
        createdAt: at,
      };
      list.push(delivery);
      addEvent(o, incident, 'notification.sent', systemActor, {
        userId: user.id,
        userName: user.name,
        target,
        channel,
        status: 'sent',
      });
    }
  }
}

function policyFor(o: OrgData, incident: Incident) {
  return o.policies.find((p) => p.id === incident.escalation.policyId);
}

function scheduleNext(incident: Incident, policy: EscalationPolicy | undefined) {
  const level = incident.escalation.currentLevel;
  const hasNext = !!policy && level < policy.levels.length;
  const minutes = policy?.levels[level - 1]?.delayMinutes ?? 5;
  incident.escalation.nextAt = hasNext ? DateTime.utc().plus({ minutes }).toISO() : null;
}

function publish(o: OrgData, incident: Incident) {
  incident.version += 1;
  emit(o.org.id, 'incident.updated', { ...incidentOut(o, incident), orgId: o.org.id });
}

export function createIncident(
  o: OrgData,
  input: {
    title: string;
    severity: Severity;
    service: StoredService;
    description?: string;
    actor: Actor;
    dedupKey?: string;
    source?: string;
    summary?: string;
  },
): Incident {
  const policy = o.policies.find((p) => p.id === input.service.escalationPolicy?.id);
  const now = nowIso();
  const incident: Incident = {
    id: newId(),
    number: o.nextIncidentNumber++,
    title: input.title,
    description: input.description,
    status: 'triggered',
    severity: input.severity,
    service: { id: input.service.id, name: input.service.name, teamName: input.service.team?.name },
    assignee: null,
    alertCount: input.source ? 1 : 0,
    createdAt: now,
    ackedAt: null,
    resolvedAt: null,
    responders: [],
    dedupKey: input.dedupKey ?? newId().slice(0, 12),
    escalation: {
      currentLevel: policy ? 1 : 0,
      nextAt: null,
      exhausted: false,
      policyId: policy?.id ?? '',
      policyName: policy?.name ?? 'No policy',
      levels:
        policy?.levels.map((_, idx) => ({
          level: idx + 1,
          label: levelLabel(policy, idx),
          pagedAt: idx === 0 ? now : null,
          targets: resolveTargets(o, policy, idx).map((u) => u.name),
        })) ?? [],
    },
    statusPages: [],
    postmortemId: null,
    postmortemRequired: input.severity === 'SEV1' || input.severity === 'SEV2',
    reopenCount: 0,
    version: 1,
  };
  o.incidents.unshift(incident);
  o.timelines[incident.id] = [];
  o.deliveries[incident.id] = [];
  const out = incidentOut(o, incident);
  emit(o.org.id, 'incident.created', { ...toSummary(out), orgId: o.org.id });
  addEvent(o, incident, 'incident.triggered', input.actor, {
    source: input.source,
    severity: input.severity,
    summary: input.summary,
  });
  if (policy) {
    const users = resolveTargets(o, policy, 0);
    incident.responders = users;
    page(o, incident, users, levelLabel(policy, 0));
    scheduleNext(incident, policy);
  }
  publish(o, incident);
  return incident;
}

export function acknowledge(o: OrgData, i: Incident, actor: Actor) {
  if (i.status !== 'triggered') return;
  i.status = 'acknowledged';
  i.ackedAt = nowIso();
  i.escalation.nextAt = null;
  if (actor.type === 'user' && !i.assignee) i.assignee = userRef(actor.id);
  addEvent(o, i, 'incident.acknowledged', actor);
  publish(o, i);
}

export function unacknowledge(o: OrgData, i: Incident, actor: Actor) {
  i.status = 'triggered';
  i.ackedAt = null;
  scheduleNext(i, policyFor(o, i));
  addEvent(o, i, 'incident.unacknowledged', actor);
  publish(o, i);
}

export function resolve(o: OrgData, i: Incident, actor: Actor, resolution?: string) {
  i.status = 'resolved';
  i.resolvedAt = nowIso();
  i.escalation.nextAt = null;
  addEvent(o, i, 'incident.resolved', actor, resolution ? { resolution } : {});
  for (const a of o.alerts) if (a.incidentId === i.id) a.status = 'resolved';
  publish(o, i);
}

export function reopen(o: OrgData, i: Incident, actor: Actor) {
  i.status = 'triggered';
  i.resolvedAt = null;
  i.ackedAt = null;
  i.reopenCount += 1;
  i.escalation.currentLevel = 1;
  i.escalation.exhausted = false;
  scheduleNext(i, policyFor(o, i));
  addEvent(o, i, 'incident.reopened', actor);
  publish(o, i);
}

/** Pages the next level, or marks the escalation exhausted when none is left. */
export function escalate(o: OrgData, i: Incident, actor: Actor, reason: string) {
  const policy = policyFor(o, i);
  const nextIdx = i.escalation.currentLevel;
  if (!policy || nextIdx >= policy.levels.length) {
    if (!i.escalation.exhausted) {
      i.escalation.exhausted = true;
      i.escalation.nextAt = null;
      addEvent(o, i, 'escalation.exhausted', actor, { reason });
      publish(o, i);
    }
    return;
  }
  i.escalation.currentLevel = nextIdx + 1;
  const level = i.escalation.levels[nextIdx];
  if (level) level.pagedAt = nowIso();
  const label = levelLabel(policy, nextIdx);
  addEvent(o, i, 'incident.escalated', actor, { level: nextIdx + 1, reason, target: label });
  const users = resolveTargets(o, policy, nextIdx);
  page(o, i, users, label);
  const known = new Set(i.responders.map((r) => r.id));
  i.responders = [...i.responders, ...users.filter((u) => !known.has(u.id))];
  if (nextIdx + 1 >= policy.levels.length) {
    i.escalation.nextAt = DateTime.utc()
      .plus({ minutes: policy.levels[nextIdx]?.delayMinutes ?? 5 })
      .toISO();
  } else {
    scheduleNext(i, policy);
  }
  publish(o, i);
}

export function addAlert(o: OrgData, i: Incident, alert: Omit<Alert, 'id' | 'incidentId'>): Alert {
  const full: Alert = { ...alert, id: newId(), incidentId: i.id };
  o.alerts.unshift(full);
  i.alertCount += 1;
  const service = o.services.find((s) => s.id === i.service.id);
  if (service) service.lastAlertAt = full.receivedAt;
  return full;
}

/** Dedup-matching alert: grouped into the incident, no new pages. */
export function groupAlert(o: OrgData, i: Incident, source: string, summary: string) {
  addAlert(o, i, makeAlert(i.service.id, i.severity, summary, i.dedupKey, source));
  addEvent(
    o,
    i,
    'alert.grouped',
    { type: 'source', name: source },
    { fingerprint: i.dedupKey, summary },
  );
  publish(o, i);
}

export function makeAlert(
  serviceId: string,
  severity: Severity,
  summary: string,
  fingerprint: string,
  source: string,
): Omit<Alert, 'id' | 'incidentId'> {
  const now = nowIso();
  const labels = {
    alertname: fingerprint,
    severity: severity === 'SEV1' ? 'critical' : 'warning',
    env: 'prod',
  };
  return {
    serviceId,
    status: 'firing',
    severity,
    summary,
    labels,
    fingerprint,
    source,
    occurredAt: now,
    receivedAt: now,
    raw: {
      status: 'firing',
      labels,
      annotations: { summary },
      startsAt: now,
      generatorURL: 'https://prometheus.acme.dev/graph',
    },
  };
}

/** Runs once a second in one tab: triggered incidents whose timer expired escalate. */
export function tickEscalations() {
  const now = nowIso();
  for (const o of Object.values(db.orgs)) {
    for (const i of o.incidents) {
      if (i.status === 'triggered' && i.escalation.nextAt && i.escalation.nextAt <= now) {
        const policy = policyFor(o, i);
        const minutes = policy?.levels[i.escalation.currentLevel - 1]?.delayMinutes ?? 5;
        escalate(o, i, systemActor, `no acknowledgement after ${minutes} min`);
      }
    }
  }
}
