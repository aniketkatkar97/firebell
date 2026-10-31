import type { TimelineEvent } from '@/api/types';

export type TimelineRow =
  | { kind: 'event'; key: string; event: TimelineEvent }
  | {
      kind: 'paged';
      key: string;
      at: string;
      userName: string;
      target?: string;
      events: TimelineEvent[];
    }
  | {
      kind: 'grouped';
      key: string;
      at: string;
      source: string;
      fingerprint?: string;
      count: number;
    };

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/**
 * Takes events newest first. Consecutive pages to one person collapse into a single row, and
 * consecutive `alert.grouped` events collapse into "+2 more alerts grouped".
 */
export function buildTimelineRows(events: TimelineEvent[]): TimelineRow[] {
  const rows: TimelineRow[] = [];
  for (const event of events) {
    const last = rows[rows.length - 1];
    if (event.type === 'notification.sent' || event.type === 'notification.failed') {
      const userName = str(event.data.userName) ?? 'someone';
      const target = str(event.data.target);
      if (last?.kind === 'paged' && last.userName === userName && last.target === target) {
        last.events.push(event);
        last.at = event.at;
        continue;
      }
      rows.push({ kind: 'paged', key: event.id, at: event.at, userName, target, events: [event] });
    } else if (event.type === 'alert.grouped') {
      const source = event.actor.type === 'source' ? event.actor.name : 'an integration';
      if (last?.kind === 'grouped' && last.source === source) {
        last.count += 1;
        last.at = event.at;
        continue;
      }
      rows.push({
        kind: 'grouped',
        key: event.id,
        at: event.at,
        source,
        fingerprint: str(event.data.fingerprint),
        count: 1,
      });
    } else {
      rows.push({ kind: 'event', key: event.id, event });
    }
  }
  return rows;
}
