import { DateTime } from 'luxon';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as s from '@/api/schemas';
import { scheduleShifts, onCallAt } from './scheduleEngine';
import { seed } from './seed';

const db = seed();
const orgs = Object.values(db.orgs);
const acme = orgs.find((o) => o.org.slug === 'acme')!;

describe('seed matches the contract', () => {
  const cases: [string, z.ZodType, unknown][] = [
    ['incidents', z.array(s.incidentSchema), acme.incidents],
    ['timelines', z.array(s.timelineEventSchema), Object.values(acme.timelines).flat()],
    ['deliveries', z.array(s.deliverySchema), Object.values(acme.deliveries).flat()],
    ['alerts', z.array(s.alertSchema), acme.alerts],
    ['policies', z.array(s.escalationPolicySchema), acme.policies],
    ['schedules', z.array(s.scheduleSchema), acme.schedules],
    ['postmortems', z.array(s.postmortemSchema), acme.postmortems],
    ['webhooks', z.array(s.webhookEndpointSchema), acme.webhooks],
    ['audit', z.array(s.auditEntrySchema), acme.audit],
    ['org', s.orgSchema, acme.org],
  ];
  it.each(cases)('%s', (_name, schema, value) => {
    const result = schema.safeParse(value);
    expect(result.error?.issues.slice(0, 3)).toBeUndefined();
  });
});

describe('seed content', () => {
  it('has the two orgs and the required people', () => {
    expect(orgs.map((o) => o.org.name)).toEqual(['Acme', 'Globex']);
    expect(db.users.map((u) => u.name)).toEqual(
      expect.arrayContaining([
        'Priya Nair',
        'Arjun Mehta',
        'Rohan Kulkarni',
        'Kavya Shah',
        'Meera Iyer',
      ]),
    );
  });
  it('has about 60 incidents across 90 days in all states', () => {
    expect(acme.incidents.length).toBeGreaterThanOrEqual(60);
    expect(new Set(acme.incidents.map((i) => i.status)).size).toBe(3);
    const oldest = DateTime.fromISO(acme.incidents.at(-1)!.createdAt);
    expect(DateTime.utc().diff(oldest, 'days').days).toBeGreaterThan(80);
  });
  it('is deterministic', () => {
    expect(seed().users[0]!.id).toBe(db.users[0]!.id);
    expect(seed().orgs[acme.org.id]!.incidents[10]!.title).toBe(acme.incidents[10]!.title);
  });
  it('starts with Priya on call on Payments primary', () => {
    const primary = acme.schedules.find((x) => x.name === 'Payments primary')!;
    expect(onCallAt(primary, DateTime.utc()).now.user?.name).toBe('Priya Nair');
  });
});

describe('schedule engine', () => {
  const participants = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];
  const schedule = {
    id: 's',
    name: 'NY',
    timeZone: 'America/New_York',
    overrides: [],
    layers: [
      {
        name: 'L',
        start: '2026-02-02T14:00:00Z',
        rotation: 'daily' as const,
        handoffTime: '09:00',
        participants,
      },
    ],
  };

  it('keeps wall-clock handoffs across the spring DST change', () => {
    const { final } = scheduleShifts(schedule, '2026-03-07T00:00:00Z', '2026-03-10T00:00:00Z');
    const starts = final.map((f) =>
      DateTime.fromISO(f.start, { zone: 'America/New_York' }).toFormat('MM-dd HH:mm'),
    );
    expect(starts.slice(1, 4)).toEqual(['03-07 09:00', '03-08 09:00', '03-09 09:00']);
    // 2026-03-08 is 23 hours long, so the shift across it is too.
    const across = final.find((f) => f.start.startsWith('2026-03-07T14'))!;
    expect(DateTime.fromISO(across.end).diff(DateTime.fromISO(across.start), 'hours').hours).toBe(
      23,
    );
  });

  it('gives the autumn change a 25-hour shift', () => {
    const { final } = scheduleShifts(schedule, '2026-10-31T00:00:00Z', '2026-11-03T00:00:00Z');
    const across = final.find((f) => f.start.startsWith('2026-10-31T13'))!;
    expect(DateTime.fromISO(across.end).diff(DateTime.fromISO(across.start), 'hours').hours).toBe(
      25,
    );
  });

  it('lets an override beat the rotation, and merges back after it', () => {
    const { final, overrides } = scheduleShifts(
      {
        ...schedule,
        overrides: [
          {
            id: 'o',
            user: { id: 'c', name: 'C' },
            start: '2026-06-10T15:00:00.000Z',
            end: '2026-06-10T16:00:00.000Z',
            createdBy: participants[0]!,
          },
        ],
      },
      '2026-06-10T14:00:00Z',
      '2026-06-10T17:00:00Z',
    );
    expect(overrides).toHaveLength(1);
    expect(final.map((f) => f.user.name)).toHaveLength(3);
    expect(final[1]!.user.name).toBe('C');
    expect(final[1]!.source).toBe('override');
    expect(final[0]!.user.id).toBe(final[2]!.user.id);
  });
});
