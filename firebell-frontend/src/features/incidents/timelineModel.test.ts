import { describe, expect, it } from 'vitest';
import type { TimelineEvent } from '@/api/types';
import { buildTimelineRows } from './timelineModel';

const source = { type: 'source', name: 'Prod Alertmanager' } as const;
const system = { type: 'system' } as const;
const ev = (
  id: string,
  type: TimelineEvent['type'],
  actor: TimelineEvent['actor'],
  data = {},
): TimelineEvent => ({
  id,
  at: `2026-10-13T00:00:0${id}Z`,
  type,
  actor,
  data,
});

describe('buildTimelineRows', () => {
  it('collapses consecutive grouped alerts', () => {
    const rows = buildTimelineRows([
      ev('3', 'alert.grouped', source),
      ev('2', 'alert.grouped', source),
      ev('1', 'incident.triggered', source),
    ]);
    expect(rows.map((r) => r.kind)).toEqual(['grouped', 'event']);
    expect(rows[0]).toMatchObject({ kind: 'grouped', count: 2, source: 'Prod Alertmanager' });
  });

  it("collapses one person's channels into one page, but keeps people apart", () => {
    const rows = buildTimelineRows([
      ev('4', 'notification.sent', system, { userName: 'Arjun', target: 'L2', channel: 'push' }),
      ev('3', 'notification.sent', system, { userName: 'Priya', target: 'L1', channel: 'slack' }),
      ev('2', 'notification.failed', system, { userName: 'Priya', target: 'L1', channel: 'email' }),
      ev('1', 'notification.sent', system, { userName: 'Priya', target: 'L1', channel: 'push' }),
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toMatchObject({ kind: 'paged', userName: 'Priya' });
    expect(rows[1]!.kind === 'paged' && rows[1]!.events).toHaveLength(3);
  });

  it('does not merge across an unrelated event', () => {
    const rows = buildTimelineRows([
      ev('3', 'alert.grouped', source),
      ev('2', 'note.added', system),
      ev('1', 'alert.grouped', source),
    ]);
    expect(rows.map((r) => r.kind)).toEqual(['grouped', 'event', 'grouped']);
  });
});
