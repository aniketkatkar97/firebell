import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { changeBetween, compareNullable, resolveRange } from './rangeModel';

const NOW = DateTime.utc(2026, 10, 31, 12);
const params = (range: string | null, from: string | null = null, to: string | null = null) => ({
  range,
  from,
  to,
});

describe('resolveRange', () => {
  it('defaults to 30 days, with the previous period directly before it', () => {
    const r = resolveRange(params(null), NOW, 'UTC');
    expect(r.key).toBe('30');
    expect(r.days).toBe(30);
    expect(r.from).toBe('2026-10-01T12:00:00.000Z');
    expect(r.previous.to).toBe(r.from);
    expect(r.previous.from).toBe('2026-09-01T12:00:00.000Z');
  });
  it('reads presets and ignores unknown ranges', () => {
    expect(resolveRange(params('90'), NOW, 'UTC').days).toBe(90);
    expect(resolveRange(params('bogus'), NOW, 'UTC').key).toBe('30');
  });
  it('treats custom bounds as calendar days in the viewer zone', () => {
    const r = resolveRange(params('custom', '2026-10-01', '2026-10-02'), NOW, 'Asia/Kolkata');
    expect(r.key).toBe('custom');
    expect(r.from).toBe('2026-09-30T18:30:00.000Z');
    expect(r.to).toBe('2026-10-02T18:29:59.999Z');
    expect(r.days).toBe(2);
    expect(r.fromDate).toBe('2026-10-01');
    expect(r.toDate).toBe('2026-10-02');
  });
  it('swaps an inverted range, caps at now, and falls back when incomplete', () => {
    const swapped = resolveRange(params('custom', '2026-10-05', '2026-10-01'), NOW, 'UTC');
    expect(swapped.fromDate).toBe('2026-10-01');
    expect(swapped.toDate).toBe('2026-10-05');
    expect(resolveRange(params('custom', '2026-10-30', '2026-12-30'), NOW, 'UTC').to).toBe(
      NOW.toISO(),
    );
    expect(resolveRange(params('custom', 'nope', null), NOW, 'UTC').key).toBe('30');
  });
});

describe('changeBetween', () => {
  it('words the change, with tone from which direction is good', () => {
    expect(changeBetween(12, 10, { goodWhen: 'down' })).toEqual({
      text: 'Up 20%',
      tone: 'bad',
      direction: 'up',
    });
    expect(changeBetween(8, 10, { goodWhen: 'down' }).tone).toBe('good');
    expect(changeBetween(90, 85.5, { goodWhen: 'up', unit: 'points' }).text).toBe('Up 4.5 pts');
  });
  it('handles missing, zero and flat', () => {
    expect(changeBetween(1, null, { goodWhen: 'down' }).text).toBe('No earlier data');
    expect(changeBetween(null, 1, { goodWhen: 'down' }).text).toBe('No earlier data');
    expect(changeBetween(3, 0, { goodWhen: 'down' }).text).toBe('Up from 0');
    expect(changeBetween(0, 0, { goodWhen: 'down' }).text).toBe('No change');
    expect(changeBetween(100, 100, { goodWhen: 'down' }).direction).toBe('flat');
  });
});

describe('compareNullable', () => {
  it('sorts nulls last in both directions', () => {
    const values = [2, null, 1];
    expect([...values].sort((a, b) => compareNullable(a, b, 'asc'))).toEqual([1, 2, null]);
    expect([...values].sort((a, b) => compareNullable(a, b, 'desc'))).toEqual([2, 1, null]);
  });
});
