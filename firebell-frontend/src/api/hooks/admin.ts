// Webhooks, audit log and analytics.
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../client';
import { keys } from '../keys';
import {
  analyticsServiceSchema,
  analyticsSummarySchema,
  analyticsVolumeSchema,
  auditEntrySchema,
  noisyServiceSchema,
  pageSchema,
  webhookDeliverySchema,
  webhookEndpointSchema,
} from '../schemas';
import { useOrgId } from './orgs';

const base = (orgId: string) => `/v1/orgs/${orgId}`;

export function useWebhooks() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.webhooks.all(orgId),
    enabled: !!orgId,
    queryFn: () =>
      request(`${base(orgId)}/webhooks`, {
        query: { limit: 100 },
        schema: pageSchema(webhookEndpointSchema),
      }),
    select: (r) => r.data,
  });
}

export function useWebhook(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.webhooks.detail(orgId, id),
    // The contract has no single-webhook GET; see docs/contract-drift.md.
    queryFn: () => request(`${base(orgId)}/webhooks/${id}`, { schema: webhookEndpointSchema }),
  });
}

export type WebhookInput = { url: string; description?: string; events: string[] };

export function useCreateWebhook() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: WebhookInput) =>
      request(`${base(orgId)}/webhooks`, { method: 'POST', body, schema: webhookEndpointSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.webhooks.all(orgId) }),
  });
}

export function useUpdateWebhook(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<WebhookInput> & { status?: 'active' | 'disabled' }) =>
      request(`${base(orgId)}/webhooks/${id}`, {
        method: 'PATCH',
        body,
        schema: webhookEndpointSchema,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.webhooks.all(orgId) }),
  });
}

export function useDeleteWebhook() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${base(orgId)}/webhooks/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.webhooks.all(orgId) }),
  });
}

export function useRotateWebhookSecret(id: string) {
  const orgId = useOrgId();
  return useMutation({
    mutationFn: () =>
      request(`${base(orgId)}/webhooks/${id}/rotate-secret`, {
        method: 'POST',
        schema: webhookEndpointSchema,
      }),
  });
}

export function useSendWebhookTest(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(`${base(orgId)}/webhooks/${id}/test`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.webhooks.deliveries(orgId, id) }),
  });
}

export function useWebhookDeliveries(id: string) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.webhooks.deliveries(orgId, id),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/webhooks/${id}/deliveries`, {
        query: { limit: 25, cursor: pageParam },
        schema: pageSchema(webhookDeliverySchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useRedeliverWebhook(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (deliveryId: string) =>
      request(`${base(orgId)}/webhooks/${id}/deliveries/${deliveryId}/redeliver`, {
        method: 'POST',
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.webhooks.deliveries(orgId, id) }),
  });
}

export type AuditFilters = { actorId?: string; action?: string; from?: string; to?: string };

export function useAuditLog(filters: AuditFilters) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.audit(orgId, filters),
    enabled: !!orgId,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/audit-logs`, {
        query: { ...filters, limit: 25, cursor: pageParam },
        schema: pageSchema(auditEntrySchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export type AnalyticsRange = { from: string; to: string; teamId?: string };

export function useAnalyticsSummary(range: AnalyticsRange) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.analytics.summary(orgId, range),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    queryFn: () =>
      request(`${base(orgId)}/analytics/summary`, { query: range, schema: analyticsSummarySchema }),
  });
}

export function useAnalyticsServices(range: AnalyticsRange) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.analytics.services(orgId, range),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    queryFn: () =>
      request(`${base(orgId)}/analytics/services`, {
        query: range,
        schema: z.array(analyticsServiceSchema),
      }),
  });
}

export function useAnalyticsVolume(range: AnalyticsRange, interval: 'day' | 'week' = 'week') {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.analytics.volume(orgId, { ...range, interval }),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    queryFn: () =>
      request(`${base(orgId)}/analytics/volume`, {
        query: { ...range, interval },
        schema: z.array(analyticsVolumeSchema),
      }),
  });
}

export function useNoisyServices(range: AnalyticsRange) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.analytics.noisy(orgId, range),
    enabled: !!orgId,
    placeholderData: keepPreviousData,
    queryFn: () =>
      request(`${base(orgId)}/analytics/noisy-services`, {
        query: range,
        schema: z.array(noisyServiceSchema),
      }),
  });
}
