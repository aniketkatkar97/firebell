import { DateTime } from 'luxon';

let zoneOverride: string | null = null;

export function browserZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Profile time zone when set, otherwise the browser's. Set from `Me` after login. */
export function setViewerZone(zone: string | null) {
  zoneOverride = zone;
}

export function viewerZone(): string {
  return zoneOverride ?? browserZone();
}

export function toZone(iso: string, zone = viewerZone()): DateTime {
  return DateTime.fromISO(iso, { zone: 'utc' }).setZone(zone);
}

// en-US Intl only abbreviates North American zones, so "Asia/Kolkata" would print "GMT+5:30".
const ZONE_ABBR: Record<string, string | [standard: string, daylight: string]> = {
  'Asia/Kolkata': 'IST',
  'Asia/Calcutta': 'IST',
  'Asia/Singapore': 'SGT',
  'Asia/Tokyo': 'JST',
  'Asia/Dubai': 'GST',
  'Asia/Hong_Kong': 'HKT',
  'Europe/London': ['GMT', 'BST'],
  'Europe/Dublin': ['GMT', 'IST'],
  'Europe/Berlin': ['CET', 'CEST'],
  'Europe/Paris': ['CET', 'CEST'],
  'Europe/Amsterdam': ['CET', 'CEST'],
  'Australia/Sydney': ['AEST', 'AEDT'],
  UTC: 'UTC',
  'Etc/UTC': 'UTC',
};

/** "IST", "EDT", "UTC". Falls back to the offset ("GMT+3") for zones without a common name. */
export function zoneAbbr(dt: DateTime): string {
  const known = ZONE_ABBR[dt.zoneName ?? ''];
  if (typeof known === 'string') return known;
  if (known) return dt.isInDST ? known[1] : known[0];
  return dt.setLocale('en-US').offsetNameShort ?? dt.toFormat('ZZ');
}

/** "02:14 IST" */
export function formatTime(iso: string, zone = viewerZone()): string {
  const dt = toZone(iso, zone);
  return `${dt.toFormat('HH:mm')} ${zoneAbbr(dt)}`;
}

/** "02:14:07 IST" */
export function formatTimeSeconds(iso: string, zone = viewerZone()): string {
  const dt = toZone(iso, zone);
  return `${dt.toFormat('HH:mm:ss')} ${zoneAbbr(dt)}`;
}

/** Timeline clock with no zone: "02:14:07". The zone is shown once on the page. */
export function formatClock(iso: string, zone = viewerZone()): string {
  return toZone(iso, zone).toFormat('HH:mm:ss');
}

/** "Oct 13, 02:31 IST" */
export function formatDateTime(iso: string, zone = viewerZone()): string {
  const dt = toZone(iso, zone);
  return `${dt.toFormat('LLL d, HH:mm')} ${zoneAbbr(dt)}`;
}

/** "Oct 13, 2026" */
export function formatDate(iso: string, zone = viewerZone()): string {
  return toZone(iso, zone).toFormat('LLL d, yyyy');
}

/** "Fri 09:00" */
export function formatWeekdayTime(iso: string, zone = viewerZone()): string {
  return toZone(iso, zone).toFormat('ccc HH:mm');
}

/** Tooltip: full timestamp in the viewer's zone and UTC. */
export function formatFullTimestamp(
  iso: string,
  zone = viewerZone(),
): { local: string; utc: string } {
  const local = toZone(iso, zone);
  const utc = toZone(iso, 'utc');
  return {
    local: `${local.toFormat('ccc, LLL d yyyy, HH:mm:ss')} ${zoneAbbr(local)}`,
    utc: `${utc.toFormat('ccc, LLL d yyyy, HH:mm:ss')} UTC`,
  };
}

export function secondsSince(iso: string, nowMs = Date.now()): number {
  return (nowMs - DateTime.fromISO(iso).toMillis()) / 1000;
}

export function secondsUntil(iso: string, nowMs = Date.now()): number {
  return (DateTime.fromISO(iso).toMillis() - nowMs) / 1000;
}

/** IANA zones for pickers. */
export function allTimeZones(): string[] {
  const fn = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  return fn ? fn('timeZone') : [browserZone(), 'UTC'];
}

/**
 * Zones for a picker. Browsers disagree on canonical names ("Asia/Kolkata" is "Asia/Calcutta" in
 * Chromium's list), so the current value is added if it's missing, or it would show as unset.
 */
export function timeZoneOptions(current?: string): { value: string; label: string }[] {
  const zones = allTimeZones();
  const all = current && !zones.includes(current) ? [current, ...zones] : zones;
  return all.map((zone) => ({ value: zone, label: zone }));
}

/** A wall-clock value from `<input type="datetime-local">` in `zone` to an ISO UTC string. */
export function localInputToIso(value: string, zone: string): string {
  return DateTime.fromISO(value, { zone }).toUTC().toISO() ?? '';
}

/** An ISO string to the `<input type="datetime-local">` format in `zone`. */
export function isoToLocalInput(iso: string, zone: string): string {
  return toZone(iso, zone).toFormat("yyyy-LL-dd'T'HH:mm");
}
