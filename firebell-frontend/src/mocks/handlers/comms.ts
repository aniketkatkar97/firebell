import { http, HttpResponse } from 'msw';
import { DateTime } from 'luxon';
import type {
  ComponentStatus,
  Postmortem,
  PublicStatus,
  PublicUpdatePhase,
  StatusPage,
} from '@/api/types';
import { roleAtLeast } from '@/api/types';
import { db, userRef, type OrgData, type StoredStatusPage } from '../db';
import { componentStatus, newId, nowIso, worstStatus } from '../engine';
import type { Ctx } from '../http';
import { audit, fail, invalid, notFound, paginate, route } from './shared';

const base = '/v1/orgs/:orgId';

const pageOut = (o: OrgData, { subscribers: _s, ...p }: StoredStatusPage): StatusPage => ({
  ...p,
  components: p.components.map((c) => ({ ...c, status: componentStatus(o, c) })),
});

function findPublic(slug: string | undefined) {
  for (const o of Object.values(db.orgs)) {
    const page = o.statusPages.find((p) => p.slug === slug);
    if (page) return { o, page };
  }
  throw notFound();
}

function publicStatus(o: OrgData, page: StoredStatusPage): PublicStatus {
  const components = page.components.map((c) => ({ name: c.name, status: componentStatus(o, c) }));
  const serviceIds = page.components.flatMap((c) => c.serviceIds);
  const activeIncidents = o.incidents
    .filter((i) => i.status !== 'resolved' && serviceIds.includes(i.service.id))
    .map((i) => ({
      title: i.title,
      startedAt: i.createdAt,
      updates: (o.timelines[i.id] ?? [])
        .filter((e) => e.type === 'status_update.posted')
        .map((e) => ({
          phase: e.data.phase as PublicUpdatePhase,
          message: String(e.data.message ?? ''),
          at: e.at,
        }))
        .reverse(),
    }))
    .filter((i) => i.updates.length > 0);
  return {
    title: page.title,
    overall: worstStatus(components.map((c) => c.status)),
    components,
    activeIncidents,
    updatedAt: nowIso(),
  };
}

/** The contract: postmortem content can be changed by its author or an admin. */
function requireAuthorOrAdmin({ user, role }: Ctx, pm: Postmortem) {
  if (pm.author.id === user.id || roleAtLeast(role, 'admin')) return;
  throw fail(
    403,
    'forbidden',
    "You don't have permission to do this",
    'Only the author or an admin can change this postmortem.',
  );
}

const uploadBytes = new Map<string, { blob: Blob; type: string }>();

function findPostmortem(o: OrgData, id: string | undefined) {
  const pm = o.postmortems.find((p) => p.id === id);
  if (!pm) throw notFound();
  return pm;
}

export const commsHandlers = [
  route('get', `${base}/status-pages/slug-available`, 'viewer', ({ query }) => ({
    available: !Object.values(db.orgs).some((o) =>
      o.statusPages.some((p) => p.slug === query.get('slug')),
    ),
  })),
  route('get', `${base}/status-pages`, 'viewer', ({ org, query }) =>
    paginate(
      org.statusPages.map((p) => pageOut(org, p)),
      query,
    ),
  ),
  route('post', `${base}/status-pages`, 'admin', (ctx) => {
    const { org, body } = ctx;
    const title = String(body.title ?? '').trim();
    const slug = String(body.slug ?? '');
    const errors = [];
    if (!title) errors.push({ path: ['title'], message: 'Enter a title.' });
    if (!/^[a-z0-9-]{2,40}$/.test(slug))
      errors.push({ path: ['slug'], message: 'Use 2-40 lowercase letters, numbers and dashes.' });
    if (errors.length) throw invalid(errors);
    if (Object.values(db.orgs).some((o) => o.statusPages.some((p) => p.slug === slug))) {
      throw fail(409, 'slug-taken', 'That slug is taken', 'Choose a different slug.');
    }
    const page: StoredStatusPage = {
      id: newId(),
      slug,
      title,
      subscriberCount: 0,
      subscribers: [],
      components: ((body.components ?? []) as { name: string; serviceIds: string[] }[]).map(
        (c) => ({
          ...c,
          status: 'operational' as const,
        }),
      ),
    };
    org.statusPages.push(page);
    audit(ctx, 'status_page.created', { type: 'status_page', id: page.id, label: title });
    return HttpResponse.json(pageOut(org, page), { status: 201 });
  }),
  route('get', `${base}/status-pages/:id`, 'viewer', ({ org, params }) => {
    const p = org.statusPages.find((x) => x.id === params.id);
    if (!p) throw notFound();
    return pageOut(org, p);
  }),
  route('patch', `${base}/status-pages/:id`, 'admin', (ctx) => {
    const { org, params, body } = ctx;
    const p = org.statusPages.find((x) => x.id === params.id);
    if (!p) throw notFound();
    if (typeof body.title === 'string') p.title = body.title;
    if (typeof body.slug === 'string' && body.slug !== p.slug) {
      if (!/^[a-z0-9-]{2,40}$/.test(body.slug)) {
        throw invalid([
          { path: ['slug'], message: 'Use 2-40 lowercase letters, numbers and dashes.' },
        ]);
      }
      if (Object.values(db.orgs).some((o) => o.statusPages.some((x) => x.slug === body.slug))) {
        throw fail(409, 'slug-taken', 'That slug is taken', 'Choose a different slug.');
      }
      p.slug = body.slug;
    }
    if (Array.isArray(body.components)) {
      const byName = new Map(p.components.map((c) => [c.name, c]));
      p.components = (body.components as { name: string; serviceIds: string[] }[]).map((c) => ({
        ...byName.get(c.name),
        ...c,
        status: 'operational' as const,
      }));
    }
    if (Array.isArray(body.componentOverrides)) {
      const overrides = body.componentOverrides as {
        name: string;
        status: ComponentStatus;
        until: string | null;
      }[];
      p.components.forEach((c) => {
        const o = overrides.find((x) => x.name === c.name);
        if (o) c.override = { status: o.status, until: o.until };
        else delete c.override;
      });
    }
    audit(ctx, 'status_page.updated', { type: 'status_page', id: p.id, label: p.title });
    return pageOut(org, p);
  }),
  route('delete', `${base}/status-pages/:id`, 'admin', (ctx) => {
    ctx.org.statusPages = ctx.org.statusPages.filter((x) => x.id !== ctx.params.id);
    return undefined;
  }),

  route('get', '/v1/public/status/:slug', 'public', ({ params }) => {
    const { o, page } = findPublic(params.slug);
    return publicStatus(o, page);
  }),
  route('get', '/v1/public/status/:slug/uptime', 'public', ({ params }) => {
    const { o, page } = findPublic(params.slug);
    const stored = o.uptime[page.id] ?? {};
    return {
      components: page.components.map((c) => ({
        name: c.name,
        days:
          stored[c.name] ??
          Array.from({ length: 90 }, (_, i) => ({
            date: DateTime.utc()
              .minus({ days: 89 - i })
              .toISODate()!,
            uptimePct: 100,
            worst: 'operational',
          })),
      })),
    };
  }),
  route('post', '/v1/public/status/:slug/subscribe', 'public', ({ params, body }) => {
    const { page } = findPublic(params.slug);
    const email = String(body.email ?? '');
    if (!/^\S+@\S+\.\S+$/.test(email))
      throw invalid([{ path: ['email'], message: 'Enter a valid email.' }]);
    page.subscribers.push(email);
    return new HttpResponse(null, { status: 202 });
  }),
  route('post', '/v1/public/subscriptions/confirm', 'public', ({ body }) => {
    if (body.token === 'expired')
      throw fail(
        400,
        'invalid-token',
        'This link has expired',
        'Subscribe again to get a new link.',
      );
    return undefined;
  }),
  route('post', '/v1/public/subscriptions/unsubscribe', 'public', ({ body }) => {
    if (body.token === 'expired') throw fail(400, 'invalid-token', 'This link has expired');
    return undefined;
  }),

  route('get', `${base}/postmortems`, 'viewer', ({ org, query }) => {
    const status = query.get('status');
    const overdue = query.get('overdue') === 'true';
    const now = nowIso();
    const rows = org.postmortems
      .filter((p) => !status || p.status === status)
      .filter((p) => !overdue || (p.status !== 'published' && !!p.dueAt && p.dueAt < now))
      .sort((a, b) => b.incident.number - a.incident.number);
    return paginate(rows, query);
  }),
  route('get', `${base}/postmortems/:id`, 'viewer', ({ org, params }) =>
    findPostmortem(org, params.id),
  ),
  route('patch', `${base}/postmortems/:id`, 'responder', (ctx) => {
    const { org, params, body, request } = ctx;
    const pm = findPostmortem(org, params.id);
    requireAuthorOrAdmin(ctx, pm);
    if (pm.status === 'published') {
      throw fail(
        409,
        'published',
        'This postmortem is published',
        'Published postmortems are read-only, except action items.',
      );
    }
    const ifMatch = request.headers.get('If-Match');
    if (ifMatch && ifMatch !== pm.updatedAt) {
      throw fail(
        412,
        'version-conflict',
        'Someone else edited this postmortem',
        'Reload to get their changes.',
      );
    }
    for (const key of ['summary', 'impact', 'rootCause', 'wentWell', 'wentPoorly'] as const) {
      if (typeof body[key] === 'string') pm[key] = body[key];
    }
    if (Array.isArray(body.timeline)) pm.timeline = body.timeline as typeof pm.timeline;
    pm.updatedAt = nowIso();
    return pm;
  }),
  route('post', `${base}/postmortems/:id/submit`, 'responder', (ctx) => {
    const pm = findPostmortem(ctx.org, ctx.params.id);
    requireAuthorOrAdmin(ctx, pm);
    if (pm.status !== 'draft')
      throw fail(409, 'invalid-transition', 'Only a draft can be submitted');
    pm.status = 'in_review';
    pm.updatedAt = nowIso();
    return pm;
  }),
  route('post', `${base}/postmortems/:id/publish`, 'admin', (ctx) => {
    const pm = findPostmortem(ctx.org, ctx.params.id);
    if (pm.status === 'published') throw fail(409, 'published', 'Already published');
    pm.status = 'published';
    pm.updatedAt = nowIso();
    audit(ctx, 'postmortem.published', {
      type: 'postmortem',
      id: pm.id,
      label: `INC-${pm.incident.number}`,
    });
    return pm;
  }),
  route('post', `${base}/postmortems/:id/action-items`, 'responder', ({ org, params, body }) => {
    const pm = findPostmortem(org, params.id);
    const text = String(body.text ?? '').trim();
    if (!text) throw invalid([{ path: ['text'], message: 'Describe the action item.' }]);
    const item = {
      id: newId(),
      text,
      owner: body.ownerId ? userRef(String(body.ownerId)) : null,
      dueDate: (body.dueDate as string | null) ?? null,
      done: false,
    };
    pm.actionItems.push(item);
    return HttpResponse.json(item, { status: 201 });
  }),
  route(
    'patch',
    `${base}/postmortems/:id/action-items/:itemId`,
    'responder',
    ({ org, params, body }) => {
      const pm = findPostmortem(org, params.id);
      const item = pm.actionItems.find((x) => x.id === params.itemId);
      if (!item) throw notFound();
      if (typeof body.text === 'string') item.text = body.text;
      if (body.ownerId !== undefined)
        item.owner = body.ownerId ? userRef(String(body.ownerId)) : null;
      if (body.dueDate !== undefined) item.dueDate = body.dueDate as string | null;
      if (typeof body.done === 'boolean') item.done = body.done;
      return item;
    },
  ),
  route(
    'delete',
    `${base}/postmortems/:id/action-items/:itemId`,
    'responder',
    ({ org, params }) => {
      const pm = findPostmortem(org, params.id);
      pm.actionItems = pm.actionItems.filter((x) => x.id !== params.itemId);
    },
  ),

  route('post', `${base}/uploads/presign`, 'responder', ({ org, body }) => {
    const size = Number(body.size ?? 0);
    const contentType = String(body.contentType ?? '');
    if (!contentType.startsWith('image/'))
      throw invalid([{ path: ['contentType'], message: 'Only images can be attached.' }]);
    if (size > 10 * 1024 * 1024)
      throw invalid([{ path: ['size'], message: 'Images can be at most 10 MB.' }]);
    const uploadId = newId();
    org.uploads[uploadId] = {
      postmortemId: String(body.postmortemId),
      fileName: String(body.fileName),
      contentType,
      size,
      complete: false,
    };
    return {
      uploadId,
      url: `/__mock-uploads/${uploadId}`,
      method: 'PUT' as const,
      headers: { 'Content-Type': contentType },
      expiresAt: DateTime.utc().plus({ minutes: 10 }).toISO(),
    };
  }),
  route('post', `${base}/uploads/:uploadId/complete`, 'responder', ({ org, params }) => {
    const upload = org.uploads[params.uploadId!];
    if (!upload) throw notFound();
    upload.complete = true;
    const pm = findPostmortem(org, upload.postmortemId);
    const attachment = {
      id: params.uploadId!,
      fileName: upload.fileName,
      contentType: upload.contentType,
      size: upload.size,
    };
    pm.attachments.push(attachment);
    return attachment;
  }),
  route('get', `${base}/uploads/:uploadId/url`, 'viewer', ({ org, params }) => {
    if (!org.uploads[params.uploadId!]) throw notFound();
    return {
      url: `/__mock-uploads/${params.uploadId}`,
      expiresAt: DateTime.utc().plus({ minutes: 5 }).toISO(),
    };
  }),
  http.put('/__mock-uploads/:id', async ({ request, params }) => {
    const blob = await request.blob();
    uploadBytes.set(String(params.id), {
      blob,
      type: request.headers.get('Content-Type') ?? blob.type,
    });
    return new HttpResponse(null, { status: 200 });
  }),
  http.get('/__mock-uploads/:id', ({ params }) => {
    const stored = uploadBytes.get(String(params.id));
    if (!stored) return new HttpResponse(null, { status: 404 });
    return new HttpResponse(stored.blob, { headers: { 'Content-Type': stored.type } });
  }),
];
