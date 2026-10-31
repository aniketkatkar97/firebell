import { ArrowDown, ArrowUp, ChevronsUpDown, Minus } from 'lucide-react';
import { DateTime } from 'luxon';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  useAnalyticsServices,
  useAnalyticsSummary,
  useAnalyticsVolume,
  useNoisyServices,
  useOrgId,
  useTeams,
  type AnalyticsRange,
} from '@/api/hooks';
import type {
  AnalyticsService,
  AnalyticsSummary,
  AnalyticsVolume,
  NoisyService,
} from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { SelectFilterChip } from '@/components/FilterChips';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Segmented } from '@/components/ui/form-controls';
import { Input } from '@/components/ui/input';
import { PanelSkeleton, Skeleton, TableSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDuration } from '@/lib/format';
import { viewerZone } from '@/lib/time';
import {
  bucketLabel,
  ServiceBars,
  SEV_COLOUR,
  SEVERITIES,
  SeverityLegend,
  VolumeChart,
} from './charts';
import {
  changeBetween,
  compareNullable,
  PRESETS,
  resolveRange,
  type Change,
  type RangeKey,
  type SortDir,
  type SortKey,
} from './rangeModel';

/** Below this, weekly bars would be one or two columns, so the chart goes daily. */
const DAILY_UP_TO_DAYS = 14;

type ViewMode = 'chart' | 'table';

function useUrlState() {
  const [params, setParams] = useSearchParams();
  const update = (change: Record<string, string | undefined>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(change)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );
  return { params, update };
}

const TONE: Record<Change['tone'], string> = {
  good: 'text-ok',
  bad: 'text-brand-ink',
  neutral: 'text-ink-3',
};

function ChangeLine({ change, days }: { change: Change; days: number }) {
  const Icon =
    change.direction === 'up' ? ArrowUp : change.direction === 'down' ? ArrowDown : Minus;
  return (
    <p className="flex flex-wrap items-center gap-x-1 text-xs text-ink-3">
      <span className={cn('flex items-center gap-1 font-medium', TONE[change.tone])}>
        {change.direction !== 'none' && <Icon className="size-3" aria-hidden />}
        {change.text}
      </span>
      <span>vs previous {days === 1 ? 'day' : `${days} days`}</span>
    </p>
  );
}

function Tile({
  label,
  value,
  change,
  days,
  children,
}: {
  label: string;
  value: string;
  change: Change;
  days: number;
  children?: ReactNode;
}) {
  return (
    <div className="grid content-start gap-1.5 rounded-md border border-line bg-surface p-4">
      <h2 className="text-sm font-medium text-ink-2">{label}</h2>
      <p className="font-title text-3xl">{value}</p>
      {children}
      <ChangeLine change={change} days={days} />
    </div>
  );
}

function SeveritySplit({ incidents }: { incidents: AnalyticsSummary['incidents'] }) {
  return (
    <div className="grid gap-1.5">
      <div aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-[2px]">
        {SEVERITIES.filter((s) => incidents[s] > 0).map((s) => (
          <span key={s} style={{ flexGrow: incidents[s], backgroundColor: SEV_COLOUR[s] }} />
        ))}
        {incidents.total === 0 && <span className="flex-1 bg-surface-2" />}
      </div>
      <ul className="flex flex-wrap gap-x-2.5 text-xs text-ink-2">
        {SEVERITIES.map((s) => (
          <li key={s} className="flex items-center gap-1">
            <i
              aria-hidden
              className="size-2 rounded-[2px]"
              style={{ backgroundColor: SEV_COLOUR[s] }}
            />
            {s} <span className="mono">{incidents[s]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tiles({
  current,
  previous,
  days,
}: {
  current: AnalyticsSummary;
  previous: AnalyticsSummary | undefined;
  days: number;
}) {
  const duration = (s: number | null) => (s === null ? 'None' : formatDuration(s));
  return (
    <div className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
      <Tile
        label="Incidents"
        value={current.incidents.total.toLocaleString('en-US')}
        days={days}
        change={changeBetween(current.incidents.total, previous?.incidents.total ?? null, {
          goodWhen: 'down',
        })}
      >
        <SeveritySplit incidents={current.incidents} />
      </Tile>
      <Tile
        label="MTTA"
        value={duration(current.mttaSeconds)}
        days={days}
        change={changeBetween(current.mttaSeconds, previous?.mttaSeconds ?? null, {
          goodWhen: 'down',
        })}
      />
      <Tile
        label="MTTR"
        value={duration(current.mttrSeconds)}
        days={days}
        change={changeBetween(current.mttrSeconds, previous?.mttrSeconds ?? null, {
          goodWhen: 'down',
        })}
      />
      <Tile
        label="Acknowledged within 5 min"
        value={current.ackedWithin5mPct === null ? 'None' : `${current.ackedWithin5mPct}%`}
        days={days}
        change={changeBetween(current.ackedWithin5mPct, previous?.ackedWithin5mPct ?? null, {
          goodWhen: 'up',
          unit: 'points',
        })}
      />
    </div>
  );
}

function ChartPanel({
  title,
  view,
  onView,
  legend,
  children,
}: {
  title: string;
  view: ViewMode;
  onView: (view: ViewMode) => void;
  legend?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mb-5 rounded-md border border-line bg-surface p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h2 className="text-md font-semibold">{title}</h2>
          {view === 'chart' && legend}
        </div>
        <Segmented
          aria-label={`${title} view`}
          value={view}
          onChange={onView}
          options={[
            { value: 'chart', label: 'Chart' },
            { value: 'table', label: 'Table' },
          ]}
        />
      </div>
      {children}
    </section>
  );
}

const count = (n: number) => <span className="mono text-sm">{n}</span>;
const seconds = (s: number | null) => (
  <span className="mono text-sm">{s === null ? '-' : formatDuration(s)}</span>
);

function VolumeTable({ data, interval }: { data: AnalyticsVolume[]; interval: 'day' | 'week' }) {
  const columns = useMemo<Column<AnalyticsVolume>[]>(
    () => [
      {
        id: 'bucket',
        header: interval === 'week' ? 'Week' : 'Day',
        primary: true,
        cell: (r) => bucketLabel(r.bucket, interval),
      },
      ...SEVERITIES.map((s): Column<AnalyticsVolume> => ({
        id: s,
        header: s,
        align: 'right',
        cell: (r) => count(r[s]),
      })),
      {
        id: 'total',
        header: 'Total',
        align: 'right',
        cell: (r) => count(r.SEV1 + r.SEV2 + r.SEV3 + r.SEV4),
      },
    ],
    [interval],
  );
  return (
    <DataTable
      ariaLabel="Incident volume by severity"
      columns={columns}
      data={data}
      getRowId={(r) => r.bucket}
    />
  );
}

function SortHeader({
  label,
  column,
  sort,
  dir,
  onSort,
  right,
}: {
  label: string;
  column: SortKey;
  sort: SortKey;
  dir: SortDir;
  onSort: (column: SortKey) => void;
  right?: boolean;
}) {
  const active = sort === column;
  const Icon = !active ? ChevronsUpDown : dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onSort(column)}
      className={cn(
        'label-caps inline-flex items-center gap-1 hover:text-ink',
        right && 'flex-row-reverse',
        active && 'text-ink',
      )}
    >
      {label}
      <Icon className="size-3" aria-hidden />
    </button>
  );
}

function ServicesPanel({
  rows,
  view,
  sort,
  dir,
  update,
}: {
  rows: AnalyticsService[];
  view: ViewMode;
  sort: SortKey;
  dir: SortDir;
  update: (change: Record<string, string | undefined>) => void;
}) {
  const orgId = useOrgId();
  const sorted = useMemo(() => {
    const value = (r: AnalyticsService) =>
      sort === 'incidents' ? r.incidents : sort === 'mtta' ? r.mttaSeconds : r.mttrSeconds;
    return [...rows].sort((a, b) =>
      sort === 'name'
        ? a.service.name.localeCompare(b.service.name) * (dir === 'asc' ? 1 : -1)
        : compareNullable(value(a), value(b), dir) || a.service.name.localeCompare(b.service.name),
    );
  }, [rows, sort, dir]);

  const onSort = (column: SortKey) =>
    update({
      sort: column,
      dir: sort === column && dir === 'desc' ? 'asc' : column === 'name' ? 'asc' : 'desc',
    });
  const ariaSort = (column: SortKey) =>
    sort === column ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
  const head = (label: string, column: SortKey, right = true) => (
    <SortHeader label={label} column={column} sort={sort} dir={dir} onSort={onSort} right={right} />
  );

  const columns: Column<AnalyticsService>[] = [
    {
      id: 'service',
      header: head('Service', 'name', false),
      ariaSort: ariaSort('name'),
      primary: true,
      cell: (r) => r.service.name,
    },
    {
      id: 'incidents',
      header: head('Incidents', 'incidents'),
      ariaSort: ariaSort('incidents'),
      align: 'right',
      cell: (r) => count(r.incidents),
    },
    {
      id: 'mtta',
      header: head('MTTA', 'mtta'),
      ariaSort: ariaSort('mtta'),
      align: 'right',
      cell: (r) => seconds(r.mttaSeconds),
    },
    {
      id: 'mttr',
      header: head('MTTR', 'mttr'),
      ariaSort: ariaSort('mttr'),
      align: 'right',
      cell: (r) => seconds(r.mttrSeconds),
    },
  ];

  return (
    <ChartPanel
      title="MTTA and MTTR per service"
      view={view}
      onView={(v) => update({ serviceView: v === 'chart' ? undefined : v })}
    >
      {view === 'chart' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <ServiceBars title="MTTA" metric="mttaSeconds" rows={sorted} />
          <ServiceBars title="MTTR" metric="mttrSeconds" rows={sorted} />
        </div>
      ) : (
        <DataTable
          ariaLabel="MTTA and MTTR per service"
          columns={columns}
          data={sorted}
          getRowId={(r) => r.service.id}
          getRowHref={(r) => `/orgs/${orgId}/services/${r.service.id}`}
        />
      )}
    </ChartPanel>
  );
}

function NoisyPanel({ rows }: { rows: NoisyService[] }) {
  const orgId = useOrgId();
  const columns: Column<NoisyService>[] = [
    { id: 'service', header: 'Service', primary: true, cell: (r) => r.service.name },
    { id: 'alerts', header: 'Alerts', align: 'right', cell: (r) => count(r.alertCount) },
    { id: 'incidents', header: 'Incidents', align: 'right', cell: (r) => count(r.incidentCount) },
    {
      id: 'ratio',
      header: 'Alerts per incident',
      align: 'right',
      cell: (r) => (
        <span className="mono text-sm">
          {r.incidentCount ? (r.alertCount / r.incidentCount).toFixed(1) : '-'}
        </span>
      ),
    },
  ];
  return (
    <section aria-label="Noisy services">
      <h2 className="mb-2 text-md font-semibold">Noisy services</h2>
      {rows.length === 0 ? (
        <EmptyState>No service raised alerts in this period.</EmptyState>
      ) : (
        <DataTable
          ariaLabel="Noisy services"
          columns={columns}
          data={rows}
          getRowId={(r) => r.service.id}
          getRowHref={(r) => `/orgs/${orgId}/services/${r.service.id}`}
        />
      )}
    </section>
  );
}

function LoadingTiles() {
  return (
    <div
      role="status"
      aria-label="Loading analytics"
      className="mb-5 grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4"
    >
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="grid gap-2 rounded-md border border-line bg-surface p-4">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const orgId = useOrgId();
  const { params, update } = useUrlState();
  const teams = useTeams();
  const zone = viewerZone();
  // Held for the visit so the query keys stay stable between renders.
  const [now] = useState(() => DateTime.utc().startOf('minute'));

  const rawRange = params.get('range');
  const rawFrom = params.get('from');
  const rawTo = params.get('to');
  const range = useMemo(
    () => resolveRange({ range: rawRange, from: rawFrom, to: rawTo }, now, zone),
    [rawRange, rawFrom, rawTo, now, zone],
  );
  const teamId = params.get('teamId') ?? undefined;

  const current = useMemo<AnalyticsRange>(
    () => ({ from: range.from, to: range.to, teamId }),
    [range.from, range.to, teamId],
  );
  const earlier = useMemo<AnalyticsRange>(
    () => ({ ...range.previous, teamId }),
    [range.previous, teamId],
  );
  const interval = range.days <= DAILY_UP_TO_DAYS ? 'day' : 'week';

  const summary = useAnalyticsSummary(current);
  const previous = useAnalyticsSummary(earlier);
  const volume = useAnalyticsVolume(current, interval);
  const services = useAnalyticsServices(current);
  const noisy = useNoisyServices(current);

  const volumeView = params.get('volumeView') === 'table' ? 'table' : 'chart';
  const serviceView = params.get('serviceView') === 'table' ? 'table' : 'chart';
  const rawSort = params.get('sort');
  const sort: SortKey =
    rawSort === 'name' || rawSort === 'incidents' || rawSort === 'mtta' ? rawSort : 'mttr';
  const dir: SortDir = params.get('dir') === 'asc' ? 'asc' : 'desc';

  const setPreset = (key: RangeKey) => {
    if (key === 'custom') {
      update({ range: 'custom', from: range.fromDate, to: range.toDate });
    } else {
      update({ range: key === '30' ? undefined : key, from: undefined, to: undefined });
    }
  };

  const isEmpty = summary.data?.incidents.total === 0;
  const refreshing = summary.isPlaceholderData;

  return (
    <>
      <PageHeader title="Analytics" />
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Segmented
          aria-label="Date range"
          value={range.key}
          onChange={setPreset}
          options={[
            ...PRESETS.map((p) => ({ value: p, label: `${p} days` })),
            { value: 'custom' as const, label: 'Custom' },
          ]}
        />
        {range.key === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <label className="flex items-center gap-1.5">
              From
              <Input
                type="date"
                className="mono w-auto text-sm"
                max={now.setZone(zone).toISODate()!}
                value={range.fromDate}
                onChange={(e) => e.target.value && update({ from: e.target.value })}
              />
            </label>
            <label className="flex items-center gap-1.5">
              To
              <Input
                type="date"
                className="mono w-auto text-sm"
                max={now.setZone(zone).toISODate()!}
                value={range.toDate}
                onChange={(e) => e.target.value && update({ to: e.target.value })}
              />
            </label>
          </div>
        )}
        <SelectFilterChip
          label="Team"
          value={teamId ? [teamId] : []}
          onChange={(v) => update({ teamId: v[0] })}
          options={(teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
        />
      </div>

      {summary.isPending && <LoadingTiles />}
      {summary.isError && (
        <ProblemPanel
          className="mb-5"
          error={summary.error}
          onRetry={() => void summary.refetch()}
        />
      )}

      {isEmpty && (
        <EmptyState
          action={
            range.key === '90' ? (
              <Button asChild variant="primary">
                <Link to={`/orgs/${orgId}/services`}>Go to services</Link>
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setPreset('90')}>
                Show the last 90 days
              </Button>
            )
          }
        >
          No incidents in this period. Numbers appear here once your services raise incidents.
        </EmptyState>
      )}

      {summary.data && !isEmpty && (
        <div
          aria-busy={refreshing || undefined}
          className={cn('transition-opacity duration-150', refreshing && 'opacity-60')}
        >
          <Tiles current={summary.data} previous={previous.data} days={range.days} />

          <ChartPanel
            title={interval === 'week' ? 'Weekly incident volume' : 'Daily incident volume'}
            view={volumeView}
            onView={(v) => update({ volumeView: v === 'chart' ? undefined : v })}
            legend={<SeverityLegend />}
          >
            {volume.isPending && <Skeleton className="h-[260px] w-full" />}
            {volume.isError && (
              <ProblemPanel error={volume.error} onRetry={() => void volume.refetch()} />
            )}
            {volume.data &&
              (volumeView === 'chart' ? (
                <VolumeChart data={volume.data} interval={interval} />
              ) : (
                <VolumeTable data={volume.data} interval={interval} />
              ))}
          </ChartPanel>

          {services.isPending && (
            <div className="mb-5">
              <PanelSkeleton lines={5} />
            </div>
          )}
          {services.isError && (
            <ProblemPanel
              className="mb-5"
              error={services.error}
              onRetry={() => void services.refetch()}
            />
          )}
          {services.data && (
            <ServicesPanel
              rows={services.data}
              view={serviceView}
              sort={sort}
              dir={dir}
              update={update}
            />
          )}

          {noisy.isPending && <TableSkeleton rows={4} label="Loading noisy services" />}
          {noisy.isError && (
            <ProblemPanel error={noisy.error} onRetry={() => void noisy.refetch()} />
          )}
          {noisy.data && <NoisyPanel rows={noisy.data} />}
        </div>
      )}
    </>
  );
}
