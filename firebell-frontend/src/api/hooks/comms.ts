// Status pages, public status, postmortems and uploads.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { request, uploadToPresignedUrl } from '../client';
import { keys } from '../keys';
import {
  pageSchema,
  postmortemSchema,
  presignSchema,
  publicStatusSchema,
  statusPageSchema,
  timelineEventSchema,
  uploadUrlSchema,
  uptimeSchema,
} from '../schemas';
import type { ComponentStatus, Postmortem, TimelineEvent } from '../types';
import { useOrgId } from './orgs';

const base = (orgId: string) => `/v1/orgs/${orgId}`;

export type StatusPageInput = {
  slug?: string;
  title?: string;
  components?: { name: string; serviceIds: string[] }[];
  componentOverrides?: { name: string; status: ComponentStatus; until: string | null }[];
};

export function useStatusPages() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.statusPages.all(orgId),
    enabled: !!orgId,
    queryFn: () =>
      request(`${base(orgId)}/status-pages`, {
        query: { limit: 100 },
        schema: pageSchema(statusPageSchema),
      }),
    select: (r) => r.data,
  });
}

export function useStatusPage(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.statusPages.detail(orgId, id),
    queryFn: () => request(`${base(orgId)}/status-pages/${id}`, { schema: statusPageSchema }),
  });
}

export function useCreateStatusPage() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Required<Pick<StatusPageInput, 'slug' | 'title' | 'components'>>) =>
      request(`${base(orgId)}/status-pages`, { method: 'POST', body, schema: statusPageSchema }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.statusPages.all(orgId) }),
  });
}

export function useUpdateStatusPage(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: StatusPageInput) =>
      request(`${base(orgId)}/status-pages/${id}`, {
        method: 'PATCH',
        body,
        schema: statusPageSchema,
      }),
    onSuccess: (page) => {
      client.setQueryData(keys.statusPages.detail(orgId, id), page);
      void client.invalidateQueries({ queryKey: keys.statusPages.all(orgId), exact: true });
      void client.invalidateQueries({ queryKey: keys.public.status(page.slug) });
      void client.invalidateQueries({ queryKey: keys.public.uptime(page.slug) });
    },
  });
}

export function useDeleteStatusPage() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`${base(orgId)}/status-pages/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.statusPages.all(orgId) }),
  });
}

/** Not in the contract; see docs/contract-drift.md. */
export function checkStatusPageSlug(orgId: string, slug: string) {
  return request(`${base(orgId)}/status-pages/slug-available`, {
    query: { slug },
    schema: z.object({ available: z.boolean() }),
  });
}

/** Public page: no auth socket, so it polls every 30 s. */
export function usePublicStatus(slug: string) {
  return useQuery({
    queryKey: keys.public.status(slug),
    queryFn: () =>
      request(`/v1/public/status/${slug}`, { schema: publicStatusSchema, anonymous: true }),
    refetchInterval: 30_000,
  });
}

export function usePublicUptime(slug: string) {
  return useQuery({
    queryKey: keys.public.uptime(slug),
    queryFn: () =>
      request(`/v1/public/status/${slug}/uptime`, { schema: uptimeSchema, anonymous: true }),
    refetchInterval: 30_000,
  });
}

export function useSubscribe(slug: string) {
  return useMutation({
    mutationFn: (email: string) =>
      request(`/v1/public/status/${slug}/subscribe`, {
        method: 'POST',
        body: { email },
        anonymous: true,
      }),
  });
}

export function useConfirmSubscription() {
  return useMutation({
    mutationFn: (token: string) =>
      request('/v1/public/subscriptions/confirm', {
        method: 'POST',
        body: { token },
        anonymous: true,
      }),
  });
}

export function useUnsubscribe() {
  return useMutation({
    mutationFn: (token: string) =>
      request('/v1/public/subscriptions/unsubscribe', {
        method: 'POST',
        body: { token },
        anonymous: true,
      }),
  });
}

export function usePostmortems(filters: { status?: string; overdue?: boolean }) {
  const orgId = useOrgId();
  return useInfiniteQuery({
    queryKey: keys.postmortems.list(orgId, filters),
    enabled: !!orgId,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      request(`${base(orgId)}/postmortems`, {
        query: {
          status: filters.status,
          overdue: filters.overdue || undefined,
          limit: 25,
          cursor: pageParam,
        },
        schema: pageSchema(postmortemSchema),
      }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

/** Sidebar badge. */
export function useOverduePostmortemCount() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.postmortems.list(orgId, { overdue: true, count: true }),
    enabled: !!orgId,
    queryFn: () =>
      request(`${base(orgId)}/postmortems`, {
        query: { overdue: true, limit: 100 },
        schema: pageSchema(postmortemSchema),
      }),
    select: (r) => r.data.length,
  });
}

export function usePostmortem(id: string) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: keys.postmortems.detail(orgId, id),
    queryFn: () => request(`${base(orgId)}/postmortems/${id}`, { schema: postmortemSchema }),
  });
}

export function useCreatePostmortem() {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (incidentId: string) =>
      request(`${base(orgId)}/incidents/${incidentId}/postmortem`, {
        method: 'POST',
        schema: postmortemSchema,
      }),
    onSuccess: (pm, incidentId) => {
      client.setQueryData(keys.postmortems.detail(orgId, pm.id), pm);
      void client.invalidateQueries({ queryKey: keys.postmortems.all(orgId) });
      void client.invalidateQueries({ queryKey: keys.incidents.detail(orgId, incidentId) });
    },
  });
}

export type PostmortemPatch = Partial<
  Pick<Postmortem, 'summary' | 'impact' | 'rootCause' | 'timeline' | 'wentWell' | 'wentPoorly'>
>;

export function useUpdatePostmortem(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    // `ifMatch` is the `updatedAt` this edit is based on; see docs/contract-drift.md.
    mutationFn: ({ ifMatch, ...body }: PostmortemPatch & { ifMatch?: string }) =>
      request(`${base(orgId)}/postmortems/${id}`, {
        method: 'PATCH',
        body,
        headers: ifMatch ? { 'If-Match': ifMatch } : undefined,
        schema: postmortemSchema,
      }),
    onSuccess: (pm) => client.setQueryData(keys.postmortems.detail(orgId, id), pm),
  });
}

/** Every page of an incident's timeline, oldest first, for "Import from incident timeline". */
export async function fetchIncidentTimeline(orgId: string, incidentId: string) {
  const events: TimelineEvent[] = [];
  let cursor: string | undefined;
  do {
    const page = await request(`${base(orgId)}/incidents/${incidentId}/timeline`, {
      query: { limit: 100, cursor },
      schema: pageSchema(timelineEventSchema),
    });
    events.push(...page.data);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return events.sort((a, b) => a.at.localeCompare(b.at));
}

/** A download URL for an attachment already on the postmortem. */
export function fetchUploadUrl(orgId: string, uploadId: string) {
  return request(`${base(orgId)}/uploads/${uploadId}/url`, { schema: uploadUrlSchema });
}

function usePostmortemWorkflow(id: string, step: 'submit' | 'publish') {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () =>
      request(`${base(orgId)}/postmortems/${id}/${step}`, {
        method: 'POST',
        schema: postmortemSchema,
      }),
    onSuccess: (pm) => {
      client.setQueryData(keys.postmortems.detail(orgId, id), pm);
      void client.invalidateQueries({ queryKey: keys.postmortems.all(orgId) });
    },
  });
}
export const useSubmitPostmortem = (id: string) => usePostmortemWorkflow(id, 'submit');
export const usePublishPostmortem = (id: string) => usePostmortemWorkflow(id, 'publish');

export function useAddActionItem(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { text: string; ownerId?: string | null; dueDate?: string | null }) =>
      request(`${base(orgId)}/postmortems/${id}/action-items`, {
        method: 'POST',
        body,
        schema: z.unknown(),
      }),
    // The list shows done/total, so refresh it as well as the detail.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.postmortems.all(orgId) }),
  });
}

export function useUpdateActionItem(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      itemId,
      ...body
    }: {
      itemId: string;
      text?: string;
      ownerId?: string | null;
      dueDate?: string | null;
      done?: boolean;
    }) =>
      request(`${base(orgId)}/postmortems/${id}/action-items/${itemId}`, {
        method: 'PATCH',
        body,
        schema: z.unknown(),
      }),
    // The list shows done/total, so refresh it as well as the detail.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.postmortems.all(orgId) }),
  });
}

export function useDeleteActionItem(id: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      request(`${base(orgId)}/postmortems/${id}/action-items/${itemId}`, { method: 'DELETE' }),
    // The list shows done/total, so refresh it as well as the detail.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.postmortems.all(orgId) }),
  });
}

/** Presign, PUT directly to storage with progress, complete. Returns a Markdown-ready URL. */
export function useUploadAttachment(postmortemId: string) {
  const orgId = useOrgId();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      onProgress,
    }: {
      file: File;
      onProgress?: (fraction: number) => void;
    }) => {
      const presign = await request(`${base(orgId)}/uploads/presign`, {
        method: 'POST',
        body: {
          purpose: 'postmortem',
          postmortemId,
          fileName: file.name,
          contentType: file.type,
          size: file.size,
        },
        schema: presignSchema,
      });
      await uploadToPresignedUrl({
        url: presign.url,
        method: presign.method,
        headers: presign.headers,
        file,
        onProgress,
      });
      await request(`${base(orgId)}/uploads/${presign.uploadId}/complete`, { method: 'POST' });
      const { url } = await request(`${base(orgId)}/uploads/${presign.uploadId}/url`, {
        schema: uploadUrlSchema,
      });
      return { url, uploadId: presign.uploadId };
    },
    onSuccess: () =>
      client.invalidateQueries({ queryKey: keys.postmortems.detail(orgId, postmortemId) }),
  });
}
