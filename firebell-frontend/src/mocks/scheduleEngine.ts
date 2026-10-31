import { DateTime } from 'luxon';
import type { OnCall, Schedule, ScheduleLayer, Shift, ShiftsResponse } from '@/api/types';

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

function atTime(day: DateTime, hhmm: string): DateTime {
  const [hour = 0, minute = 0] = hhmm.split(':').map(Number);
  return day.set({ hour, minute, second: 0, millisecond: 0 });
}

function clipRestrictions(shift: Shift, layer: ScheduleLayer, zone: string): Shift[] {
  if (!layer.restrictions?.length) return [shift];
  const out: Shift[] = [];
  let day = DateTime.fromISO(shift.start, { zone }).startOf('day');
  const end = DateTime.fromISO(shift.end, { zone });
  const start = DateTime.fromISO(shift.start, { zone });
  while (day < end) {
    const name = WEEKDAYS[day.weekday - 1]!;
    for (const r of layer.restrictions) {
      if (!r.days.includes(name)) continue;
      const a = DateTime.max(atTime(day, r.from), start);
      const b = DateTime.min(atTime(day, r.to), end);
      if (a < b) out.push({ ...shift, start: a.toUTC().toISO()!, end: b.toUTC().toISO()! });
    }
    day = day.plus({ days: 1 });
  }
  return out;
}

/** Rotation shifts between `from` and `to`. Handoffs stay at wall-clock time across DST. */
export function layerShifts(
  layer: ScheduleLayer,
  zone: string,
  from: DateTime,
  to: DateTime,
): Shift[] {
  if (layer.participants.length === 0) return [];
  const step = layer.rotation === 'daily' ? { days: 1 } : { weeks: 1 };
  const anchor = atTime(DateTime.fromISO(layer.start, { zone }), layer.handoffTime);
  const out: Shift[] = [];
  let index = Math.max(
    0,
    Math.floor(
      from
        .setZone(zone)
        .diff(anchor, layer.rotation === 'daily' ? 'days' : 'weeks')
        .as(layer.rotation === 'daily' ? 'days' : 'weeks'),
    ) - 1,
  );
  for (;;) {
    const start = anchor.plus(layer.rotation === 'daily' ? { days: index } : { weeks: index });
    const end = start.plus(step);
    if (start >= to) break;
    if (end > from) {
      const user = layer.participants[index % layer.participants.length]!;
      out.push(
        ...clipRestrictions(
          {
            user,
            start: start.toUTC().toISO()!,
            end: end.toUTC().toISO()!,
            source: 'layer',
            layer: layer.name,
          },
          layer,
          zone,
        ),
      );
    }
    index += 1;
  }
  return out;
}

function clipTo(shift: Shift, from: string, to: string): Shift[] {
  return shift.start < to && shift.end > from
    ? [
        {
          ...shift,
          start: shift.start < from ? from : shift.start,
          end: shift.end > to ? to : shift.end,
        },
      ]
    : [];
}

/** Later layers beat earlier ones; overrides beat everything. Adjacent equal shifts merge. */
export function computeFinal(
  layers: Shift[][],
  overrides: Shift[],
  from: string,
  to: string,
): Shift[] {
  const points = new Set([from, to]);
  const all = [...layers, overrides];
  for (const shifts of all) {
    for (const s of shifts) {
      for (const p of [s.start, s.end]) if (p > from && p < to) points.add(p);
    }
  }
  const sorted = [...points].sort();
  const out: Shift[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    let winner: Shift | undefined;
    for (const shifts of all) {
      const hit = shifts.find((s) => s.start <= a && s.end >= b);
      if (hit) winner = hit;
    }
    if (!winner) continue;
    const last = out[out.length - 1];
    if (
      last &&
      last.end === a &&
      last.user.id === winner.user.id &&
      last.source === winner.source
    ) {
      last.end = b;
    } else {
      out.push({ ...winner, start: a, end: b });
    }
  }
  return out;
}

export function scheduleShifts(schedule: Schedule, fromIso: string, toIso: string): ShiftsResponse {
  const from = DateTime.fromISO(fromIso, { zone: 'utc' });
  const to = DateTime.fromISO(toIso, { zone: 'utc' });
  const fromUtc = from.toISO()!;
  const toUtc = to.toISO()!;
  const layers = schedule.layers.map((layer) => ({
    name: layer.name,
    shifts: layerShifts(layer, schedule.timeZone, from, to).flatMap((s) =>
      clipTo(s, fromUtc, toUtc),
    ),
  }));
  const overrides: Shift[] = schedule.overrides
    .map((o): Shift => ({
      user: o.user,
      start: DateTime.fromISO(o.start, { zone: 'utc' }).toISO()!,
      end: DateTime.fromISO(o.end, { zone: 'utc' }).toISO()!,
      source: 'override',
    }))
    .flatMap((s) => clipTo(s, fromUtc, toUtc));
  return {
    layers,
    overrides,
    final: computeFinal(
      layers.map((l) => l.shifts),
      overrides,
      fromUtc,
      toUtc,
    ),
  };
}

function toOnCall(shift: Shift | undefined): OnCall {
  if (!shift) return { user: null, source: 'none' };
  return {
    user: shift.user,
    source: shift.source,
    layer: shift.layer,
    shiftStart: shift.start,
    shiftEnd: shift.end,
  };
}

export function onCallAt(schedule: Schedule, at: DateTime): { now: OnCall; next: OnCall } {
  const final = scheduleShifts(
    schedule,
    at.toUTC().minus({ days: 1 }).toISO()!,
    at.toUTC().plus({ days: 34 }).toISO()!,
  ).final;
  const iso = at.toUTC().toISO()!;
  const nowIdx = final.findIndex((s) => s.start <= iso && s.end > iso);
  const later = final.filter((s) => s.start > iso && s.user.id !== final[nowIdx]?.user.id);
  return { now: toOnCall(final[nowIdx]), next: toOnCall(later[0]) };
}
