import { faker } from '@faker-js/faker';
import { DateTime } from 'luxon';
import type {
  Alert,
  AuditEntry,
  Delivery,
  EscalationPolicy,
  Incident,
  NotificationRule,
  Postmortem,
  Schedule,
  Severity,
  TimelineEvent,
  UserRef,
  WebhookDelivery,
} from '@/api/types';
import type { Db, MockTeam, MockUser, OrgData, StoredService } from './db';

const hex = () => faker.string.hexadecimal({ length: 24, prefix: '', casing: 'lower' });
const ACME = '65a000000000000000000001';
const GLOBEX = '65a000000000000000000002';

const DEFAULT_RULES: NotificationRule[] = [
  {
    severity: 'SEV1',
    steps: [
      { channel: 'push', delayMinutes: 0 },
      { channel: 'slack', delayMinutes: 0 },
      { channel: 'email', delayMinutes: 2 },
    ],
  },
  {
    severity: 'SEV2',
    steps: [
      { channel: 'push', delayMinutes: 0 },
      { channel: 'email', delayMinutes: 5 },
    ],
  },
  { severity: 'SEV3', steps: [{ channel: 'slack', delayMinutes: 0 }] },
  { severity: 'SEV4', steps: [{ channel: 'email', delayMinutes: 0 }] },
];

function makeUser(
  name: string,
  email: string,
  color: string,
  zone = 'Asia/Kolkata',
  totp?: string,
): MockUser {
  const first = name.split(' ')[0]!;
  return {
    id: hex(),
    name,
    email,
    password: 'firebell-demo',
    totp,
    timeZone: zone,
    emailVerified: true,
    avatarColor: color,
    contactMethods: [
      { id: hex(), type: 'email', label: 'Work email', address: email, verified: true },
      { id: hex(), type: 'slack', label: `Slack: @${first.toLowerCase()}`, verified: true },
    ],
    rules: structuredClone(DEFAULT_RULES),
    sessions: [
      {
        id: hex(),
        device: 'Chrome on Windows',
        ip: '203.0.113.24',
        lastUsedAt: new Date().toISOString(),
        current: true,
      },
      {
        id: hex(),
        device: 'Firebell on iPhone',
        ip: '198.51.100.7',
        lastUsedAt: DateTime.utc().minus({ days: 2 }).toISO()!,
        current: false,
      },
    ],
  };
}

const ref = (u: MockUser): UserRef => ({
  id: u.id,
  name: u.name,
  email: u.email,
  avatarColor: u.avatarColor,
});

const TITLES: Record<string, { title: string; source: string; fp: string }[]> = {
  'Checkout API': [
    { title: 'Checkout 5xx above threshold', source: 'Prod Alertmanager', fp: 'checkout-5xx' },
    { title: 'Payment provider timeouts', source: 'Prod Alertmanager', fp: 'psp-timeouts' },
    {
      title: 'Checkout latency p95 above 1.5s',
      source: 'Prod Alertmanager',
      fp: 'checkout-latency',
    },
    { title: 'Deploy failed on checkout-web', source: 'GitHub Actions', fp: 'deploy-failed' },
  ],
  'Search API': [
    { title: 'Search index lag above 10 min', source: 'Prod Alertmanager', fp: 'search-lag' },
    { title: 'Search 5xx spike', source: 'Prod Alertmanager', fp: 'search-5xx' },
    { title: 'Elasticsearch heap above 90%', source: 'Prod Alertmanager', fp: 'es-heap' },
  ],
  'Orders DB': [
    { title: 'Replication lag on orders-db', source: 'Prod Alertmanager', fp: 'orders-lag' },
    { title: 'Connection pool exhausted', source: 'Prod Alertmanager', fp: 'orders-pool' },
    { title: 'Slow query rate elevated', source: 'Prod Alertmanager', fp: 'orders-slow' },
  ],
  'Reporting worker': [
    { title: 'Weekly report job failed', source: 'Generic webhook', fp: 'report-failed' },
    { title: 'Reporting queue backlog', source: 'Generic webhook', fp: 'report-backlog' },
  ],
};

function makeAlert(
  serviceId: string,
  incidentId: string,
  severity: Severity,
  summary: string,
  fp: string,
  source: string,
  at: string,
  status: Alert['status'],
): Alert {
  const labels = {
    alertname: fp,
    severity: severity === 'SEV1' ? 'critical' : severity === 'SEV2' ? 'error' : 'warning',
    env: 'prod',
    pod: `${fp.split('-')[0]}-7d9f${faker.string.alphanumeric(3).toLowerCase()}`,
  };
  return {
    id: hex(),
    serviceId,
    incidentId,
    status,
    severity,
    summary,
    details: `Alert ${fp} fired from ${source}.`,
    labels,
    fingerprint: fp,
    source,
    occurredAt: at,
    receivedAt: at,
    raw: {
      status,
      labels,
      annotations: { summary },
      startsAt: at,
      generatorURL: 'https://prometheus.acme.dev/graph?g0.expr=up',
    },
  };
}

type Built = { o: OrgData; users: Record<string, MockUser> };

function newOrgData(
  id: string,
  name: string,
  slug: string,
  zone: string,
  members: OrgData['members'],
): OrgData {
  return {
    org: { id, name, slug, timeZone: zone, status: 'active', settings: { weeklyReport: true } },
    members,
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
    reportSettings: { weeklyEnabled: true, recipients: ['owners', 'admins'] },
    deletion: null,
    nextIncidentNumber: 483,
  };
}

function addService(
  o: OrgData,
  name: string,
  description: string,
  team: MockTeam,
  policy: EscalationPolicy,
  severity: Severity,
  labels: string[],
): StoredService {
  const service: StoredService = {
    id: hex(),
    name,
    description,
    team: { id: team.id, name: team.name },
    escalationPolicy: { id: policy.id, name: policy.name },
    defaultSeverity: severity,
    autoResolve: true,
    ackTimeoutMinutes: severity === 'SEV1' ? 30 : null,
    groupingLabels: labels,
    slackChannelId: name === 'Checkout API' ? 'C04PAYMENTS' : null,
    createdAt: DateTime.utc().minus({ days: 200 }).toISO()!,
    lastAlertAt: null,
  };
  o.services.push(service);
  policy.services.push({ id: service.id, name: service.name });
  return service;
}

function addIntegration(
  o: OrgData,
  service: StoredService,
  name: string,
  type: 'generic' | 'alertmanager' | 'github',
  lastUsed: string | null,
) {
  o.integrations.push({
    id: hex(),
    serviceId: service.id,
    name,
    type,
    keyPrefix: `fb_${faker.string.alphanumeric(6).toLowerCase()}`,
    lastUsedAt: lastUsed,
    createdAt: DateTime.utc().minus({ days: 180 }).toISO()!,
  });
}

function policyLevels(policy: EscalationPolicy, names: Record<string, string[]>) {
  return policy.levels.map((level, idx) => {
    const label = level.targets
      .map((t) => (t.type === 'team' ? `Team: ${t.name}` : t.name))
      .join(', ');
    return {
      level: idx + 1,
      label,
      pagedAt: null as string | null,
      targets: names[label] ?? [label],
    };
  });
}

type IncidentSpec = {
  number: number;
  title: string;
  severity: Severity;
  status: Incident['status'];
  service: StoredService;
  policy: EscalationPolicy;
  createdAt: DateTime;
  ackAfterSec?: number;
  resolveAfterSec?: number;
  assignee: MockUser | null;
  alerts: number;
  source: string;
  fp: string;
  actor: MockUser;
  paged: MockUser;
  levelsPaged?: number;
  extra?: (i: Incident, push: (e: Omit<TimelineEvent, 'id'>) => void) => void;
};

function addIncident(o: OrgData, spec: IncidentSpec, names: Record<string, string[]>): Incident {
  const created = spec.createdAt.toUTC();
  const ackedAt =
    spec.ackAfterSec !== undefined ? created.plus({ seconds: spec.ackAfterSec }) : null;
  const resolvedAt =
    spec.resolveAfterSec !== undefined ? created.plus({ seconds: spec.resolveAfterSec }) : null;
  const levels = policyLevels(spec.policy, names);
  const levelsPaged = spec.levelsPaged ?? 1;
  levels.forEach((l, idx) => {
    if (idx < levelsPaged) l.pagedAt = created.plus({ seconds: 1 + idx * 300 }).toISO();
  });
  const incident: Incident = {
    id: hex(),
    number: spec.number,
    title: spec.title,
    status: spec.status,
    severity: spec.severity,
    service: { id: spec.service.id, name: spec.service.name, teamName: spec.service.team?.name },
    assignee: spec.assignee ? ref(spec.assignee) : null,
    alertCount: spec.alerts,
    createdAt: created.toISO()!,
    ackedAt: ackedAt?.toISO() ?? null,
    resolvedAt: resolvedAt?.toISO() ?? null,
    responders: spec.assignee ? [ref(spec.assignee)] : [ref(spec.paged)],
    dedupKey: spec.fp,
    escalation: {
      currentLevel: levelsPaged,
      nextAt: null,
      exhausted: false,
      policyId: spec.policy.id,
      policyName: spec.policy.name,
      levels,
    },
    statusPages: [],
    postmortemId: null,
    postmortemRequired: spec.severity === 'SEV1' || spec.severity === 'SEV2',
    reopenCount: 0,
    version: 1,
  };
  const events: TimelineEvent[] = [];
  const push = (e: Omit<TimelineEvent, 'id'>) => events.push({ id: hex(), ...e });
  const source = { type: 'source' as const, name: spec.source };
  const summary = spec.title;
  push({
    at: created.toISO()!,
    type: 'incident.triggered',
    actor: source,
    data: { source: spec.source, severity: spec.severity, summary },
  });
  const deliveries: Delivery[] = [];
  for (const channel of ['push', 'slack'] as const) {
    const at = created.plus({ seconds: 1 }).toISO()!;
    push({
      at,
      type: 'notification.sent',
      actor: { type: 'system' },
      data: {
        userId: spec.paged.id,
        userName: spec.paged.name,
        target: levels[0]?.label,
        channel,
        status: 'sent',
      },
    });
    deliveries.push({
      id: hex(),
      user: ref(spec.paged),
      channel,
      status: 'sent',
      attempts: [{ at, ok: true }],
      createdAt: at,
    });
  }
  const alerts: Alert[] = [];
  for (let n = 0; n < spec.alerts; n++) {
    const at = created.plus({ seconds: n * 23 }).toISO()!;
    alerts.push(
      makeAlert(
        spec.service.id,
        incident.id,
        spec.severity,
        n === 0 ? summary : `${summary} (${n + 1})`,
        spec.fp,
        spec.source,
        at,
        spec.status === 'resolved' ? 'resolved' : 'firing',
      ),
    );
    if (n > 0 && n < 6)
      push({ at, type: 'alert.grouped', actor: source, data: { fingerprint: spec.fp, summary } });
  }
  if (ackedAt)
    push({
      at: ackedAt.toISO()!,
      type: 'incident.acknowledged',
      actor: { type: 'user', id: spec.actor.id, name: spec.actor.name, via: 'web' },
      data: {},
    });
  spec.extra?.(incident, push);
  if (resolvedAt)
    push({
      at: resolvedAt.toISO()!,
      type: 'incident.resolved',
      actor: { type: 'user', id: spec.actor.id, name: spec.actor.name, via: 'web' },
      data: {},
    });
  events.sort((a, b) => a.at.localeCompare(b.at));
  o.incidents.push(incident);
  o.timelines[incident.id] = events;
  o.deliveries[incident.id] = deliveries;
  o.alerts.push(...alerts);
  if (!spec.service.lastAlertAt || spec.service.lastAlertAt < created.toISO()!)
    spec.service.lastAlertAt = created.toISO();
  return incident;
}

function addPostmortem(
  o: OrgData,
  i: Incident,
  author: MockUser,
  owner: MockUser,
  status: Postmortem['status'],
  dueAt: DateTime,
  filled: boolean,
) {
  const pm: Postmortem = {
    id: hex(),
    incident: {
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
      escalation: { currentLevel: i.escalation.currentLevel, nextAt: null, exhausted: false },
    },
    status,
    dueAt: dueAt.toUTC().toISO(),
    author: ref(author),
    summary: filled
      ? `${i.title} affected ${i.service.name} for a short window. A bad config rollout was reverted.`
      : '',
    impact: filled ? 'About 4% of requests failed during the window. No data was lost.' : '',
    rootCause: filled ? 'A connection limit in the release config was set below peak traffic.' : '',
    timeline: filled
      ? [
          { at: i.createdAt, text: 'Alert fired and on-call was paged.' },
          {
            at: i.resolvedAt ?? i.createdAt,
            text: 'Rollback finished and errors returned to baseline.',
          },
        ]
      : [],
    wentWell: filled ? 'Paging worked and the first responder acknowledged in minutes.' : '',
    wentPoorly: filled ? 'The dashboard for this service was out of date.' : '',
    actionItems: filled
      ? [
          {
            id: hex(),
            text: 'Add a config lint for connection limits',
            owner: ref(owner),
            dueDate: dueAt.plus({ days: 7 }).toISODate(),
            done: true,
          },
          {
            id: hex(),
            text: 'Update the service dashboard',
            owner: ref(author),
            dueDate: dueAt.plus({ days: 14 }).toISODate(),
            done: false,
          },
        ]
      : [],
    attachments: [],
    updatedAt: dueAt.minus({ days: 3 }).toUTC().toISO()!,
  };
  o.postmortems.push(pm);
  i.postmortemId = pm.id;
  return pm;
}

function buildAcme(): Built {
  const now = DateTime.utc();
  const priya = makeUser('Priya Nair', 'priya@acme.dev', '#7A4FD0');
  const arjun = makeUser('Arjun Mehta', 'arjun@acme.dev', '#1F7A8C', 'Asia/Kolkata', '123456');
  const rohan = makeUser('Rohan Kulkarni', 'rohan@acme.dev', '#B5532A');
  const kavya = makeUser('Kavya Shah', 'kavya@acme.dev', '#3F6E2A', 'America/New_York');
  const meera = makeUser('Meera Iyer', 'meera@acme.dev', '#A8366E');
  const joined = now.minus({ days: 210 }).toISO()!;
  const o = newOrgData(ACME, 'Acme', 'acme', 'Asia/Kolkata', [
    { userId: priya.id, role: 'responder', joinedAt: joined },
    { userId: arjun.id, role: 'admin', joinedAt: joined },
    { userId: rohan.id, role: 'responder', joinedAt: now.minus({ days: 120 }).toISO()! },
    { userId: kavya.id, role: 'responder', joinedAt: now.minus({ days: 90 }).toISO()! },
    { userId: meera.id, role: 'owner', joinedAt: now.minus({ days: 400 }).toISO()! },
  ]);
  const team = (name: string, members: MockUser[]): MockTeam => {
    const t = { id: hex(), name, memberIds: members.map((m) => m.id) };
    o.teams.push(t);
    return t;
  };
  const payments = team('Payments', [priya, arjun, rohan, meera]);
  const discovery = team('Discovery', [arjun, kavya]);
  const platform = team('Platform', [rohan, meera]);
  const data = team('Data', [kavya]);

  // Weekly rotations anchored so Priya and Arjun are on call this week, whatever the date.
  const fridayKolkata = (() => {
    const d = now.setZone('Asia/Kolkata').set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
    let f = d.minus({ days: (d.weekday - 5 + 7) % 7 });
    if (f > now) f = f.minus({ weeks: 1 });
    return f;
  })();
  const mondayNy = (() => {
    const d = now
      .setZone('America/New_York')
      .set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
    let f = d.minus({ days: d.weekday - 1 });
    if (f > now) f = f.minus({ weeks: 1 });
    return f;
  })();
  const primary: Schedule = {
    id: hex(),
    name: 'Payments primary',
    timeZone: 'Asia/Kolkata',
    layers: [
      {
        name: 'Weekly rotation',
        start: fridayKolkata.minus({ weeks: 12 }).toUTC().toISO()!,
        rotation: 'weekly',
        handoffTime: '09:00',
        participants: [ref(priya), ref(rohan), ref(meera)],
      },
    ],
    overrides: [],
  };
  const secondary: Schedule = {
    id: hex(),
    name: 'Payments secondary',
    timeZone: 'America/New_York',
    layers: [
      {
        name: 'Weekly rotation',
        start: mondayNy.minus({ weeks: 12 }).toUTC().toISO()!,
        rotation: 'weekly',
        handoffTime: '09:00',
        participants: [ref(arjun), ref(kavya)],
      },
    ],
    overrides: [
      {
        id: hex(),
        user: ref(kavya),
        start: now.plus({ days: 3 }).startOf('hour').toISO()!,
        end: now.plus({ days: 3, hours: 8 }).startOf('hour').toISO()!,
        createdBy: ref(arjun),
      },
    ],
  };
  o.schedules.push(primary, secondary);

  const mkPolicy = (
    name: string,
    levels: EscalationPolicy['levels'],
    repeat: 0 | 1 | 2 | 3 = 1,
  ): EscalationPolicy => {
    const p: EscalationPolicy = { id: hex(), name, repeat, version: 1, levels, services: [] };
    o.policies.push(p);
    return p;
  };
  const scheduleTarget = (s: Schedule) => ({ type: 'schedule' as const, id: s.id, name: s.name });
  const teamTarget = (t: MockTeam) => ({ type: 'team' as const, id: t.id, name: t.name });
  const userTarget = (u: MockUser) => ({ type: 'user' as const, id: u.id, name: u.name });
  const paymentsPolicy = mkPolicy('Payments standard', [
    { delayMinutes: 5, targets: [scheduleTarget(primary)] },
    { delayMinutes: 10, targets: [scheduleTarget(secondary)] },
    { delayMinutes: 15, targets: [teamTarget(payments)] },
  ]);
  const discoveryPolicy = mkPolicy('Discovery standard', [
    { delayMinutes: 10, targets: [userTarget(arjun)] },
    { delayMinutes: 15, targets: [teamTarget(discovery)] },
  ]);
  const platformPolicy = mkPolicy(
    'Platform default',
    [
      { delayMinutes: 15, targets: [userTarget(rohan)] },
      { delayMinutes: 30, targets: [teamTarget(platform)] },
    ],
    0,
  );
  const dataPolicy = mkPolicy(
    'Data default',
    [{ delayMinutes: 30, targets: [teamTarget(data)] }],
    0,
  );

  const checkout = addService(
    o,
    'Checkout API',
    'Payment and checkout requests.',
    payments,
    paymentsPolicy,
    'SEV1',
    ['alertname', 'env'],
  );
  const search = addService(
    o,
    'Search API',
    'Product search and indexing.',
    discovery,
    discoveryPolicy,
    'SEV2',
    ['alertname'],
  );
  const orders = addService(
    o,
    'Orders DB',
    'Primary orders database and replicas.',
    platform,
    platformPolicy,
    'SEV2',
    ['alertname', 'instance'],
  );
  const reporting = addService(
    o,
    'Reporting worker',
    'Nightly exports and weekly reports.',
    data,
    dataPolicy,
    'SEV4',
    ['alertname'],
  );
  const ago = (d: number) => now.minus({ days: d }).toISO();
  addIntegration(o, checkout, 'Prod Alertmanager', 'alertmanager', ago(0));
  addIntegration(o, checkout, 'Deploys', 'github', ago(1));
  addIntegration(o, search, 'Prod Alertmanager', 'alertmanager', ago(0));
  addIntegration(o, orders, 'Prod Alertmanager', 'alertmanager', ago(0));
  addIntegration(o, reporting, 'Cron webhook', 'generic', ago(1));

  const names = {
    'Payments primary': ['Priya Nair'],
    'Payments secondary': ['Arjun Mehta'],
    'Team: Payments': [priya, arjun, rohan, meera].map((u) => u.name),
    'Arjun Mehta': ['Arjun Mehta'],
    'Team: Discovery': [arjun, kavya].map((u) => u.name),
    'Rohan Kulkarni': ['Rohan Kulkarni'],
    'Team: Platform': [rohan, meera].map((u) => u.name),
    'Team: Data': [kavya.name],
  };

  // The four incidents from the design reference.
  const inc482 = addIncident(
    o,
    {
      number: 482,
      title: 'Checkout error rate > 5%',
      severity: 'SEV1',
      status: 'triggered',
      service: checkout,
      policy: paymentsPolicy,
      createdAt: now.minus({ seconds: 312 }),
      assignee: null,
      alerts: 3,
      source: 'Prod Alertmanager',
      fp: 'checkout-5xx',
      actor: priya,
      paged: priya,
      levelsPaged: 2,
      extra: (i, push) => {
        const created = DateTime.fromISO(i.createdAt, { zone: 'utc' });
        push({
          at: created.plus({ seconds: 153 }).toISO()!,
          type: 'note.added',
          actor: { type: 'user', id: priya.id, name: priya.name, via: 'web' },
          data: {
            body: 'Looking. Error spike lines up with deploy `2026.10.12-3` at 02:10. Checking whether to roll back.',
          },
        });
        push({
          at: created.plus({ seconds: 301 }).toISO()!,
          type: 'incident.escalated',
          actor: { type: 'system' },
          data: {
            level: 2,
            reason: 'no acknowledgement after 5 min',
            target: 'Payments secondary',
          },
        });
        for (const channel of ['push', 'slack'] as const) {
          push({
            at: created.plus({ seconds: 301 }).toISO()!,
            type: 'notification.sent',
            actor: { type: 'system' },
            data: {
              userId: arjun.id,
              userName: arjun.name,
              target: 'Payments secondary',
              channel,
              status: 'sent',
            },
          });
        }
        push({
          at: created.plus({ seconds: 280 }).toISO()!,
          type: 'status_update.posted',
          actor: { type: 'user', id: priya.id, name: priya.name, via: 'web' },
          data: {
            phase: 'investigating',
            message: "We're investigating elevated errors during checkout. Some payments may fail.",
          },
        });
      },
    },
    names,
  );
  inc482.escalation.nextAt = now.plus({ seconds: 588 }).toISO();
  inc482.responders = [ref(priya), ref(arjun)];
  o.deliveries[inc482.id]!.push(
    {
      id: hex(),
      user: ref(arjun),
      channel: 'push',
      status: 'sent',
      attempts: [{ at: inc482.escalation.levels[1]!.pagedAt!, ok: true }],
      createdAt: inc482.escalation.levels[1]!.pagedAt!,
    },
    {
      id: hex(),
      user: ref(arjun),
      channel: 'slack',
      status: 'sent',
      attempts: [{ at: inc482.escalation.levels[1]!.pagedAt!, ok: true }],
      createdAt: inc482.escalation.levels[1]!.pagedAt!,
    },
    {
      id: hex(),
      user: ref(priya),
      channel: 'email',
      status: 'failed',
      attempts: [
        {
          at: now.minus({ seconds: 190 }).toISO()!,
          ok: false,
          error: 'SMTP 451: temporary failure',
        },
        {
          at: now.minus({ seconds: 130 }).toISO()!,
          ok: false,
          error: 'SMTP 451: temporary failure',
        },
      ],
      createdAt: now.minus({ seconds: 190 }).toISO()!,
    },
  );
  addIncident(
    o,
    {
      number: 481,
      title: 'Search p99 latency above 2s',
      severity: 'SEV2',
      status: 'acknowledged',
      service: search,
      policy: discoveryPolicy,
      createdAt: now.minus({ minutes: 38 }),
      ackAfterSec: 190,
      assignee: arjun,
      alerts: 12,
      source: 'Prod Alertmanager',
      fp: 'search-p99',
      actor: arjun,
      paged: arjun,
    },
    names,
  );
  addIncident(
    o,
    {
      number: 479,
      title: 'Disk 85% on orders-db-replica-2',
      severity: 'SEV3',
      status: 'acknowledged',
      service: orders,
      policy: platformPolicy,
      createdAt: now.minus({ hours: 2, minutes: 10 }),
      ackAfterSec: 420,
      assignee: rohan,
      alerts: 1,
      source: 'Prod Alertmanager',
      fp: 'orders-disk',
      actor: rohan,
      paged: rohan,
    },
    names,
  );
  addIncident(
    o,
    {
      number: 478,
      title: 'Nightly export job failed',
      severity: 'SEV4',
      status: 'resolved',
      service: reporting,
      policy: dataPolicy,
      createdAt: now.minus({ hours: 6 }),
      ackAfterSec: 900,
      resolveAfterSec: 5400,
      assignee: kavya,
      alerts: 2,
      source: 'Cron webhook',
      fp: 'export-failed',
      actor: kavya,
      paged: kavya,
    },
    names,
  );

  // About 60 historical incidents across 90 days.
  const services = [
    { s: checkout, p: paymentsPolicy, who: [priya, rohan, arjun] },
    { s: search, p: discoveryPolicy, who: [arjun, kavya] },
    { s: orders, p: platformPolicy, who: [rohan, meera] },
    { s: reporting, p: dataPolicy, who: [kavya] },
  ];
  const weights: Severity[] = ['SEV1', 'SEV2', 'SEV2', 'SEV3', 'SEV3', 'SEV3', 'SEV4', 'SEV4'];
  const history: Incident[] = [];
  for (let n = 0; n < 58; n++) {
    const pick = faker.helpers.arrayElement(services);
    const sample = faker.helpers.arrayElement(TITLES[pick.s.name]!);
    const who = faker.helpers.arrayElement(pick.who);
    const severity = faker.helpers.arrayElement(weights);
    const days = 1.2 + (n / 58) * 88 + faker.number.float({ min: 0, max: 0.8 });
    history.push(
      addIncident(
        o,
        {
          number: 477 - n,
          title: sample.title,
          severity,
          status: 'resolved',
          service: pick.s,
          policy: pick.p,
          createdAt: now.minus({ hours: days * 24 }),
          ackAfterSec: faker.number.int({ min: 40, max: severity === 'SEV1' ? 400 : 1500 }),
          resolveAfterSec: faker.number.int({ min: 1800, max: 22000 }),
          assignee: who,
          alerts: faker.number.int({ min: 1, max: pick.s === reporting ? 3 : 24 }),
          source: sample.source,
          fp: sample.fp,
          actor: who,
          paged: who,
        },
        names,
      ),
    );
  }
  o.incidents.sort((a, b) => b.number - a.number);

  // Postmortems: required for SEV1/SEV2, in every workflow state, two overdue.
  const major = history.filter((i) => i.severity === 'SEV1' || i.severity === 'SEV2');
  major
    .slice(0, 2)
    .forEach((i) => addPostmortem(o, i, priya, rohan, 'draft', now.plus({ days: 5 }), false));
  major
    .slice(2, 4)
    .forEach((i) => addPostmortem(o, i, rohan, priya, 'draft', now.minus({ days: 2 }), true));
  major
    .slice(4, 5)
    .forEach((i) => addPostmortem(o, i, arjun, kavya, 'in_review', now.plus({ days: 2 }), true));
  major
    .slice(5, 9)
    .forEach((i) => addPostmortem(o, i, arjun, rohan, 'published', now.minus({ days: 20 }), true));

  // Status page
  const statusPage = {
    id: hex(),
    slug: 'acme',
    title: 'Acme Status',
    subscriberCount: 128,
    subscribers: [],
    components: [
      { name: 'Checkout', serviceIds: [checkout.id], status: 'operational' as const },
      { name: 'Website', serviceIds: [], status: 'operational' as const },
      { name: 'Search', serviceIds: [search.id], status: 'operational' as const },
    ],
  };
  o.statusPages.push(statusPage);
  const dayRows = (bad: Record<number, ['degraded' | 'partial_outage' | 'major_outage', number]>) =>
    Array.from({ length: 90 }, (_, idx) => {
      const worst = bad[idx];
      return {
        date: now.minus({ days: 89 - idx }).toISODate()!,
        uptimePct: worst ? worst[1] : 100,
        worst: worst ? worst[0] : 'operational',
      };
    });
  o.uptime[statusPage.id] = {
    Checkout: dayRows({
      23: ['major_outage', 98.9],
      61: ['degraded', 99.6],
      88: ['major_outage', 97.4],
      89: ['major_outage', 99.1],
    }),
    Website: dayRows({ 40: ['degraded', 99.3] }),
    Search: dayRows({
      12: ['degraded', 99.4],
      52: ['partial_outage', 98.7],
      89: ['partial_outage', 99.2],
    }),
  };

  // Webhooks
  const hookActive = {
    id: hex(),
    url: 'https://hooks.acme.dev/firebell/incidents',
    description: 'Internal incident bot',
    events: ['incident.created', 'incident.acknowledged', 'incident.resolved'],
    status: 'active' as const,
    consecutiveFailures: 0,
    createdAt: ago(60)!,
  };
  const hookDisabled = {
    id: hex(),
    url: 'https://legacy.acme.dev/very/long/path/to/an/old/webhook/receiver/that/was/retired',
    description: 'Legacy pager bridge',
    events: ['incident.created'],
    status: 'disabled' as const,
    consecutiveFailures: 25,
    createdAt: ago(120)!,
  };
  o.webhooks.push(hookActive, hookDisabled);
  const mkDelivery = (
    eventType: string,
    status: WebhookDelivery['status'],
    code: number | null,
    minutes: number,
  ): WebhookDelivery => ({
    id: hex(),
    eventType,
    status,
    attempts:
      status === 'failed'
        ? [
            {
              at: now.minus({ minutes: minutes + 30 }).toISO()!,
              responseCode: code,
              durationMs: 412,
              error: `HTTP ${code}`,
            },
            {
              at: now.minus({ minutes }).toISO()!,
              responseCode: code,
              durationMs: 388,
              error: `HTTP ${code}`,
            },
          ]
        : [
            {
              at: now.minus({ minutes }).toISO()!,
              responseCode: code,
              durationMs: faker.number.int({ min: 40, max: 380 }),
            },
          ],
    nextRetryAt: status === 'failed' ? now.plus({ minutes: 20 }).toISO() : null,
  });
  o.webhookDeliveries[hookActive.id] = [
    mkDelivery('incident.created', 'succeeded', 200, 6),
    mkDelivery('incident.acknowledged', 'succeeded', 200, 36),
    mkDelivery('incident.resolved', 'failed', 503, 300),
    mkDelivery('incident.created', 'succeeded', 202, 720),
  ];
  o.webhookDeliveries[hookDisabled.id] = [mkDelivery('incident.created', 'failed', 500, 4000)];

  // Invitations and audit log
  o.invitations.push({
    id: hex(),
    email: 'sana@acme.dev',
    role: 'responder',
    invitedBy: ref(arjun),
    expiresAt: now.plus({ days: 5 }).toISO()!,
    token: 'demo-invite',
  });
  const auditRows: [MockUser, string, AuditEntry['target'], AuditEntry['diff'], number][] = [
    [
      meera,
      'member.role_changed',
      { type: 'member', id: arjun.id, label: arjun.name },
      [{ path: ['role'], from: 'responder', to: 'admin' }],
      2,
    ],
    [
      arjun,
      'service.updated',
      { type: 'service', id: checkout.id, label: checkout.name },
      [{ path: ['ackTimeoutMinutes'], from: null, to: 30 }],
      12,
    ],
    [arjun, 'integration.created', { type: 'integration', id: hex(), label: 'Deploys' }, [], 30],
    [
      arjun,
      'integration.rotated',
      { type: 'integration', id: hex(), label: 'Prod Alertmanager' },
      [],
      40,
    ],
    [
      meera,
      'invitation.created',
      { type: 'invitation', id: hex(), label: 'sana@acme.dev' },
      [{ path: ['role'], from: null, to: 'responder' }],
      50,
    ],
    [
      arjun,
      'escalation_policy.updated',
      { type: 'escalation_policy', id: paymentsPolicy.id, label: paymentsPolicy.name },
      [{ path: ['levels', '0', 'delayMinutes'], from: 10, to: 5 }],
      70,
    ],
    [
      priya,
      'schedule.override_created',
      { type: 'schedule', id: secondary.id, label: secondary.name },
      [{ path: ['overrides', '0', 'user'], from: null, to: 'Kavya Shah' }],
      90,
    ],
    [
      arjun,
      'webhook.disabled',
      { type: 'webhook', id: hookDisabled.id, label: 'Legacy pager bridge' },
      [{ path: ['status'], from: 'active', to: 'disabled' }],
      120,
    ],
    [
      meera,
      'org.updated',
      { type: 'org', id: ACME, label: 'Acme' },
      [{ path: ['name'], from: 'Acme Inc', to: 'Acme' }],
      300,
    ],
    [
      arjun,
      'status_page.updated',
      { type: 'status_page', id: statusPage.id, label: statusPage.title },
      [{ path: ['title'], from: 'Acme', to: 'Acme Status' }],
      400,
    ],
  ];
  for (let n = 0; n < 34; n++) {
    const [actor, action, target, diff, hours] = auditRows[n % auditRows.length]!;
    o.audit.push({
      id: hex(),
      at: now.minus({ hours: hours + n * 11 }).toISO()!,
      actor: ref(actor),
      action,
      target,
      diff,
      ip: `203.0.113.${(n * 7) % 250}`,
      requestId: `req_${faker.string.alphanumeric(10).toLowerCase()}`,
    });
  }
  return { o, users: { priya, arjun, rohan, kavya, meera } };
}

function buildGlobex(users: Record<string, MockUser>, sam: MockUser): OrgData {
  const now = DateTime.utc();
  const o = newOrgData(GLOBEX, 'Globex', 'globex', 'America/New_York', [
    { userId: sam.id, role: 'owner', joinedAt: now.minus({ days: 300 }).toISO()! },
    { userId: users.priya!.id, role: 'admin', joinedAt: now.minus({ days: 60 }).toISO()! },
  ]);
  o.nextIncidentNumber = 107;
  o.slack = { connected: true, teamName: 'Globex Corp' };
  o.invitations.push({
    id: hex(),
    email: users.meera!.email,
    role: 'responder',
    invitedBy: ref(sam),
    expiresAt: now.plus({ days: 5 }).toISO()!,
    token: 'demo-invite-meera',
  });
  const web: MockTeam = { id: hex(), name: 'Web', memberIds: [sam.id, users.priya!.id] };
  o.teams.push(web);
  const policy: EscalationPolicy = {
    id: hex(),
    name: 'Web default',
    repeat: 0,
    version: 1,
    levels: [{ delayMinutes: 15, targets: [{ type: 'team', id: web.id, name: web.name }] }],
    services: [],
  };
  o.policies.push(policy);
  const storefront = addService(o, 'Storefront', 'Public web store.', web, policy, 'SEV2', [
    'alertname',
  ]);
  addIntegration(o, storefront, 'Generic', 'generic', now.minus({ days: 3 }).toISO());
  const names = { 'Team: Web': [sam.name, users.priya!.name] };
  for (let n = 0; n < 6; n++) {
    addIncident(
      o,
      {
        number: 106 - n,
        title: n === 0 ? 'Storefront CDN errors' : `Storefront alert batch ${n}`,
        severity: n === 0 ? 'SEV3' : 'SEV4',
        status: n === 0 ? 'acknowledged' : 'resolved',
        service: storefront,
        policy,
        createdAt: now.minus({ days: n * 4 + 0.1 }),
        ackAfterSec: 300,
        resolveAfterSec: n === 0 ? undefined : 7200,
        assignee: sam,
        alerts: 2,
        source: 'Generic',
        fp: 'storefront',
        actor: sam,
        paged: sam,
      },
      names,
    );
  }
  return o;
}

export function seed(): Db {
  faker.seed(42);
  const { o: acme, users } = buildAcme();
  const sam = makeUser('Sam Okafor', 'sam@globex.dev', '#2F5FB3', 'America/New_York');
  const globex = buildGlobex(users, sam);
  return { users: [...Object.values(users), sam], orgs: { [ACME]: acme, [GLOBEX]: globex } };
}
