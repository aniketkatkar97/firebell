import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatFullTimestamp,
  formatTime,
  formatTimeSeconds,
  localInputToIso,
} from './time';

describe('zone abbreviations', () => {
  const iso = '2026-10-13T20:44:07.000Z';
  it('names India as IST, not GMT+5:30', () => {
    expect(formatTime(iso, 'Asia/Kolkata')).toBe('02:14 IST');
    expect(formatTimeSeconds(iso, 'Asia/Kolkata')).toBe('02:14:07 IST');
    expect(formatDateTime(iso, 'Asia/Kolkata')).toBe('Oct 14, 02:14 IST');
  });
  it('follows DST in New York', () => {
    expect(formatTime('2026-07-01T12:00:00Z', 'America/New_York')).toBe('08:00 EDT');
    expect(formatTime('2026-12-01T12:00:00Z', 'America/New_York')).toBe('07:00 EST');
  });
  it('gives both zones in the full timestamp', () => {
    const { local, utc } = formatFullTimestamp(iso, 'Asia/Kolkata');
    expect(local).toContain('IST');
    expect(utc).toBe('Tue, Oct 13 2026, 20:44:07 UTC');
  });
});

it('converts wall-clock input in a zone to UTC', () => {
  expect(localInputToIso('2026-03-08T09:00', 'America/New_York')).toBe('2026-03-08T13:00:00.000Z');
});
