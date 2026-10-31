import { DateTime } from 'luxon';
import type { ComponentStatus, Uptime } from '@/api/types';

export type UptimeDay = Uptime['components'][number]['days'][number];

const RANK: ComponentStatus[] = [
  'operational',
  'maintenance',
  'degraded',
  'partial_outage',
  'major_outage',
];

export function worstOf(statuses: ComponentStatus[]): ComponentStatus {
  return statuses.reduce<ComponentStatus>(
    (worst, s) => (RANK.indexOf(s) > RANK.indexOf(worst) ? s : worst),
    'operational',
  );
}

/** Mean daily uptime, "99.71". Null when there are no days. */
export function averageUptime(days: UptimeDay[]): string | null {
  if (days.length === 0) return null;
  return (days.reduce((sum, d) => sum + d.uptimePct, 0) / days.length).toFixed(2);
}

/** "Jul 24, 2026". The API sends a calendar date, so no zone conversion applies. */
export function formatDay(date: string): string {
  return DateTime.fromISO(date, { zone: 'utc' }).toFormat('LLL d, yyyy');
}

/** A clean 90 days, for a component that has no history yet (for example in the editor preview). */
export function emptyHistory(today = DateTime.utc()): UptimeDay[] {
  return Array.from({ length: 90 }, (_, i) => ({
    date: today.minus({ days: 89 - i }).toISODate()!,
    uptimePct: 100,
    worst: 'operational' as const,
  }));
}
