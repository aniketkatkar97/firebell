import { DateTime } from 'luxon';

export const PRESETS = ['7', '30', '90'] as const;
export type RangeKey = (typeof PRESETS)[number] | 'custom';

export type ResolvedRange = {
  key: RangeKey;
  from: string;
  to: string;
  /** The same length of time, immediately before `from`. */
  previous: { from: string; to: string };
  days: number;
  /** Custom bounds as `yyyy-MM-dd`, for the date inputs. */
  fromDate: string;
  toDate: string;
};

const DEFAULT_DAYS = 30;

/**
 * From the URL's `range`, `from` and `to`. Custom bounds are calendar days in the viewer's zone. An
 * inverted custom range is swapped, and an incomplete one falls back to the default preset.
 */
export function resolveRange(
  params: { range: string | null; from: string | null; to: string | null },
  now: DateTime,
  zone: string,
): ResolvedRange {
  let key: RangeKey = PRESETS.find((p) => p === params.range) ?? '30';
  let start = now.minus({
    days: PRESETS.includes(key as (typeof PRESETS)[number]) ? +key : DEFAULT_DAYS,
  });
  let end = now;

  if (params.range === 'custom' && params.from && params.to) {
    let a = DateTime.fromISO(params.from, { zone });
    let b = DateTime.fromISO(params.to, { zone });
    if (a.isValid && b.isValid) {
      if (a > b) [a, b] = [b, a];
      key = 'custom';
      start = a.startOf('day').toUTC();
      const endOfDay = b.endOf('day').toUTC();
      end = endOfDay < now ? endOfDay : now;
    }
  }

  const span = end.diff(start);
  return {
    key,
    from: start.toISO()!,
    to: end.toISO()!,
    previous: { from: start.minus(span).toISO()!, to: start.toISO()! },
    days: Math.max(1, Math.round(span.as('days'))),
    fromDate: start.setZone(zone).toISODate()!,
    toDate: end.setZone(zone).toISODate()!,
  };
}

export type Tone = 'good' | 'bad' | 'neutral';
export type Change = { text: string; tone: Tone; direction: 'up' | 'down' | 'flat' | 'none' };

/**
 * Words, not just an arrow and a colour. `unit: 'percent'` is relative change ("Up 12%");
 * `unit: 'points'` is an absolute difference for values that are already percentages.
 */
export function changeBetween(
  current: number | null,
  previous: number | null,
  { goodWhen, unit = 'percent' }: { goodWhen: 'up' | 'down'; unit?: 'percent' | 'points' },
): Change {
  if (current === null || previous === null) {
    return { text: 'No earlier data', tone: 'neutral', direction: 'none' };
  }
  const diff = current - previous;
  if (unit === 'percent' && previous === 0) {
    return diff === 0
      ? { text: 'No change', tone: 'neutral', direction: 'flat' }
      : { text: 'Up from 0', tone: goodWhen === 'up' ? 'good' : 'bad', direction: 'up' };
  }
  const size = unit === 'percent' ? Math.abs(diff / previous) * 100 : Math.abs(diff);
  const rounded = unit === 'percent' ? Math.round(size) : Math.round(size * 10) / 10;
  if (rounded === 0) return { text: 'No change', tone: 'neutral', direction: 'flat' };
  const direction = diff > 0 ? 'up' : 'down';
  return {
    text: `${direction === 'up' ? 'Up' : 'Down'} ${rounded}${unit === 'percent' ? '%' : ' pts'}`,
    tone: direction === goodWhen ? 'good' : 'bad',
    direction,
  };
}

export type SortKey = 'name' | 'incidents' | 'mtta' | 'mttr';
export type SortDir = 'asc' | 'desc';

/** Nulls sort last in either direction: a service with no data is never "fastest". */
export function compareNullable(a: number | null, b: number | null, dir: SortDir) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === 'asc' ? a - b : b - a;
}
