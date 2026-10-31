import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { z } from 'zod';
import { request } from '../client';
import { keys } from '../keys';
import {
  deletionStartSchema,
  deletionStateSchema,
  inviteAcceptSchema,
  invitationSchema,
  invitePreviewSchema,
  memberSchema,
  orgSchema,
  reportSettingsSchema,
  slackStateSchema,
  teamSchema,
} from '../schemas';
import { roleAtLeast, type Role } from '../types';
import { useMe } from './auth';

const LAST_ORG_KEY = 'firebell-last-org';

export function rememberOrg(orgId: string) {
  try {
    localStorage.setItem(LAST_ORG_KEY, orgId);
  } catch {
    /* storage blocked: "/" falls back to the first membership */
  }
}

export function lastOrgId(): string | null {
  try {
    return localStorage.getItem(LAST_ORG_KEY);
  } catch {
    return null;
  }
}

/** The org in the URL, or on `/me` the last-used org. */
export function useOrgId(): string {
  const { orgId } = useParams();
  const { data: me } = useMe();
  if (orgId) return orgId;
  const last = lastOrgId();
  if (last && me?.memberships.some((m) => m.orgId === last)) return last;
  return me?.memberships[0]?.orgId ?? '';
}

/** Your role in the current org. UI gating only; the server enforces permissions. */
export function useRole(): { role: Role | undefined; can: (min: Role) => boolean } {
  const orgId = useOrgId();
  const { data: me } = useMe();
  const role = me?.memberships.find((m) => m.orgId === orgId)?.role;
  return { role, can: (min) => roleAtLeast(role, min) };
}

const path = (orgId: string) => `/v1/orgs/${orgId}`;

export function useOrg() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.detail(orgId),
    enabled: !!orgId,
    queryFn: () => request(path(orgId), { schema: orgSchema }),
  });
}

export function useCreateOrg() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; slug: string; timeZone: string }) =>
      request('/v1/orgs', { method: 'POST', body, schema: orgSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.me }),
  });
}

/** Not in the contract; see docs/contract-drift.md. */
export function checkOrgSlug(slug: string) {
  return request('/v1/orgs/slug-available', {
    query: { slug },
    schema: z.object({ available: z.boolean() }),
  });
}

export function useUpdateOrg() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name?: string; timeZone?: string }) =>
      request(path(orgId), { method: 'PATCH', body, schema: orgSchema }),
    onSuccess: (org) => {
      client.setQueryData(keys.org.detail(orgId), org);
      void client.invalidateQueries({ queryKey: keys.me });
    },
  });
}

export function useDeleteOrg() {
  const orgId = useOrgId();
  return useMutation({
    mutationFn: (confirmSlug: string) =>
      request(path(orgId), {
        method: 'DELETE',
        body: { confirmSlug },
        schema: deletionStartSchema,
      }),
  });
}

export function useOrgDeletion(enabled: boolean) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.deletion(orgId),
    enabled,
    queryFn: () => request(`${path(orgId)}/deletion`, { schema: deletionStateSchema }),
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 1000 : false),
  });
}

export function useMembers() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.members(orgId),
    enabled: !!orgId,
    queryFn: () => request(`${path(orgId)}/members`, { schema: z.array(memberSchema) }),
  });
}

export function useUpdateMember() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: Role }) =>
      request(`${path(orgId)}/members/${userId}`, {
        method: 'PATCH',
        body: { role },
        schema: memberSchema,
      }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.org.members(orgId) }),
  });
}

export function useRemoveMember() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      request(`${path(orgId)}/members/${userId}`, { method: 'DELETE' }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.org.members(orgId) }),
  });
}

export function useInvitations(enabled = true) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.invitations(orgId),
    enabled: enabled && !!orgId,
    queryFn: () => request(`${path(orgId)}/invitations`, { schema: z.array(invitationSchema) }),
  });
}

export function useInvite() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; role: Role }) =>
      request(`${path(orgId)}/invitations`, { method: 'POST', body, schema: invitationSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.invitations(orgId) }),
  });
}

export function useCancelInvitation() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${path(orgId)}/invitations/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.invitations(orgId) }),
  });
}

/** Not in the contract; see docs/contract-drift.md. */
export function useInvitePreview(token: string) {
  return useQuery({
    queryKey: keys.invitePreview(token),
    queryFn: () =>
      request(`/v1/invitations/${token}`, { schema: invitePreviewSchema, anonymous: true }),
  });
}

export function useAcceptInvitation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (token: string) =>
      request('/v1/invitations/accept', {
        method: 'POST',
        body: { token },
        schema: inviteAcceptSchema,
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.me }),
  });
}

export function useTeams() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.teams(orgId),
    enabled: !!orgId,
    queryFn: () => request(`${path(orgId)}/teams`, { schema: z.array(teamSchema) }),
  });
}

export function useCreateTeam() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; memberIds: string[] }) =>
      request(`${path(orgId)}/teams`, { method: 'POST', body, schema: teamSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.teams(orgId) }),
  });
}

export function useUpdateTeam() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; name?: string; memberIds?: string[] }) =>
      request(`${path(orgId)}/teams/${id}`, { method: 'PATCH', body, schema: teamSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.teams(orgId) }),
  });
}

export function useDeleteTeam() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${path(orgId)}/teams/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.teams(orgId) }),
  });
}

export function useSlack() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.slack(orgId),
    queryFn: () => request(`${path(orgId)}/slack`, { schema: slackStateSchema }),
  });
}

export function slackInstallUrl(orgId: string) {
  return `${import.meta.env.VITE_API_URL ?? ''}${path(orgId)}/slack/install`;
}

export function useDisconnectSlack() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => request(`${path(orgId)}/slack`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.org.slack(orgId) }),
  });
}

export function useReportSettings(enabled = true) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.org.reportSettings(orgId),
    enabled,
    queryFn: () => request(`${path(orgId)}/report-settings`, { schema: reportSettingsSchema }),
  });
}

export function useUpdateReportSettings() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: z.infer<typeof reportSettingsSchema>) =>
      request(`${path(orgId)}/report-settings`, {
        method: 'PUT',
        body,
        schema: reportSettingsSchema,
      }),
    onSuccess: (data) => client.setQueryData(keys.org.reportSettings(orgId), data),
  });
}
