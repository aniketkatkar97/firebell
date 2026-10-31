import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import {
  patchIncidentCaches,
  prependTimelineEvent,
  type IncidentPage,
} from '@/api/hooks/incidents';
import { keys, type IncidentFilters } from '@/api/keys';
import type { IncidentSummary } from '@/api/types';
import type { RealtimeClient, ServerEvents } from './RealtimeClient';

/** Does this row belong in a list with these filters? `q` and dates are left to a refetch. */
export function matchesFilters(row: IncidentSummary, f: IncidentFilters): boolean {
  if (f.status && !f.status.split(',').includes(row.status)) return false;
  if (f.severity && !f.severity.split(',').includes(row.severity)) return false;
  if (f.serviceId && f.serviceId !== row.service.id) return false;
  if (f.q) {
    const q = f.q.toLowerCase();
    if (!row.title.toLowerCase().includes(q) && !String(row.number).includes(q)) return false;
  }
  return true;
}

function bumpCounts(page: IncidentPage, row: IncidentSummary): IncidentPage {
  return { ...page, counts: { ...page.counts, [row.status]: page.counts[row.status] + 1 } };
}

export function insertIncident(client: QueryClient, orgId: string, row: IncidentSummary) {
  for (const query of client.getQueryCache().findAll({ queryKey: keys.incidents.lists(orgId) })) {
    const filters = (query.queryKey[4] ?? {}) as IncidentFilters;
    client.setQueryData<InfiniteData<IncidentPage>>(query.queryKey, (data) => {
      if (!data || data.pages.some((p) => p.data.some((r) => r.id === row.id))) return data;
      const [first, ...rest] = data.pages;
      if (!first) return data;
      const bumped = bumpCounts(first, row);
      return {
        ...data,
        pages: [
          matchesFilters(row, filters) ? { ...bumped, data: [row, ...first.data] } : bumped,
          ...rest,
        ],
      };
    });
  }
}

/** Events patch the cache; lists refetch to move rows between tabs and correct counts. */
export function connectCache(client: QueryClient, realtime: RealtimeClient) {
  const offs = [
    realtime.on('incident.created', (e: ServerEvents['incident.created']) => {
      insertIncident(client, e.orgId, e);
      void client.invalidateQueries({ queryKey: keys.incidents.counts(e.orgId) });
    }),
    realtime.on('incident.updated', (e: ServerEvents['incident.updated']) => {
      patchIncidentCaches(client, e.orgId, e);
      void client.invalidateQueries({ queryKey: keys.incidents.lists(e.orgId) });
      void client.invalidateQueries({ queryKey: keys.incidents.counts(e.orgId) });
    }),
    realtime.on('incident.timeline', ({ incidentId, event }) => {
      // The payload carries no orgId, so patch every org's cache that has this incident.
      for (const q of client.getQueryCache().findAll({ queryKey: ['org'] })) {
        const [, orgId, scope, kind, id, leaf] = q.queryKey as string[];
        if (scope !== 'incidents' || kind !== 'detail' || id !== incidentId) continue;
        if (leaf === 'timeline') {
          prependTimelineEvent(client, orgId!, incidentId, event);
          // A response already in flight predates this event, so fetch again.
          if (q.state.fetchStatus === 'fetching') {
            void client.invalidateQueries({ queryKey: q.queryKey, exact: true });
          }
        }
        if (leaf === 'alerts' || leaf === 'deliveries') {
          void client.invalidateQueries({ queryKey: q.queryKey, exact: true });
        }
      }
    }),
    realtime.on('oncall.changed', () => {
      void client.invalidateQueries({
        predicate: (q) => {
          const [root, , scope] = q.queryKey as string[];
          return root === 'org' && (scope === 'oncall' || scope === 'schedules');
        },
      });
    }),
    realtime.onReconnect(() => {
      void client.invalidateQueries({
        predicate: (q) => q.queryKey[0] === 'org' && q.queryKey[2] === 'incidents',
      });
    }),
  ];
  return () => offs.forEach((off) => off());
}
