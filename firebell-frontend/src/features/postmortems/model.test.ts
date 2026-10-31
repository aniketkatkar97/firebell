import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import type { TimelineEvent } from '@/api/types';
import { describeEvent, imageMarkdown, insertBlock, mergeImported, overdueLabel } from './model';

const NOW = DateTime.utc(2026, 10, 31, 12);
const due = (iso: string, status: 'draft' | 'published' = 'draft') => ({ status, dueAt: iso });

describe('overdueLabel', () => {
  it('says how late, in the largest whole unit', () => {
    expect(overdueLabel(due('2026-10-29T11:00:00Z'), NOW)).toBe('Overdue by 2 days');
    expect(overdueLabel(due('2026-10-30T11:00:00Z'), NOW)).toBe('Overdue by 1 day');
    expect(overdueLabel(due('2026-10-31T07:00:00Z'), NOW)).toBe('Overdue by 5 hours');
    expect(overdueLabel(due('2026-10-31T11:59:30Z'), NOW)).toBe('Overdue by 1 minute');
  });
  it('is null when on time, undated or published', () => {
    expect(overdueLabel(due('2026-11-01T00:00:00Z'), NOW)).toBeNull();
    expect(overdueLabel({ status: 'draft', dueAt: null }, NOW)).toBeNull();
    expect(overdueLabel(due('2026-10-01T00:00:00Z', 'published'), NOW)).toBeNull();
  });
});

const event = (type: TimelineEvent['type'], at: string, data = {}): TimelineEvent => ({
  id: at,
  at,
  type,
  actor: { type: 'user', id: 'u1', name: 'Priya Nair' },
  data,
});

describe('timeline import', () => {
  it('describes events and drops delivery noise', () => {
    expect(describeEvent(event('incident.acknowledged', 'a'))).toBe('Priya Nair acknowledged');
    expect(describeEvent(event('notification.sent', 'a'))).toBeNull();
    expect(describeEvent(event('alert.grouped', 'a'))).toBeNull();
  });
  it('merges in time order and is idempotent', () => {
    const events = [event('incident.acknowledged', '2026-10-13T02:20:00Z')];
    const once = mergeImported([{ at: '2026-10-13T02:30:00Z', text: 'Mine' }], events);
    expect(once.map((e) => e.text)).toEqual(['Priya Nair acknowledged', 'Mine']);
    expect(mergeImported(once, events)).toEqual(once);
  });
});

describe('image insertion', () => {
  it('puts the image on its own block', () => {
    expect(insertBlock('', 0, 'IMG')).toBe('IMG');
    expect(insertBlock('Before.', 7, 'IMG')).toBe('Before.\n\nIMG');
    expect(insertBlock('One two', 3, 'IMG')).toBe('One\n\nIMG\n\n two');
    expect(insertBlock('One\n\nTwo', 5, 'IMG')).toBe('One\n\nIMG\n\nTwo');
  });
  it('escapes alt text', () => {
    expect(imageMarkdown('a[1].png', '/u')).toBe('![a\\[1\\].png](/u)');
  });
});
