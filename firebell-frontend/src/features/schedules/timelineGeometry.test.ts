import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { layerShifts } from '@/mocks/scheduleEngine';
import {
  barLabelKind,
  barPosition,
  buildRange,
  coverageGaps,
  hourTicks,
  positionAt,
  rangeLabel,
  snapToMinutes,
  timeAtPosition,
} from './timelineGeometry';

const NY = 'America/New_York';
const at = (local: string, zone = NY) => DateTime.fromISO(local, { zone }).toMillis();

describe('fall back: America/New_York, Nov 1 2026 has 25 hours', () => {
  const range = buildRange('2026-10-31', 3, NY);
  const total = 24 + 25 + 24;
  const [sat, sun, mon] = range.days;

  it('makes the day 25/24 as wide as its neighbours', () => {
    expect(range.days.map((d) => d.hours)).toEqual([24, 25, 24]);
    expect(sat!.width).toBeCloseTo(24 / total, 10);
    expect(sun!.width).toBeCloseTo(25 / total, 10);
    expect(mon!.width).toBeCloseTo(24 / total, 10);
    expect(sun!.left).toBeCloseTo(24 / total, 10);
    expect(mon!.left).toBeCloseTo(49 / total, 10);
    expect(sat!.width + sun!.width + mon!.width).toBeCloseTo(1, 10);
  });

  it('puts a 09:00 handoff at the right place on each side of the change', () => {
    // Before: 9 elapsed hours into Saturday.
    expect(positionAt(range, at('2026-10-31T09:00'))).toBeCloseTo(9 / total, 10);
    // On the day: 10 elapsed hours, because 01:00 to 02:00 happens twice.
    expect(positionAt(range, at('2026-11-01T09:00'))).toBeCloseTo((24 + 10) / total, 10);
    // After: 9 elapsed hours into Monday.
    expect(positionAt(range, at('2026-11-02T09:00'))).toBeCloseTo((49 + 9) / total, 10);
  });

  it('draws the shift across the change an hour longer than a normal one', () => {
    const across = barPosition(
      range,
      DateTime.fromISO('2026-10-31T09:00', { zone: NY }).toUTC().toISO()!,
      DateTime.fromISO('2026-11-01T09:00', { zone: NY }).toUTC().toISO()!,
    )!;
    const after = barPosition(
      range,
      DateTime.fromISO('2026-11-01T09:00', { zone: NY }).toUTC().toISO()!,
      DateTime.fromISO('2026-11-02T09:00', { zone: NY }).toUTC().toISO()!,
    )!;
    expect(across.width).toBeCloseTo(25 / total, 10);
    expect(after.width).toBeCloseTo(24 / total, 10);
  });

  it('labels the repeated hour twice', () => {
    const labels = hourTicks(buildRange('2026-11-01', 1, NY), 1).map((t) => t.label);
    expect(labels).toHaveLength(25);
    expect(labels.slice(0, 4)).toEqual(['00:00', '01:00', '01:00', '02:00']);
  });

  it('matches the rotations a server keeps at wall-clock time', () => {
    const shifts = layerShifts(
      {
        name: 'Daily',
        start: DateTime.fromISO('2026-10-01T09:00', { zone: NY }).toUTC().toISO()!,
        rotation: 'daily',
        handoffTime: '09:00',
        participants: [{ id: 'a', name: 'A' }],
      },
      NY,
      DateTime.fromISO('2026-10-31T00:00', { zone: NY }),
      DateTime.fromISO('2026-11-03T00:00', { zone: NY }),
    );
    const handoffs = shifts.map((s) => barPosition(range, s.start, s.end)!.left * total);
    expect(handoffs[0]).toBeCloseTo(0, 6); // Clipped: Friday's shift runs into the range.
    expect(handoffs[1]).toBeCloseTo(9, 6);
    expect(handoffs[2]).toBeCloseTo(34, 6);
    expect(handoffs[3]).toBeCloseTo(58, 6);
  });
});

describe('spring forward: America/New_York, Mar 8 2026 has 23 hours', () => {
  const range = buildRange('2026-03-07', 3, NY);
  const total = 24 + 23 + 24;
  const [sat, sun, mon] = range.days;

  it('makes the day 23/24 as wide as its neighbours', () => {
    expect(range.days.map((d) => d.hours)).toEqual([24, 23, 24]);
    expect(sat!.width).toBeCloseTo(24 / total, 10);
    expect(sun!.width).toBeCloseTo(23 / total, 10);
    expect(mon!.left).toBeCloseTo(47 / total, 10);
  });

  it('puts a 09:00 handoff at the right place on each side of the change', () => {
    expect(positionAt(range, at('2026-03-07T09:00'))).toBeCloseTo(9 / total, 10);
    // On the day: only 8 elapsed hours, because 02:00 to 03:00 doesn't exist.
    expect(positionAt(range, at('2026-03-08T09:00'))).toBeCloseTo((24 + 8) / total, 10);
    expect(positionAt(range, at('2026-03-09T09:00'))).toBeCloseTo((47 + 9) / total, 10);
    expect(mon!.left + (9 / 24) * mon!.width).toBeCloseTo((47 + 9) / total, 10);
    expect(sun!.left + (8 / 23) * sun!.width).toBeCloseTo((24 + 8) / total, 10);
  });

  it('has no tick for the skipped hour', () => {
    const labels = hourTicks(buildRange('2026-03-08', 1, NY), 1).map((t) => t.label);
    expect(labels).toHaveLength(23);
    expect(labels.slice(0, 3)).toEqual(['00:00', '01:00', '03:00']);
  });
});

describe('default view', () => {
  it('shows the 25 h day inside the 14 days from Oct 31 2026 in New York', () => {
    const range = buildRange('2026-10-31', 14, NY);
    expect(range.days).toHaveLength(14);
    expect(range.days[1]).toMatchObject({ date: '2026-11-01', hours: 25 });
    expect(range.days.filter((d) => d.hours !== 24)).toHaveLength(1);
    expect(range.days[1]!.width / range.days[0]!.width).toBeCloseTo(25 / 24, 10);
    expect(rangeLabel(range)).toBe('Oct 31 – Nov 13, 2026');
  });

  it('has no special days in a zone without DST', () => {
    const range = buildRange('2026-10-31', 14, 'Asia/Kolkata');
    expect(range.days.every((d) => d.hours === 24)).toBe(true);
    expect(range.days[0]!.startMs).toBe(at('2026-10-31T00:00', 'Asia/Kolkata'));
  });
});

describe('clipping and helpers', () => {
  const range = buildRange('2026-06-01', 2, 'UTC');

  it('clips bars to the range and drops those outside', () => {
    expect(barPosition(range, '2026-05-31T12:00:00Z', '2026-06-01T12:00:00Z')).toEqual({
      left: 0,
      width: 0.25,
    });
    expect(barPosition(range, '2026-06-02T12:00:00Z', '2026-06-04T00:00:00Z')).toEqual({
      left: 0.75,
      width: 0.25,
    });
    expect(barPosition(range, '2026-06-03T00:00:00Z', '2026-06-04T00:00:00Z')).toBeNull();
  });

  it('round-trips a position to a time, and clamps', () => {
    expect(timeAtPosition(range, 0.5)).toBe(at('2026-06-02T00:00', 'UTC'));
    expect(timeAtPosition(range, -1)).toBe(range.startMs);
    expect(timeAtPosition(range, 2)).toBe(range.endMs);
  });

  it('snaps on the wall clock of a half-hour zone', () => {
    const ms = at('2026-06-01T10:13', 'Asia/Kolkata');
    expect(snapToMinutes(ms, 'Asia/Kolkata', 30)).toBe(at('2026-06-01T10:00', 'Asia/Kolkata'));
    const later = at('2026-06-01T10:16', 'Asia/Kolkata');
    expect(snapToMinutes(later, 'Asia/Kolkata', 30)).toBe(at('2026-06-01T10:30', 'Asia/Kolkata'));
  });

  it('finds coverage gaps', () => {
    const shifts = [
      { start: '2026-06-01T06:00:00Z', end: '2026-06-01T12:00:00Z' },
      { start: '2026-06-02T00:00:00Z', end: '2026-06-02T12:00:00Z' },
    ];
    expect(coverageGaps(range, shifts)).toEqual([
      { startMs: at('2026-06-01T00:00', 'UTC'), endMs: at('2026-06-01T06:00', 'UTC') },
      { startMs: at('2026-06-01T12:00', 'UTC'), endMs: at('2026-06-02T00:00', 'UTC') },
      { startMs: at('2026-06-02T12:00', 'UTC'), endMs: at('2026-06-03T00:00', 'UTC') },
    ]);
    expect(coverageGaps(range, [])).toEqual([{ startMs: range.startMs, endMs: range.endMs }]);
  });

  it('labels bars only when they fit', () => {
    expect(barLabelKind(120)).toBe('full');
    expect(barLabelKind(40)).toBe('initials');
    expect(barLabelKind(10)).toBe('none');
  });
});
