import { HttpResponse } from 'msw';
import type { IntegrationType, Severity } from '@/api/types';
import type { OrgData, StoredService } from '../db';
import {
  addAlert,
  createIncident,
  groupAlert,
  makeAlert,
  newId,
  nowIso,
  serviceOut,
} from '../engine';
import { audit, fail, invalid, notFound, paginate, route } from './shared';

const secret = () => `whsec_${newId()}`;

function applyServicePatch(org: OrgData, service: StoredService, body: Record<string, unknown>) {
  if (typeof body.name === 'string') {
    if (!body.name.trim()) throw invalid([{ path: ['name'], message: 'Enter a name.' }]);
    service.name = body.name;
  }
  if (typeof body.description === 'string') service.description = body.description;
  if (body.teamId !== undefined) {
    const team = org.teams.find((t) => t.id === body.teamId);
    service.team = team ? { id: team.id, name: team.name } : null;
  }
  if (body.escalationPolicyId !== undefined) {
    org.policies.forEach((p) => (p.services = p.services.filter((s) => s.id !== service.id)));
    const policy = org.policies.find((p) => p.id === body.escalationPolicyId);
    service.escalationPolicy = policy ? { id: policy.id, name: policy.name } : null;
    policy?.services.push({ id: service.id, name: service.name });
  }
  if (body.defaultSeverity) service.defaultSeverity = body.defaultSeverity as Severity;
  if (typeof body.autoResolve === 'boolean') service.autoResolve = body.autoResolve;
  if (body.ackTimeoutMinutes !== undefined)
    service.ackTimeoutMinutes = body.ackTimeoutMinutes as number | null;
  if (Array.isArray(body.groupingLabels)) service.groupingLabels = body.groupingLabels as string[];
  if (body.slackChannelId !== undefined)
    service.slackChannelId = body.slackChannelId as string | null;
}

export const serviceHandlers = [
  route('get', '/v1/orgs/:orgId/services', 'viewer', ({ org, query }) =>
    paginate(
      org.services.map((s) => serviceOut(org, s)),
      query,
    ),
  ),
  route('post', '/v1/orgs/:orgId/services', 'admin', (ctx) => {
    const { org, body } = ctx;
    const name = String(body.name ?? '').trim();
    if (!name) throw invalid([{ path: ['name'], message: 'Enter a name.' }]);
    if (org.services.some((s) => s.name === name)) {
      throw invalid([{ path: ['name'], message: 'A service with this name already exists.' }]);
    }
    const service: StoredService = {
      id: newId(),
      name,
      team: null,
      escalationPolicy: null,
      defaultSeverity: 'SEV3',
      autoResolve: true,
      ackTimeoutMinutes: null,
      groupingLabels: [],
      slackChannelId: null,
      createdAt: nowIso(),
      lastAlertAt: null,
    };
    applyServicePatch(org, service, body);
    org.services.push(service);
    audit(ctx, 'service.created', { type: 'service', id: service.id, label: name });
    return HttpResponse.json(serviceOut(org, service), { status: 201 });
  }),
  route('get', '/v1/orgs/:orgId/services/:id', 'viewer', ({ org, params }) => {
    const s = org.services.find((x) => x.id === params.id);
    if (!s) throw notFound();
    return serviceOut(org, s);
  }),
  route('patch', '/v1/orgs/:orgId/services/:id', 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const s = org.services.find((x) => x.id === params.id);
    if (!s) throw notFound();
    applyServicePatch(org, s, body);
    audit(ctx, 'service.updated', { type: 'service', id: s.id, label: s.name });
    return serviceOut(org, s);
  }),
  route('delete', '/v1/orgs/:orgId/services/:id', 'admin', (ctx) => {
    const { org, params } = ctx;
    const s = org.services.find((x) => x.id === params.id);
    if (!s) throw notFound();
    const open = org.incidents.filter(
      (i) => i.service.id === s.id && i.status !== 'resolved',
    ).length;
    if (open) {
      throw fail(
        409,
        'has-open-incidents',
        "This service can't be deleted yet",
        `Resolve its ${open} open incident(s) first.`,
      );
    }
    org.services = org.services.filter((x) => x !== s);
    org.integrations = org.integrations.filter((x) => x.serviceId !== s.id);
    org.policies.forEach((p) => (p.services = p.services.filter((x) => x.id !== s.id)));
    audit(ctx, 'service.deleted', { type: 'service', id: s.id, label: s.name });
    return undefined;
  }),

  route('get', '/v1/orgs/:orgId/services/:id/integrations', 'admin', ({ org, params }) => {
    if (!org.services.some((x) => x.id === params.id)) throw notFound();
    return org.integrations
      .filter((i) => i.serviceId === params.id)
      .map(({ serviceId: _s, signingSecret: _x, ingestUrl: _u, ...rest }) => rest);
  }),
  route('post', '/v1/orgs/:orgId/services/:id/integrations', 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const name = String(body.name ?? '').trim();
    if (!org.services.some((x) => x.id === params.id)) throw notFound();
    if (!name) throw invalid([{ path: ['name'], message: 'Enter a name.' }]);
    const key = newId();
    const integration = {
      id: newId(),
      serviceId: params.id!,
      name,
      type: (body.type ?? 'generic') as IntegrationType,
      keyPrefix: `fb_${key.slice(0, 6)}`,
      lastUsedAt: null,
      createdAt: nowIso(),
    };
    org.integrations.push(integration);
    audit(ctx, 'integration.created', { type: 'integration', id: integration.id, label: name });
    const { serviceId: _s, ...rest } = integration;
    return HttpResponse.json(
      { ...rest, ingestUrl: `${location.origin}/v1/ingest/${key}`, signingSecret: secret() },
      { status: 201 },
    );
  }),
  route('post', '/v1/orgs/:orgId/integrations/:id/rotate', 'admin', (ctx) => {
    const { org, params } = ctx;
    const i = org.integrations.find((x) => x.id === params.id);
    if (!i) throw notFound();
    audit(ctx, 'integration.rotated', { type: 'integration', id: i.id, label: i.name });
    const { serviceId: _s, ...rest } = i;
    return {
      ...rest,
      ingestUrl: `${location.origin}/v1/ingest/${newId()}`,
      signingSecret: secret(),
    };
  }),
  route('delete', '/v1/orgs/:orgId/integrations/:id', 'admin', (ctx) => {
    const { org, params } = ctx;
    const i = org.integrations.find((x) => x.id === params.id);
    if (!i) throw notFound();
    org.integrations = org.integrations.filter((x) => x !== i);
    audit(ctx, 'integration.revoked', { type: 'integration', id: i.id, label: i.name });
    return undefined;
  }),
  route('post', '/v1/orgs/:orgId/integrations/:id/test-alert', 'admin', ({ org, params }) => {
    const integration = org.integrations.find((x) => x.id === params.id);
    const service = org.services.find((s) => s.id === integration?.serviceId);
    if (!integration || !service) throw notFound();
    integration.lastUsedAt = nowIso();
    const fingerprint = `test-alert-${integration.keyPrefix}`;
    const existing = org.incidents.find(
      (i) => i.dedupKey === fingerprint && i.status !== 'resolved',
    );
    if (existing) {
      groupAlert(org, existing, integration.name, 'Test alert from Firebell');
    } else {
      const incident = createIncident(org, {
        title: `Test alert on ${service.name}`,
        severity: 'SEV4',
        service,
        actor: { type: 'source', name: integration.name },
        dedupKey: fingerprint,
        source: integration.name,
        summary: 'Test alert from Firebell',
      });
      incident.alertCount = 0;
      addAlert(
        org,
        incident,
        makeAlert(service.id, 'SEV4', 'Test alert from Firebell', fingerprint, integration.name),
      );
    }
    return new HttpResponse(null, { status: 202 });
  }),

  route('get', '/v1/orgs/:orgId/alerts', 'viewer', ({ org, query }) => {
    const serviceId = query.get('serviceId');
    const status = query.get('status');
    const incidentId = query.get('incidentId');
    const rows = org.alerts
      .filter(
        (a) =>
          (!serviceId || a.serviceId === serviceId) &&
          (!status || a.status === status) &&
          (!incidentId || a.incidentId === incidentId),
      )
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    return paginate(rows, query);
  }),
  route('get', '/v1/orgs/:orgId/alerts/:id', 'viewer', ({ org, params }) => {
    const a = org.alerts.find((x) => x.id === params.id);
    if (!a) throw notFound();
    return a;
  }),
];
