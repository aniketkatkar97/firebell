import type { AuditEntry } from '@/api/types';
import { userRef } from '../db';
import { newId, nowIso } from '../engine';
import type { Ctx } from '../http';

export { fail, invalid, invalidTransition, notFound, paginate, route } from '../http';

export function audit(
  { org, user }: Ctx,
  action: string,
  target: AuditEntry['target'],
  diff: AuditEntry['diff'] = [],
) {
  org.audit.unshift({
    id: newId(),
    at: nowIso(),
    actor: userRef(user.id),
    action,
    target,
    diff,
    ip: '203.0.113.24',
    requestId: `req_${Math.random().toString(36).slice(2, 12)}`,
  });
}
