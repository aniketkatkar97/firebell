import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request } from '../client';
import { keys } from '../keys';
import {
  escalationPolicySchema,
  onCallSchema,
  orgOnCallSchema,
  pageSchema,
  scheduleSchema,
  shiftsResponseSchema,
} from '../schemas';
import type { EscalationPolicy, Schedule } from '../types';
import { useOrgId } from './orgs';

const base = (orgId: string) => `/v1/orgs/${orgId}`;

export type PolicyInput = {
  name: string;
  repeat: 0 | 1 | 2 | 3;
  levels: { delayMinutes: number; targets: { type: 'user' | 'schedule' | 'team'; id: string }[] }[];
};

export function usePolicies() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.policies.all(orgId),
    enabled: !!orgId,
    queryFn: () =>
      request(`${base(orgId)}/escalation-policies`, {
        query: { limit: 100 },
        schema: pageSchema(escalationPolicySchema),
      }),
    select: (r) => r.data,
  });
}

export function usePolicy(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.policies.detail(orgId, id),
    queryFn: () =>
      request(`${base(orgId)}/escalation-policies/${id}`, { schema: escalationPolicySchema }),
  });
}

export function useCreatePolicy() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PolicyInput) =>
      request(`${base(orgId)}/escalation-policies`, {
        method: 'POST',
        body,
        schema: escalationPolicySchema,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.policies.all(orgId) }),
  });
}

export function useSavePolicy(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PolicyInput) =>
      request(`${base(orgId)}/escalation-policies/${id}`, {
        method: 'PUT',
        body,
        schema: escalationPolicySchema,
      }),
    onSuccess: (policy: EscalationPolicy) => {
      client.setQueryData(keys.policies.detail(orgId, id), policy);
      void client.invalidateQueries({ queryKey: keys.policies.all(orgId), exact: true });
    },
  });
}

export function useDeletePolicy() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      request(`${base(orgId)}/escalation-policies/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.policies.all(orgId) }),
  });
}

export type ScheduleInput = {
  name: string;
  timeZone: string;
  layers: (Omit<Schedule['layers'][number], 'participants'> & {
    participants: { id: string; name?: string }[];
  })[];
};

export function useSchedules() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.schedules.all(orgId),
    enabled: !!orgId,
    queryFn: () =>
      request(`${base(orgId)}/schedules`, {
        query: { limit: 100 },
        schema: pageSchema(scheduleSchema),
      }),
    select: (r) => r.data,
  });
}

export function useSchedule(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.schedules.detail(orgId, id),
    queryFn: () => request(`${base(orgId)}/schedules/${id}`, { schema: scheduleSchema }),
  });
}

export function useCreateSchedule() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ScheduleInput) =>
      request(`${base(orgId)}/schedules`, { method: 'POST', body, schema: scheduleSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.schedules.all(orgId) }),
  });
}

export function useSaveSchedule(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: ScheduleInput) =>
      request(`${base(orgId)}/schedules/${id}`, { method: 'PUT', body, schema: scheduleSchema }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.schedules.all(orgId) });
      void client.invalidateQueries({ queryKey: keys.oncall(orgId) });
    },
  });
}

export function useDeleteSchedule() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${base(orgId)}/schedules/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.schedules.all(orgId) }),
  });
}

/** `from` and `to` are ISO strings, at most 35 days apart. */
export function useShifts(id: string, from: string, to: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.schedules.shifts(orgId, id, from, to),
    queryFn: () =>
      request(`${base(orgId)}/schedules/${id}/shifts`, {
        query: { from, to },
        schema: shiftsResponseSchema,
      }),
    placeholderData: (previous) => previous,
  });
}

export function useScheduleOnCall(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.schedules.onCall(orgId, id),
    queryFn: () => request(`${base(orgId)}/schedules/${id}/oncall`, { schema: onCallSchema }),
  });
}

export function useCreateOverride(scheduleId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { userId: string; start: string; end: string }) =>
      request(`${base(orgId)}/schedules/${scheduleId}/overrides`, {
        method: 'POST',
        body,
        schema: z.unknown(),
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.schedules.all(orgId) });
      void client.invalidateQueries({ queryKey: keys.oncall(orgId) });
    },
  });
}

export function useDeleteOverride(scheduleId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (overrideId: string) =>
      request(`${base(orgId)}/schedules/${scheduleId}/overrides/${overrideId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.schedules.all(orgId) });
      void client.invalidateQueries({ queryKey: keys.oncall(orgId) });
    },
  });
}

export function useOrgOnCall() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.oncall(orgId),
    enabled: !!orgId,
    queryFn: () => request(`${base(orgId)}/oncall`, { schema: z.array(orgOnCallSchema) }),
  });
}
