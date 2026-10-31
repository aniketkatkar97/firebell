// Every org-scoped key starts with ['org', orgId, …], so switching orgs can never show another
// tenant's data. Invalidate with the shortest prefix that covers the change.

export type IncidentFilters = {
  status?: string;
  severity?: string;
  serviceId?: string;
  teamId?: string;
  assigneeId?: string;
  q?: string;
  from?: string;
  to?: string;
};

const org = (orgId: string) => ['org', orgId] as const;

export const keys = {
  me: ['me'] as const,
  sessions: ['me', 'sessions'] as const,
  contactMethods: ['me', 'contact-methods'] as const,
  notificationRules: ['me', 'notification-rules'] as const,
  invitePreview: (token: string) => ['invite', token] as const,

  public: {
    status: (slug: string) => ['public', slug, 'status'] as const,
    uptime: (slug: string) => ['public', slug, 'uptime'] as const,
  },

  org: {
    all: org,
    detail: (o: string) => [...org(o), 'detail'] as const,
    deletion: (o: string) => [...org(o), 'deletion'] as const,
    members: (o: string) => [...org(o), 'members'] as const,
    invitations: (o: string) => [...org(o), 'invitations'] as const,
    teams: (o: string) => [...org(o), 'teams'] as const,
    slack: (o: string) => [...org(o), 'slack'] as const,
    reportSettings: (o: string) => [...org(o), 'report-settings'] as const,
  },

  services: {
    all: (o: string) => [...org(o), 'services'] as const,
    detail: (o: string, id: string) => [...org(o), 'services', id] as const,
    integrations: (o: string, id: string) => [...org(o), 'services', id, 'integrations'] as const,
  },

  alerts: {
    list: (o: string, filters: object) => [...org(o), 'alerts', filters] as const,
    detail: (o: string, id: string) => [...org(o), 'alerts', 'detail', id] as const,
  },

  incidents: {
    all: (o: string) => [...org(o), 'incidents'] as const,
    lists: (o: string) => [...org(o), 'incidents', 'list'] as const,
    list: (o: string, filters: IncidentFilters) =>
      [...org(o), 'incidents', 'list', filters] as const,
    counts: (o: string) => [...org(o), 'incidents', 'counts'] as const,
    detail: (o: string, id: string) => [...org(o), 'incidents', 'detail', id] as const,
    timeline: (o: string, id: string) =>
      [...org(o), 'incidents', 'detail', id, 'timeline'] as const,
    alerts: (o: string, id: string) => [...org(o), 'incidents', 'detail', id, 'alerts'] as const,
    deliveries: (o: string, id: string) =>
      [...org(o), 'incidents', 'detail', id, 'deliveries'] as const,
  },

  policies: {
    all: (o: string) => [...org(o), 'escalation-policies'] as const,
    detail: (o: string, id: string) => [...org(o), 'escalation-policies', id] as const,
  },

  schedules: {
    all: (o: string) => [...org(o), 'schedules'] as const,
    detail: (o: string, id: string) => [...org(o), 'schedules', id] as const,
    shifts: (o: string, id: string, from: string, to: string) =>
      [...org(o), 'schedules', id, 'shifts', from, to] as const,
    onCall: (o: string, id: string) => [...org(o), 'schedules', id, 'oncall'] as const,
  },
  oncall: (o: string) => [...org(o), 'oncall'] as const,

  statusPages: {
    all: (o: string) => [...org(o), 'status-pages'] as const,
    detail: (o: string, id: string) => [...org(o), 'status-pages', id] as const,
  },

  postmortems: {
    all: (o: string) => [...org(o), 'postmortems'] as const,
    list: (o: string, filters: object) => [...org(o), 'postmortems', 'list', filters] as const,
    detail: (o: string, id: string) => [...org(o), 'postmortems', 'detail', id] as const,
  },

  webhooks: {
    all: (o: string) => [...org(o), 'webhooks'] as const,
    detail: (o: string, id: string) => [...org(o), 'webhooks', id] as const,
    deliveries: (o: string, id: string) => [...org(o), 'webhooks', id, 'deliveries'] as const,
  },

  audit: (o: string, filters: object) => [...org(o), 'audit', filters] as const,

  analytics: {
    summary: (o: string, f: object) => [...org(o), 'analytics', 'summary', f] as const,
    services: (o: string, f: object) => [...org(o), 'analytics', 'services', f] as const,
    volume: (o: string, f: object) => [...org(o), 'analytics', 'volume', f] as const,
    noisy: (o: string, f: object) => [...org(o), 'analytics', 'noisy', f] as const,
  },
};
