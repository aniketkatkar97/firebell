import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { request, requestBlob, requestWithHeaders } from '../client';
import { keys, type IncidentFilters } from '../keys';
import {
  alertSchema,
  bulkAckSchema,
  deliverySchema,
  incidentSchema,
  incidentSummarySchema,
  pageSchema,
  timelineEventSchema,
} from '../schemas';
import type {
  Incident,
  IncidentStatus,
  IncidentSummary,
  Page,
  PublicUpdatePhase,
  Severity,
  TimelineEvent,
} from '../types';
import { useMe } from './auth';
import { useOrgId } from './orgs';

export type IncidentCounts = Record<IncidentStatus, number>;
export type IncidentPage = Page<IncidentSummary> & { counts: IncidentCounts };
export type TimelinePage = Page<TimelineEvent>;

/** "triggered=1,acknowledged=2" → counts. Missing entries are 0. */
export function parseTotalCounts(header: string | null): IncidentCounts {
  const counts: IncidentCounts = { triggered: 0, acknowledged: 0, resolved: 0 };
  for (const part of header?.split(',') ?? []) {
    const [key, value] = part.split('=');
    if (key && key.trim() in counts) counts[key.trim() as IncidentStatus] = Number(value) || 0;
  }
  return counts;
}

const base = (orgId: string) => `/v1/orgs/${orgId}/incidents`;

async function fetchIncidentPage(
  orgId: string,
  filters: IncidentFilters,
  cursor?: string,
  limit = 25,
): Promise<IncidentPage> {
  const { data, headers } = await requestWithHeaders(base(orgId), {
    query: { ...filters, limit, cursor },
    schema: pageSchema(incidentSummarySchema),
  });
  return { ...data, counts: parseTotalCounts(headers.get('X-Total-Counts')) };
}

export function useIncidents(filters: IncidentFilters, opts?: { enabled?: boolean }) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.incidents.list(orgId, filters),
    enabled: opts?.enabled ?? !!orgId,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => fetchIncidentPage(orgId, filters, pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Org-wide counts for the sidebar badge and document title. */
export function useIncidentCounts() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.incidents.counts(orgId),
    enabled: !!orgId,
    queryFn: async () => (await fetchIncidentPage(orgId, {}, undefined, 1)).counts,
  });
}

/** Palette search: a number or a title fragment. */
export async function searchIncidents(orgId: string, q: string) {
  return (await fetchIncidentPage(orgId, { q }, undefined, 8)).data;
}

export function useIncident(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.incidents.detail(orgId, id),
    queryFn: () => request(`${base(orgId)}/${id}`, { schema: incidentSchema }),
  });
}

export function useTimeline(id: string) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.incidents.timeline(orgId, id),
    initialPageParam: undefined as string | undefined,
    // `order=desc` is not in the contract; see docs/contract-drift.md.
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/${id}/timeline`, {
        query: { limit: 50, cursor: pageParam, order: 'desc' },
        schema: pageSchema(timelineEventSchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useIncidentAlerts(id: string) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.incidents.alerts(orgId, id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/${id}/alerts`, {
        query: { limit: 50, cursor: pageParam },
        schema: pageSchema(alertSchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useIncidentDeliveries(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.incidents.deliveries(orgId, id),
    queryFn: () => request(`${base(orgId)}/${id}/deliveries`, { schema: z.array(deliverySchema) }),
  });
}

export function useCreateIncident() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: {
      title: string;
      serviceId: string;
      severity: Severity;
      description?: string;
    }) => request(base(orgId), { method: 'POST', body, schema: incidentSchema }),
    onSuccess: (incident) => {
      client.setQueryData(keys.incidents.detail(orgId, incident.id), incident);
      void client.invalidateQueries({ queryKey: keys.incidents.lists(orgId) });
      void client.invalidateQueries({ queryKey: keys.incidents.counts(orgId) });
    },
  });
}

/** Writes an updated incident into the detail query and every loaded list page. */
export function patchIncidentCaches(client: QueryClient, orgId: string, incident: Incident) {
  client.setQueryData(keys.incidents.detail(orgId, incident.id), incident);
  client.setQueriesData<InfiniteData<IncidentPage>>(
    { queryKey: keys.incidents.lists(orgId) },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          data: page.data.map((row) => (row.id === incident.id ? toSummary(incident) : row)),
        })),
      },
  );
}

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

type IncidentAction = {
  id: string;
  /** Applied immediately; rolled back on error. */
  optimistic?: (current: Incident) => Incident;
  send: () => Promise<Incident>;
};

function useIncidentAction() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ send }: IncidentAction) => send(),
    onMutate: async ({ id, optimistic }) => {
      const key = keys.incidents.detail(orgId, id);
      // Exact: the timeline, alerts and deliveries keys sit under this one and must keep loading.
      await client.cancelQueries({ queryKey: key, exact: true });
      const previous = client.getQueryData<Incident>(key);
      if (previous && optimistic) patchIncidentCaches(client, orgId, optimistic(previous));
      return { previous };
    },
    onError: (_error, { id }, ctx) => {
      if (ctx?.previous) patchIncidentCaches(client, orgId, ctx.previous);
      // The server state moved on (409): show it.
      void client.invalidateQueries({ queryKey: keys.incidents.detail(orgId, id) });
    },
    onSuccess: (incident) => patchIncidentCaches(client, orgId, incident),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.incidents.lists(orgId) });
      void client.invalidateQueries({ queryKey: keys.incidents.counts(orgId) });
    },
  });
}

const stopEscalation = (i: Incident): Incident['escalation'] => ({ ...i.escalation, nextAt: null });

/** Ack, unack, resolve, reopen, escalate, responders and edits for one incident. */
export function useIncidentActions(id: string) {
  const orgId = useOrgId();
  const action = useIncidentAction();
  const post = (suffix: string, body?: unknown) =>
    request(`${base(orgId)}/${id}/${suffix}`, { method: 'POST', body, schema: incidentSchema });
  return {
    isPending: action.isPending,
    acknowledge: () =>
      action.mutateAsync({
        id,
        send: () => post('acknowledge'),
        optimistic: (i) => ({
          ...i,
          status: 'acknowledged',
          ackedAt: new Date().toISOString(),
          escalation: stopEscalation(i),
        }),
      }),
    unacknowledge: () =>
      action.mutateAsync({
        id,
        send: () => post('unacknowledge'),
        optimistic: (i) => ({ ...i, status: 'triggered', ackedAt: null }),
      }),
    resolve: (resolution?: string) =>
      action.mutateAsync({
        id,
        send: () => post('resolve', { resolution: resolution || undefined }),
        optimistic: (i) => ({
          ...i,
          status: 'resolved',
          resolvedAt: new Date().toISOString(),
          escalation: stopEscalation(i),
        }),
      }),
    reopen: () => action.mutateAsync({ id, send: () => post('reopen') }),
    escalate: () => action.mutateAsync({ id, send: () => post('escalate') }),
    addResponder: (userId: string, message?: string) =>
      action.mutateAsync({ id, send: () => post('responders', { userId, message }) }),
    update: (
      patch: { title?: string; severity?: Severity; assigneeId?: string | null },
      version?: number,
    ) =>
      action.mutateAsync({
        id,
        send: () =>
          request(`${base(orgId)}/${id}`, {
            method: 'PATCH',
            body: patch,
            headers: version !== undefined ? { 'If-Match': String(version) } : undefined,
            schema: incidentSchema,
          }),
        optimistic: (i) => ({
          ...i,
          title: patch.title ?? i.title,
          severity: patch.severity ?? i.severity,
        }),
      }),
  };
}

/** Prepends a timeline event unless it's already there (real-time may deliver it first). */
export function prependTimelineEvent(
  client: QueryClient,
  orgId: string,
  incidentId: string,
  event: TimelineEvent,
) {
  client.setQueryData<InfiniteData<TimelinePage>>(
    keys.incidents.timeline(orgId, incidentId),
    (data) => {
      if (!data || data.pages.some((p) => p.data.some((e) => e.id === event.id))) return data;
      const [first, ...rest] = data.pages;
      return { ...data, pages: [{ ...first!, data: [event, ...first!.data] }, ...rest] };
    },
  );
}

function removeTimelineEvent(
  client: QueryClient,
  orgId: string,
  incidentId: string,
  eventId: string,
) {
  client.setQueryData<InfiniteData<TimelinePage>>(
    keys.incidents.timeline(orgId, incidentId),
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((p) => ({ ...p, data: p.data.filter((e) => e.id !== eventId) })),
      },
  );
}

/** Optimistic: the note appears at once and is removed again if the server refuses it. */
export function useAddNote(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  const { data: me } = useMe();
  return useMutation({
    mutationFn: (body: string) =>
      request(`${base(orgId)}/${id}/notes`, {
        method: 'POST',
        body: { body },
        schema: timelineEventSchema,
      }),
    onMutate: (body) => {
      const tempId = `temp-${Date.now()}`;
      prependTimelineEvent(client, orgId, id, {
        id: tempId,
        at: new Date().toISOString(),
        type: 'note.added',
        actor: { type: 'user', id: me?.id ?? '', name: me?.name ?? 'You', via: 'web' },
        data: { body },
      });
      return { tempId };
    },
    onError: (_e, _body, ctx) => {
      if (ctx) removeTimelineEvent(client, orgId, id, ctx.tempId);
    },
    onSuccess: (event, _body, ctx) => {
      removeTimelineEvent(client, orgId, id, ctx.tempId);
      prependTimelineEvent(client, orgId, id, event);
    },
  });
}

export function usePostStatusUpdate(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { phase: PublicUpdatePhase; message: string }) =>
      request(`${base(orgId)}/${id}/status-updates`, {
        method: 'POST',
        body,
        schema: timelineEventSchema,
      }),
    onSuccess: (event) => prependTimelineEvent(client, orgId, id, event),
  });
}

export function useBulkAcknowledge() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) =>
      request(`${base(orgId)}/acknowledge`, {
        method: 'POST',
        body: { ids },
        schema: bulkAckSchema,
      }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.incidents.all(orgId) }),
  });
}

export function exportIncidentsCsv(orgId: string, filters: IncidentFilters) {
  return requestBlob(`${base(orgId)}/export.csv`, filters);
}
