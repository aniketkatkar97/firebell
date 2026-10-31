import { DateTime } from 'luxon';

/**
 * The timeline's axis is elapsed time, not wall-clock time: every hour has the same width, so a
 * 23 h day is narrower and a 25 h day is wider, and a bar's width always matches its real length.
 * All positions are fractions of the whole range (0 to 1); the component turns them into percents.
 */

export type TimelineDay = {
  /** yyyy-LL-dd in the display zone. */
  date: string;
  startMs: number;
  endMs: number;
  /** Elapsed hours: 24, or 23 / 25 on a DST change. */
  hours: number;
  left: number;
  width: number;
  weekday: string;
  dayOfMonth: number;
  month: string;
  isWeekend: boolean;
};

export type TimelineRange = {
  zone: string;
  startMs: number;
  endMs: number;
  days: TimelineDay[];
};

const HOUR_MS = 3_600_000;

export function buildRange(startDate: string, dayCount: number, zone: string): TimelineRange {
  const first = DateTime.fromISO(startDate, { zone }).startOf('day');
  const boundaries = Array.from({ length: dayCount + 1 }, (_, i) =>
    first.plus({ days: i }).startOf('day'),
  );
  const startMs = boundaries[0]!.toMillis();
  const endMs = boundaries[dayCount]!.toMillis();
  const span = endMs - startMs;
  const days = boundaries.slice(0, dayCount).map((day, i): TimelineDay => {
    const dayStart = day.toMillis();
    const dayEnd = boundaries[i + 1]!.toMillis();
    return {
      date: day.toFormat('yyyy-LL-dd'),
      startMs: dayStart,
      endMs: dayEnd,
      hours: (dayEnd - dayStart) / HOUR_MS,
      left: (dayStart - startMs) / span,
      width: (dayEnd - dayStart) / span,
      weekday: day.toFormat('ccc'),
      dayOfMonth: day.day,
      month: day.toFormat('LLL'),
      isWeekend: day.weekday >= 6,
    };
  });
  return { zone, startMs, endMs, days };
}

/** Fraction of the range at an instant. Not clamped: outside the range is below 0 or above 1. */
export function positionAt(range: TimelineRange, ms: number): number {
  return (ms - range.startMs) / (range.endMs - range.startMs);
}

export function timeAtPosition(range: TimelineRange, fraction: number): number {
  const clamped = Math.min(1, Math.max(0, fraction));
  return range.startMs + clamped * (range.endMs - range.startMs);
}

/** A bar clipped to the range, or null when it's entirely outside. */
export function barPosition(
  range: TimelineRange,
  startIso: string,
  endIso: string,
): { left: number; width: number } | null {
  const start = DateTime.fromISO(startIso).toMillis();
  const end = DateTime.fromISO(endIso).toMillis();
  if (end <= range.startMs || start >= range.endMs || end <= start) return null;
  const left = positionAt(range, Math.max(start, range.startMs));
  const right = positionAt(range, Math.min(end, range.endMs));
  return { left, width: right - left };
}

export type HourTick = { ms: number; left: number; label: string };

/**
 * A tick for every wall-clock hour divisible by `stepHours`. The skipped hour has no tick on a
 * 23 h day, and the repeated hour has two on a 25 h day.
 */
export function hourTicks(range: TimelineRange, stepHours: number): HourTick[] {
  const ticks: HourTick[] = [];
  for (let ms = range.startMs; ms < range.endMs; ms += HOUR_MS) {
    const dt = DateTime.fromMillis(ms, { zone: range.zone });
    if (dt.minute === 0 && dt.hour % stepHours === 0) {
      ticks.push({ ms, left: positionAt(range, ms), label: dt.toFormat('HH:mm') });
    }
  }
  return ticks;
}

/** Rounds to the nearest `minutes` on the display zone's wall clock. */
export function snapToMinutes(ms: number, zone: string, minutes: number): number {
  const dt = DateTime.fromMillis(ms, { zone });
  const hour = dt.startOf('hour').toMillis();
  const step = minutes * 60_000;
  return hour + Math.round((ms - hour) / step) * step;
}

/** Stretches of the range with nobody on call. `shifts` need not be sorted. */
export function coverageGaps(
  range: TimelineRange,
  shifts: { start: string; end: string }[],
): { startMs: number; endMs: number }[] {
  const sorted = shifts
    .map((s) => ({
      start: DateTime.fromISO(s.start).toMillis(),
      end: DateTime.fromISO(s.end).toMillis(),
    }))
    .sort((a, b) => a.start - b.start);
  const gaps: { startMs: number; endMs: number }[] = [];
  let cursor = range.startMs;
  for (const s of sorted) {
    if (s.start > cursor) gaps.push({ startMs: cursor, endMs: Math.min(s.start, range.endMs) });
    cursor = Math.max(cursor, s.end);
    if (cursor >= range.endMs) break;
  }
  if (cursor < range.endMs) gaps.push({ startMs: cursor, endMs: range.endMs });
  return gaps.filter((g) => g.endMs > g.startMs);
}

/** How much of the name a bar this wide can show. */
export function barLabelKind(widthPx: number): 'full' | 'initials' | 'none' {
  if (widthPx >= 68) return 'full';
  if (widthPx >= 28) return 'initials';
  return 'none';
}

/** "Oct 31 – Nov 13, 2026", or "Oct 31, 2026" for a single day. */
export function rangeLabel(range: TimelineRange): string {
  const first = DateTime.fromMillis(range.startMs, { zone: range.zone });
  const last = DateTime.fromMillis(range.endMs - 1, { zone: range.zone });
  if (first.hasSame(last, 'day')) return first.toFormat('LLL d, yyyy');
  if (first.hasSame(last, 'year')) {
    return `${first.toFormat('LLL d')} – ${last.toFormat('LLL d, yyyy')}`;
  }
  return `${first.toFormat('LLL d, yyyy')} – ${last.toFormat('LLL d, yyyy')}`;
}

/** Today's date in `zone`, as yyyy-LL-dd. */
export function todayIn(zone: string, nowMs = Date.now()): string {
  return DateTime.fromMillis(nowMs, { zone }).toFormat('yyyy-LL-dd');
}

export function shiftDate(date: string, days: number, zone: string): string {
  return DateTime.fromISO(date, { zone }).plus({ days }).toFormat('yyyy-LL-dd');
}
