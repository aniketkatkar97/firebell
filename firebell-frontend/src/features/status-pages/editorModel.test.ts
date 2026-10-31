import { describe, expect, it } from 'vitest';
import { worstOf, averageUptime } from '@/features/public-status/statusModel';
import { blankComponent, editorSchema, previewStatus, toPatch } from './editorModel';

const NOW = '2026-10-31T12:00:00.000Z';
const saved = { name: 'Checkout', serviceIds: [], status: 'major_outage' as const };

describe('previewStatus', () => {
  const values = { ...blankComponent(), name: 'Checkout' };
  it('shows an active override', () => {
    const on = { ...values, overrideOn: true, overrideStatus: 'degraded' as const };
    expect(previewStatus(on, saved, 'UTC', NOW)).toBe('degraded');
    expect(previewStatus({ ...on, overrideUntil: '2026-11-01T00:00' }, saved, 'UTC', NOW)).toBe(
      'degraded',
    );
  });
  it('ignores an expired override and falls back to the saved status', () => {
    const on = { ...values, overrideOn: true, overrideUntil: '2026-10-01T00:00' };
    expect(previewStatus(on, saved, 'UTC', NOW)).toBe('major_outage');
  });
  it('assumes operational for a new component or a removed override', () => {
    expect(previewStatus(values, undefined, 'UTC', NOW)).toBe('operational');
    expect(
      previewStatus(
        values,
        { ...saved, override: { status: 'major_outage', until: null } },
        'UTC',
        NOW,
      ),
    ).toBe('operational');
  });
});

describe('editorSchema', () => {
  const base = { title: 'T', slug: 'acme', components: [] };
  it('rejects duplicate component names, ignoring case', () => {
    const result = editorSchema.safeParse({
      ...base,
      components: [
        { ...blankComponent(), name: 'API' },
        { ...blankComponent(), name: 'api' },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['components', 1, 'name']);
  });
  it('rejects bad slugs', () => {
    expect(editorSchema.safeParse({ ...base, slug: 'Has Spaces' }).success).toBe(false);
  });
});

describe('toPatch', () => {
  it('sends overrides only for components that have one, with until in UTC', () => {
    const patch = toPatch(
      {
        title: 'T',
        slug: 'acme',
        components: [
          { ...blankComponent(), name: 'A' },
          {
            ...blankComponent(),
            name: 'B',
            overrideOn: true,
            overrideUntil: '2026-11-01T05:30',
          },
        ],
      },
      'Asia/Kolkata',
    );
    expect(patch.components.map((c) => c.name)).toEqual(['A', 'B']);
    expect(patch.componentOverrides).toEqual([
      { name: 'B', status: 'maintenance', until: '2026-11-01T00:00:00.000Z' },
    ]);
  });
});

describe('status helpers', () => {
  it('ranks statuses', () => {
    expect(worstOf([])).toBe('operational');
    expect(worstOf(['maintenance', 'operational'])).toBe('maintenance');
    expect(worstOf(['partial_outage', 'major_outage', 'degraded'])).toBe('major_outage');
  });
  it('averages uptime to two places', () => {
    const day = (uptimePct: number) => ({ date: 'd', uptimePct, worst: 'operational' as const });
    expect(averageUptime([day(100), day(99)])).toBe('99.50');
    expect(averageUptime([])).toBeNull();
  });
});
