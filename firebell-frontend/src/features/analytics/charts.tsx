import { DateTime } from 'luxon';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import type { AnalyticsService, AnalyticsVolume, Severity } from '@/api/types';
import { formatDuration, plural } from '@/lib/format';

export const SEVERITIES: Severity[] = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

// The -bg tokens of SEV2 to SEV4 are pale badge backgrounds, so charts use their foregrounds.
export const SEV_COLOUR: Record<Severity, string> = {
  SEV1: 'var(--sev1-bg)',
  SEV2: 'var(--sev2-fg)',
  SEV3: 'var(--sev3-fg)',
  SEV4: 'var(--sev4-fg)',
};

const axisTick = { fill: 'var(--ink-3)', fontSize: 12, fontFamily: 'var(--font-mono)' };
const tooltipBox = 'rounded-sm border border-line bg-surface px-2.5 py-2 text-xs shadow-pop';

/** Weeks and days are UTC buckets from the API, so they're labelled in UTC. */
export function bucketLabel(bucket: string, interval: 'day' | 'week') {
  const label = DateTime.fromISO(bucket, { zone: 'utc' }).toFormat('LLL d');
  return interval === 'week' ? `Week of ${label}` : label;
}

export function SeverityLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-2">
      {SEVERITIES.map((s) => (
        <li key={s} className="flex items-center gap-1.5">
          <i
            aria-hidden
            className="size-2.5 rounded-[2px]"
            style={{ backgroundColor: SEV_COLOUR[s] }}
          />
          {s}
        </li>
      ))}
    </ul>
  );
}

type SegmentProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: AnalyticsVolume;
};

/**
 * A stack segment with a 2 px surface gap around it. Only the top of the stack is rounded, and
 * which segment that is depends on the row, so a Bar `radius` can't express it.
 */
function StackSegment(severity: Severity) {
  return function Segment({ x = 0, y = 0, width = 0, height = 0, fill, payload }: SegmentProps) {
    if (height <= 0) return null;
    const top = payload && SEVERITIES.findLast((s) => payload[s] > 0) === severity;
    const r = top ? Math.min(4, width / 2, height) : 0;
    return (
      <path
        d={`M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`}
        fill={fill}
        stroke="var(--surface)"
        strokeWidth={2}
      />
    );
  };
}

const SEGMENTS = {
  SEV1: StackSegment('SEV1'),
  SEV2: StackSegment('SEV2'),
  SEV3: StackSegment('SEV3'),
  SEV4: StackSegment('SEV4'),
};

export function VolumeChart({
  data,
  interval,
}: {
  data: AnalyticsVolume[];
  interval: 'day' | 'week';
}) {
  const VolumeTooltip = ({ active, payload }: TooltipContentProps) => {
    const row = payload?.[0]?.payload as AnalyticsVolume | undefined;
    if (!active || !row) return null;
    return (
      <div className={tooltipBox}>
        <p className="mb-1 font-medium text-ink">{bucketLabel(row.bucket, interval)}</p>
        <dl className="grid grid-cols-[auto_auto] gap-x-3">
          {SEVERITIES.map((s) => (
            <div key={s} className="contents">
              <dt className="flex items-center gap-1.5 text-ink-2">
                <i
                  aria-hidden
                  className="size-2 rounded-[2px]"
                  style={{ backgroundColor: SEV_COLOUR[s] }}
                />
                {s}
              </dt>
              <dd className="mono text-right text-ink">{row[s]}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  };

  const busiest = data.reduce<AnalyticsVolume | null>((max, row) => {
    const total = (r: AnalyticsVolume) => r.SEV1 + r.SEV2 + r.SEV3 + r.SEV4;
    return !max || total(row) > total(max) ? row : max;
  }, null);
  const summary = busiest
    ? `Stacked bars of incidents by severity, ${plural(data.length, interval)}. Busiest: ${bucketLabel(busiest.bucket, interval)}, with ${busiest.SEV1 + busiest.SEV2 + busiest.SEV3 + busiest.SEV4} incidents. The table view lists every value.`
    : 'No incidents.';

  return (
    <div role="group" aria-label={summary}>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line-2)" />
          <XAxis
            dataKey="bucket"
            tickFormatter={(b: string) => DateTime.fromISO(b, { zone: 'utc' }).toFormat('LLL d')}
            tick={axisTick}
            stroke="var(--line)"
            tickLine={false}
            minTickGap={16}
          />
          <YAxis
            allowDecimals={false}
            width={28}
            tick={axisTick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={VolumeTooltip}
            cursor={{ fill: 'var(--surface-2)' }}
            isAnimationActive={false}
          />
          {SEVERITIES.map((s) => (
            <Bar
              key={s}
              dataKey={s}
              stackId="severity"
              maxBarSize={24}
              fill={SEV_COLOUR[s]}
              shape={SEGMENTS[s]}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

type Metric = 'mttaSeconds' | 'mttrSeconds';

/**
 * One measure per chart. MTTR is routinely many times MTTA, so sharing an axis would flatten MTTA
 * into nothing. A single series needs no legend: the heading names it.
 */
export function ServiceBars({
  title,
  metric,
  rows,
}: {
  title: string;
  metric: Metric;
  rows: AnalyticsService[];
}) {
  const data = rows
    .filter((r) => r[metric] !== null)
    .map((r) => ({ name: r.service.name, value: r[metric] as number }));

  const BarTooltip = ({ active, payload }: TooltipContentProps) => {
    const row = payload?.[0]?.payload as { name: string; value: number } | undefined;
    if (!active || !row) return null;
    return (
      <div className={tooltipBox}>
        <p className="font-medium text-ink">{row.name}</p>
        <p className="mono text-ink-2">
          {title} {formatDuration(row.value)}
        </p>
      </div>
    );
  };

  return (
    <div
      role="group"
      aria-label={`${title} per service: ${data.map((d) => `${d.name} ${formatDuration(d.value)}`).join(', ')}`}
      className="min-w-0"
    >
      <h3 className="mb-1 text-sm font-medium text-ink-2">{title}</h3>
      {data.length === 0 ? (
        <p className="py-4 text-sm text-ink-3">No {title} data in this period.</p>
      ) : (
        <ResponsiveContainer width="100%" height={data.length * 36 + 8}>
          <BarChart
            layout="vertical"
            data={data}
            margin={{ top: 4, right: 68, bottom: 4, left: 0 }}
          >
            <XAxis type="number" hide domain={[0, 'dataMax']} />
            <YAxis
              type="category"
              dataKey="name"
              width={112}
              tick={{ fill: 'var(--ink-2)', fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <Tooltip
              content={BarTooltip}
              cursor={{ fill: 'var(--surface-2)' }}
              isAnimationActive={false}
            />
            <Bar
              dataKey="value"
              barSize={16}
              fill="var(--ink-2)"
              radius={[0, 4, 4, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="value"
                position="right"
                formatter={(v: unknown) => formatDuration(Number(v))}
                style={{ fill: 'var(--ink-2)', fontSize: 12, fontFamily: 'var(--font-mono)' }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
