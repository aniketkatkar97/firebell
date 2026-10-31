import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../client';
import { keys } from '../keys';
import { alertSchema, integrationSchema, pageSchema, serviceSchema } from '../schemas';
import type { IntegrationType, Service, Severity } from '../types';
import { useOrgId } from './orgs';

const base = (orgId: string) => `/v1/orgs/${orgId}`;

export type ServiceInput = {
  name: string;
  description?: string;
  teamId?: string | null;
  escalationPolicyId?: string | null;
  defaultSeverity?: Severity;
  autoResolve?: boolean;
  ackTimeoutMinutes?: number | null;
  groupingLabels?: string[];
  slackChannelId?: string | null;
};

export function useServices() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.services.all(orgId),
    enabled: !!orgId,
    // The contract says "Service fields"; the mock returns a page, like other lists.
    queryFn: () =>
      request(`${base(orgId)}/services`, {
        query: { limit: 100 },
        schema: pageSchema(serviceSchema),
      }),
    select: (r) => r.data,
  });
}

export function useService(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.services.detail(orgId, id),
    queryFn: () => request(`${base(orgId)}/services/${id}`, { schema: serviceSchema }),
  });
}

export function useCreateService() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ServiceInput) =>
      request(`${base(orgId)}/services`, { method: 'POST', body, schema: serviceSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.services.all(orgId) }),
  });
}

export function useUpdateService(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<ServiceInput>) =>
      request(`${base(orgId)}/services/${id}`, { method: 'PATCH', body, schema: serviceSchema }),
    onSuccess: (service: Service) => {
      client.setQueryData(keys.services.detail(orgId, id), service);
      void client.invalidateQueries({ queryKey: keys.services.all(orgId), exact: true });
    },
  });
}

export function useDeleteService() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${base(orgId)}/services/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.services.all(orgId) }),
  });
}

export function useIntegrations(serviceId: string | undefined, enabled = true) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.services.integrations(orgId, serviceId ?? ''),
    enabled: enabled && !!serviceId,
    queryFn: () =>
      request(`${base(orgId)}/services/${serviceId}/integrations`, {
        schema: z.array(integrationSchema),
      }),
  });
}

export function useCreateIntegration(serviceId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; type: IntegrationType }) =>
      request(`${base(orgId)}/services/${serviceId}/integrations`, {
        method: 'POST',
        body,
        schema: integrationSchema,
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: keys.services.integrations(orgId, serviceId) }),
  });
}

export function useRotateIntegration(serviceId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(`${base(orgId)}/integrations/${id}/rotate`, {
        method: 'POST',
        schema: integrationSchema,
      }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: keys.services.integrations(orgId, serviceId) }),
  });
}

export function useRevokeIntegration(serviceId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${base(orgId)}/integrations/${id}`, { method: 'DELETE' }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: keys.services.integrations(orgId, serviceId) }),
  });
}

export function useSendTestAlert() {
  const orgId = useOrgId();
  return useMutation({
    mutationFn: (integrationId: string) =>
      request(`${base(orgId)}/integrations/${integrationId}/test-alert`, { method: 'POST' }),
  });
}

export function useAlerts(filters: { serviceId?: string; status?: string; incidentId?: string }) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.alerts.list(orgId, filters),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/alerts`, {
        query: { ...filters, limit: 25, cursor: pageParam },
        schema: pageSchema(alertSchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useAlert(id: string | null) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.alerts.detail(orgId, id ?? ''),
    enabled: !!id,
    queryFn: () => request(`${base(orgId)}/alerts/${id}`, { schema: alertSchema }),
  });
}
