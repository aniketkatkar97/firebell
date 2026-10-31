import { Check, Download, Plus } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { exportIncidentsCsv, useIncidents, useOrgId, useRole } from '@/api/hooks';
import type { IncidentSummary } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/form-controls';
import { Tooltip } from '@/components/ui/menu';
import { Skeleton } from '@/components/ui/skeleton';
import { TabCount } from '@/components/ui/tabs';
import { announce } from '@/lib/announce';
import { cn } from '@/lib/cn';
import { problemMessage } from '@/lib/forms';
import { getRealtime } from '@/realtime';
import { TABS, useIncidentFilters } from './filters';
import { BulkAckDialog, NewIncidentDialog, TestAlertDialog } from './IncidentDialogs';
import { IncidentFilterBar } from './IncidentFilterBar';
import { IncidentCard, IncidentRow } from './IncidentRows';

const FRESH_MS = 2400;
const headCell =
  'label-caps sticky top-[52px] z-10 border-b border-line-2 bg-surface-2 px-1.5 py-[7px] font-normal';

/** IDs of rows that just arrived in real time, for the 2.4 s highlight. */
function useFreshIds(orgId: string) {
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(
    () =>
      getRealtime().on('incident.created', (incident) => {
        if (incident.orgId !== orgId) return;
        // SEV1 and SEV2 are already announced by the shell's global listener.
        if (incident.severity === 'SEV3' || incident.severity === 'SEV4') {
          announce(`New ${incident.severity} incident: ${incident.title}`);
        }
        setFresh((s) => new Set(s).add(incident.id));
        setTimeout(
          () =>
            setFresh((s) => {
              const next = new Set(s);
              next.delete(incident.id);
              return next;
            }),
          FRESH_MS,
        );
      }),
    [orgId],
  );
  return fresh;
}

function LoadingRows() {
  return (
    <div role="status" aria-label="Loading incidents" className="grid gap-px">
      <div className="overflow-hidden rounded-md border border-line bg-surface">
        <div className="h-8 border-b border-line-2 bg-surface-2" />
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex h-[60px] items-center gap-4 border-b border-line-2 px-3.5 last:border-0"
          >
            <Skeleton className="h-5 w-12" />
            <Skeleton className="h-4 w-16 max-md:hidden" />
            <div className="grid flex-1 gap-1.5">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-1/3" />
            </div>
            <Skeleton className="h-4 w-24 max-md:hidden" />
            <Skeleton className="h-4 w-24 max-md:hidden" />
          </div>
        ))}
      </div>
    </div>
  );
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function IncidentListPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const state = useIncidentFilters();
  const { tab, filters, tabHref, hasFilters, clearFilters } = state;
  const status = TABS.find((t) => t.id === tab)?.status;

  const query = useIncidents(useMemo(() => ({ ...filters, status }), [filters, status]));

  // The Open tab also shows what was resolved recently, under a divider.
  const [dayAgo] = useState(() => DateTime.utc().minus({ hours: 24 }).startOf('minute').toISO()!);
  const recentFilters = useMemo(
    () => ({ ...filters, status: 'resolved', from: filters.from ?? dayAgo }),
    [filters, dayAgo],
  );
  const recent = useIncidents(recentFilters, { enabled: tab === 'open' });

  const rows = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? [], [query.data]);
  const recentRows = tab === 'open' ? (recent.data?.pages.flatMap((p) => p.data) ?? []) : [];
  const counts = query.data?.pages[0]?.counts;
  const fresh = useFreshIds(orgId);

  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [newOpen, setNewOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);

  useEffect(() => setSelected(new Set()), [tab, filters]);

  const selectable = rows.filter((r) => r.status !== 'resolved');
  const selectedRows: IncidentSummary[] = rows.filter((r) => selected.has(r.id));
  const allSelected = selectable.length > 0 && selectable.every((r) => selected.has(r.id));
  const canRespond = can('responder');
  const hrefOf = (id: string) => `/orgs/${orgId}/incidents/${id}`;

  const countOf = (id: (typeof TABS)[number]['id']) => {
    if (!counts) return undefined;
    if (id === 'open') return counts.triggered + counts.acknowledged;
    if (id === 'all') return counts.triggered + counts.acknowledged + counts.resolved;
    return counts[id];
  };

  // Infinite scroll, with the "Load more" button as the fallback.
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !isFetchingNextPage) void fetchNextPage();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const isEmpty =
    !query.isPending && !query.isError && rows.length === 0 && recentRows.length === 0;
  const canTest = can('admin');

  return (
    <>
      <PageHeader
        title="Incidents"
        actions={
          <>
            <Button
              variant="ghost"
              icon={<Download />}
              className="max-sm:hidden"
              onClick={() =>
                exportIncidentsCsv(orgId, { ...filters, status })
                  .then((blob) => downloadBlob(blob, 'incidents.csv'))
                  .catch((e: unknown) => toast.error(problemMessage(e)))
              }
            >
              Export CSV
            </Button>
            {canRespond && (
              <>
                <Button
                  icon={<Check />}
                  className="max-md:hidden"
                  disabled={selectedRows.length === 0}
                  onClick={() => setBulkOpen(true)}
                >
                  Acknowledge selected
                  {selectedRows.length > 0 && (
                    <span className="mono"> ({selectedRows.length})</span>
                  )}
                </Button>
                <Button variant="primary" icon={<Plus />} onClick={() => setNewOpen(true)}>
                  New incident
                </Button>
              </>
            )}
          </>
        }
      />

      <nav
        aria-label="Incident status"
        className="mb-3 flex gap-0.5 overflow-x-auto border-b border-line"
      >
        {TABS.map((t) => {
          const count = countOf(t.id);
          return (
            <Link
              key={t.id}
              to={tabHref(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={cn(
                '-mb-px border-b-2 border-transparent px-3 py-2 font-medium whitespace-nowrap text-ink-2 no-underline transition-colors duration-150 hover:text-ink focus-visible:-outline-offset-2',
                tab === t.id && 'border-brand text-ink',
              )}
            >
              {t.label}
              {count !== undefined && <TabCount>{count}</TabCount>}
            </Link>
          );
        })}
      </nav>

      <IncidentFilterBar state={state} />

      {query.isPending && <LoadingRows />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {isEmpty &&
        (tab === 'open' && !hasFilters ? (
          <EmptyState
            action={
              canTest ? (
                <Button variant="primary" onClick={() => setTestOpen(true)}>
                  Send a test alert
                </Button>
              ) : (
                <Tooltip content="Sending a test alert needs the admin role.">
                  <span tabIndex={0}>
                    <Button variant="primary" disabled>
                      Send a test alert
                    </Button>
                  </span>
                </Tooltip>
              )
            }
          >
            No open incidents. Alerts from your integrations will appear here.
          </EmptyState>
        ) : (
          <EmptyState
            action={hasFilters ? <Button onClick={clearFilters}>Clear filters</Button> : undefined}
          >
            No incidents match this view.
          </EmptyState>
        ))}

      {!query.isPending && !query.isError && !isEmpty && (
        <>
          <div className="overflow-clip rounded-md border border-line bg-surface max-md:hidden">
            <table aria-label="Incidents" className="w-full table-fixed border-collapse text-left">
              <colgroup>
                <col className="w-9" />
                <col className="w-[66px]" />
                <col className="w-[86px]" />
                <col />
                <col className="w-[160px]" />
                <col className="w-[170px]" />
                <col className="w-[60px]" />
                <col className="w-[84px]" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className={cn(headCell, 'pl-3.5')}>
                    {canRespond && (
                      <Checkbox
                        aria-label="Select all incidents"
                        disabled={selectable.length === 0}
                        checked={
                          allSelected ? true : selectedRows.length > 0 ? 'indeterminate' : false
                        }
                        onCheckedChange={(v) =>
                          setSelected(v === true ? new Set(selectable.map((r) => r.id)) : new Set())
                        }
                      />
                    )}
                  </th>
                  <th scope="col" className={headCell}>
                    Sev
                  </th>
                  <th scope="col" className={headCell}>
                    Number
                  </th>
                  <th scope="col" className={headCell}>
                    Title
                  </th>
                  <th scope="col" className={headCell}>
                    Status
                  </th>
                  <th scope="col" className={headCell}>
                    Assignee
                  </th>
                  <th scope="col" className={cn(headCell, 'text-right')}>
                    Alerts
                  </th>
                  <th scope="col" className={cn(headCell, 'pr-3.5 text-right')}>
                    Age
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((incident) => (
                  <IncidentRow
                    key={incident.id}
                    incident={incident}
                    href={hrefOf(incident.id)}
                    fresh={fresh.has(incident.id)}
                    selectable={canRespond && incident.status !== 'resolved'}
                    selected={selected.has(incident.id)}
                    onSelect={(checked) =>
                      setSelected((s) => {
                        const next = new Set(s);
                        if (checked) next.add(incident.id);
                        else next.delete(incident.id);
                        return next;
                      })
                    }
                  />
                ))}
              </tbody>
              {recentRows.length > 0 && (
                <tbody>
                  <tr>
                    <th
                      colSpan={8}
                      scope="colgroup"
                      className="label-caps border-b border-line-2 bg-surface-2 px-3.5 py-2 text-left font-normal"
                    >
                      Resolved in the last 24 hours
                    </th>
                  </tr>
                  {recentRows.map((incident) => (
                    <IncidentRow
                      key={incident.id}
                      incident={incident}
                      href={hrefOf(incident.id)}
                      fresh={false}
                      dim
                      selectable={false}
                      selected={false}
                      onSelect={() => undefined}
                    />
                  ))}
                </tbody>
              )}
            </table>
          </div>

          <ul aria-label="Incidents" className="grid gap-2 md:hidden">
            {rows.map((incident) => (
              <IncidentCard
                key={incident.id}
                incident={incident}
                href={hrefOf(incident.id)}
                fresh={fresh.has(incident.id)}
              />
            ))}
            {recentRows.length > 0 && (
              <li className="label-caps px-1 pt-2">Resolved in the last 24 hours</li>
            )}
            {recentRows.map((incident) => (
              <IncidentCard
                key={incident.id}
                incident={incident}
                href={hrefOf(incident.id)}
                fresh={false}
              />
            ))}
          </ul>

          <div ref={sentinel} className="mt-3 flex justify-center">
            {query.hasNextPage && (
              <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                Load more
              </Button>
            )}
          </div>
        </>
      )}

      <NewIncidentDialog open={newOpen} onOpenChange={setNewOpen} />
      <TestAlertDialog open={testOpen} onOpenChange={setTestOpen} />
      <BulkAckDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        incidents={selectedRows}
        onDone={() => setSelected(new Set())}
      />
    </>
  );
}
