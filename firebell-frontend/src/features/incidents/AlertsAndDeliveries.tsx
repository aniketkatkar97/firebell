import { Bell, ChevronRight, Mail, MessageSquare, Smartphone } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useIncidentAlerts, useIncidentDeliveries } from '@/api/hooks';
import type { Alert, Channel, Delivery } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { CopyButton } from '@/components/CopyButton';
import { EmptyState } from '@/components/EmptyState';
import { ProblemPanel } from '@/components/ProblemPanel';
import { SeverityBadge } from '@/components/SeverityBadge';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Sheet } from '@/components/ui/dialog';
import { TableSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatClock, formatDateTime } from '@/lib/time';

function Labels({ labels }: { labels: Record<string, string> }) {
  return (
    <span className="flex flex-wrap justify-end gap-1 md:justify-start">
      {Object.entries(labels)
        .slice(0, 4)
        .map(([k, v]) => (
          <span key={k} className="mono rounded-xs bg-sunken px-1.5 text-xs text-ink-2">
            {k}={v}
          </span>
        ))}
    </span>
  );
}

function AlertStatus({ status }: { status: Alert['status'] }) {
  return (
    <span
      className={cn('font-medium', status === 'firing' ? 'text-st-triggered' : 'text-st-resolved')}
    >
      {status === 'firing' ? 'Firing' : 'Resolved'}
    </span>
  );
}

const alertColumns: Column<Alert>[] = [
  { id: 'summary', header: 'Summary', primary: true, cell: (a) => a.summary },
  {
    id: 'time',
    header: 'Time',
    width: '96px',
    cell: (a) => <span className="mono text-sm">{formatClock(a.receivedAt)}</span>,
  },
  { id: 'status', header: 'Status', width: '90px', cell: (a) => <AlertStatus status={a.status} /> },
  { id: 'labels', header: 'Labels', cell: (a) => <Labels labels={a.labels} /> },
];

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-3">
      <dt className="text-ink-3">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function AlertSheet({ alert, onClose }: { alert: Alert | null; onClose: () => void }) {
  const [showRaw, setShowRaw] = useState(true);
  const raw = useMemo(() => (alert ? JSON.stringify(alert.raw ?? {}, null, 2) : ''), [alert]);
  return (
    <Sheet open={!!alert} onOpenChange={(o) => !o && onClose()} title={alert?.summary ?? 'Alert'}>
      {alert && (
        <div className="grid gap-4 p-4">
          <dl className="grid gap-2">
            <Fact label="Status">
              <AlertStatus status={alert.status} />
            </Fact>
            <Fact label="Severity">
              <SeverityBadge severity={alert.severity} />
            </Fact>
            <Fact label="Source">{alert.source}</Fact>
            <Fact label="Fingerprint">
              <span className="mono text-sm break-all">{alert.fingerprint}</span>
            </Fact>
            <Fact label="Occurred">
              <span className="mono text-sm">{formatDateTime(alert.occurredAt)}</span>
            </Fact>
            <Fact label="Received">
              <span className="mono text-sm">{formatDateTime(alert.receivedAt)}</span>
            </Fact>
            {alert.details && <Fact label="Details">{alert.details}</Fact>}
            <Fact label="Labels">
              <span className="flex flex-wrap gap-1">
                {Object.entries(alert.labels).map(([k, v]) => (
                  <span key={k} className="mono rounded-xs bg-sunken px-1.5 text-xs text-ink-2">
                    {k}={v}
                  </span>
                ))}
              </span>
            </Fact>
          </dl>
          <section className="grid gap-2">
            <div className="flex items-center justify-between">
              <Button
                variant="ghost"
                size="compact"
                aria-expanded={showRaw}
                icon={
                  <ChevronRight
                    className={cn('transition-transform duration-150', showRaw && 'rotate-90')}
                  />
                }
                onClick={() => setShowRaw(!showRaw)}
              >
                Raw JSON
              </Button>
              <CopyButton value={raw} label="Copy raw JSON" />
            </div>
            {showRaw && (
              <pre
                tabIndex={0}
                aria-label="Raw alert JSON"
                className="mono overflow-x-auto rounded-sm border border-line bg-sunken p-3 text-xs leading-5"
              >
                {raw}
              </pre>
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}

export function AlertsTab({ incidentId }: { incidentId: string }) {
  const query = useIncidentAlerts(incidentId);
  const [open, setOpen] = useState<Alert | null>(null);
  const rows = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? [], [query.data]);
  return (
    <div className="p-3.5">
      {query.isPending && <TableSkeleton rows={3} label="Loading alerts" />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data && rows.length === 0 && (
        <EmptyState>No alerts yet. This incident was opened by hand.</EmptyState>
      )}
      {rows.length > 0 && (
        <DataTable
          ariaLabel="Grouped alerts"
          columns={alertColumns}
          data={rows}
          getRowId={(a) => a.id}
          onRowOpen={setOpen}
        />
      )}
      {query.hasNextPage && (
        <div className="mt-3 flex justify-center">
          <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
            Load more
          </Button>
        </div>
      )}
      <AlertSheet alert={open} onClose={() => setOpen(null)} />
    </div>
  );
}

const CHANNEL: Record<Channel, { label: string; icon: ReactNode }> = {
  push: { label: 'Push', icon: <Smartphone aria-hidden /> },
  slack: { label: 'Slack', icon: <MessageSquare aria-hidden /> },
  email: { label: 'Email', icon: <Mail aria-hidden /> },
};

function DeliveryStatus({ delivery }: { delivery: Delivery }) {
  const lastError = [...delivery.attempts].reverse().find((a) => a.error)?.error;
  if (delivery.status === 'failed') {
    return (
      <span className="grid gap-0.5 text-right md:text-left">
        <span className="font-medium text-st-triggered">Failed</span>
        {lastError && <span className="text-xs text-ink-3">{lastError}</span>}
      </span>
    );
  }
  if (delivery.status === 'queued') return <span className="text-ink-2">Queued</span>;
  return <span className="font-medium text-st-resolved">Sent</span>;
}

const deliveryColumns: Column<Delivery>[] = [
  { id: 'user', header: 'Person', primary: true, cell: (d) => <PersonLabel user={d.user} /> },
  {
    id: 'channel',
    header: 'Channel',
    width: '110px',
    cell: (d) => (
      <span className="inline-flex items-center gap-1.5">
        {CHANNEL[d.channel].icon}
        {CHANNEL[d.channel].label}
      </span>
    ),
  },
  { id: 'status', header: 'Status', cell: (d) => <DeliveryStatus delivery={d} /> },
  {
    id: 'attempts',
    header: 'Attempts',
    width: '80px',
    align: 'right',
    cell: (d) => <span className="mono">{d.attempts.length}</span>,
  },
  {
    id: 'time',
    header: 'Time',
    width: '96px',
    align: 'right',
    cell: (d) => <span className="mono text-sm">{formatClock(d.createdAt)}</span>,
  },
];

export function DeliveriesTab({ incidentId }: { incidentId: string }) {
  const query = useIncidentDeliveries(incidentId);
  return (
    <div className="p-3.5">
      {query.isPending && <TableSkeleton rows={3} label="Loading deliveries" />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState>
          <Bell className="mr-1 inline" aria-hidden />
          No one has been paged for this incident.
        </EmptyState>
      )}
      {!!query.data?.length && (
        <DataTable
          ariaLabel="Deliveries"
          columns={deliveryColumns}
          data={query.data}
          getRowId={(d) => d.id}
        />
      )}
    </div>
  );
}
