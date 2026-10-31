import { Check } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useOrgId, usePostmortems } from '@/api/hooks';
import type { Postmortem } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { EmptyState } from '@/components/EmptyState';
import { FilterChips, SelectFilterChip } from '@/components/FilterChips';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { TableSkeleton } from '@/components/ui/skeleton';
import { Link } from 'react-router';
import { cn } from '@/lib/cn';
import { incidentNumber } from '@/lib/format';
import { formatDate } from '@/lib/time';
import { overdueLabel, STATUS_LABEL } from './model';
import { PostmortemStatusChip } from './PostmortemStatusChip';

const STATUSES = (['draft', 'in_review', 'published'] as const).map((value) => ({
  value,
  label: STATUS_LABEL[value],
}));

function DueCell({ pm }: { pm: Postmortem }) {
  const overdue = overdueLabel(pm);
  if (overdue) return <span className="font-medium text-brand-ink">{overdue}</span>;
  if (!pm.dueAt) return <span className="text-ink-3">No due date</span>;
  return <span className="mono text-sm">{formatDate(pm.dueAt)}</span>;
}

const columns: Column<Postmortem>[] = [
  {
    id: 'incident',
    header: 'Incident',
    primary: true,
    cell: (pm) => (
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="mono shrink-0 text-sm font-medium text-ink-2">
          {incidentNumber(pm.incident.number)}
        </span>
        <span>{pm.incident.title}</span>
      </span>
    ),
  },
  {
    id: 'severity',
    header: 'Severity',
    width: '84px',
    cell: (pm) => <SeverityBadge severity={pm.incident.severity} />,
  },
  {
    id: 'status',
    header: 'Status',
    width: '112px',
    cell: (pm) => <PostmortemStatusChip status={pm.status} />,
  },
  {
    id: 'author',
    header: 'Author',
    width: '170px',
    cell: (pm) => <PersonLabel user={pm.author} />,
  },
  { id: 'due', header: 'Due', width: '150px', cell: (pm) => <DueCell pm={pm} /> },
  {
    id: 'actions',
    header: 'Action items',
    width: '124px',
    align: 'right',
    cell: (pm) => {
      const done = pm.actionItems.filter((a) => a.done).length;
      return (
        <span className="mono text-sm">
          {done}/{pm.actionItems.length}
        </span>
      );
    },
  },
];

export default function PostmortemListPage() {
  const orgId = useOrgId();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? undefined;
  const overdue = params.get('overdue') === 'true';
  const hasFilters = Boolean(status) || overdue;

  const setParam = (key: string, value: string | undefined) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const query = usePostmortems(useMemo(() => ({ status, overdue }), [status, overdue]));
  const rows = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? [], [query.data]);

  return (
    <>
      <PageHeader title="Postmortems" />
      <FilterChips label="Postmortem filters">
        <SelectFilterChip
          label="Status"
          value={status ? [status] : []}
          onChange={(v) => setParam('status', v[0])}
          options={STATUSES}
        />
        <button
          type="button"
          aria-pressed={overdue}
          onClick={() => setParam('overdue', overdue ? undefined : 'true')}
          className={cn(
            'inline-flex min-h-7 items-center gap-1 rounded-full border px-[11px] py-1 text-sm transition-colors duration-150',
            overdue
              ? 'border-solid border-line bg-surface text-ink'
              : 'border-dashed border-line text-ink-2 hover:border-ink-3 hover:text-ink',
          )}
        >
          {overdue && <Check className="size-3" aria-hidden />}
          Overdue
        </button>
      </FilterChips>

      {query.isPending && <TableSkeleton label="Loading postmortems" />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.isSuccess && rows.length === 0 && (
        <EmptyState
          action={
            hasFilters ? (
              <Button onClick={() => setParams({}, { replace: true })}>Clear filters</Button>
            ) : (
              <Button asChild variant="primary">
                <Link to={`/orgs/${orgId}/incidents`}>Go to incidents</Link>
              </Button>
            )
          }
        >
          {hasFilters
            ? 'No postmortems match these filters.'
            : 'No postmortems yet. Start one from a resolved incident to record what happened.'}
        </EmptyState>
      )}
      {rows.length > 0 && (
        <>
          <DataTable
            ariaLabel="Postmortems"
            columns={columns}
            data={rows}
            getRowId={(pm) => pm.id}
            getRowHref={(pm) => `/orgs/${orgId}/postmortems/${pm.id}`}
          />
          {query.hasNextPage && (
            <div className="mt-3 flex justify-center">
              <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}
