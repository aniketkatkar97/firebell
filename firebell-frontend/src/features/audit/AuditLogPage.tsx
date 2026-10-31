import { ArrowRight, ChevronRight } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAuditLog, useMembers, useRole, type AuditFilters } from '@/api/hooks';
import type { AuditEntry } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { CopyButton } from '@/components/CopyButton';
import { EmptyState } from '@/components/EmptyState';
import { FilterChips, SelectFilterChip } from '@/components/FilterChips';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { TableSkeleton } from '@/components/ui/skeleton';
import { DateChip } from '@/features/incidents/IncidentFilterBar';
import { cn } from '@/lib/cn';
import { truncateMiddle } from '@/lib/format';
import { formatDateTime } from '@/lib/time';
import { AUDIT_ACTION_OPTIONS, auditSentence, formatValue, targetType } from './sentences';

const FILTER_KEYS = ['actorId', 'action', 'from', 'to'] as const;

function useAuditFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => {
    const out: AuditFilters = {};
    for (const key of FILTER_KEYS) {
      const value = params.get(key);
      if (value) out[key] = value;
    }
    return out;
  }, [params]);

  const setFilters = useCallback(
    (changes: AuditFilters) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { filters, setFilters, hasFilters: Object.keys(filters).length > 0 };
}

function Diff({ entry }: { entry: AuditEntry }) {
  return (
    <dl aria-label="Changes" className="grid gap-1.5 text-sm">
      {entry.diff.map((d) => (
        <div
          key={d.path.join('.')}
          className="mono grid gap-x-3 gap-y-0.5 md:grid-cols-[220px_minmax(0,1fr)]"
        >
          <dt className="break-all text-ink-3">{d.path.join('.')}</dt>
          <dd className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="rounded-xs bg-sunken px-1.5 break-all text-ink-2">
              {formatValue(d.from)}
            </span>
            <ArrowRight className="size-3.5 text-ink-3" aria-label="changed to" />
            <span className="rounded-xs bg-sunken px-1.5 font-medium break-all text-ink">
              {formatValue(d.to)}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function AuditLog() {
  const { filters, setFilters, hasFilters } = useAuditFilters();
  const log = useAuditLog(filters);
  const members = useMembers();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(() => log.data?.pages.flatMap((p) => p.data) ?? [], [log.data]);

  const columns = useMemo<Column<AuditEntry>[]>(
    () => [
      {
        id: 'time',
        header: 'Time',
        width: '158px',
        cell: (e) => (
          <time dateTime={e.at} className="mono text-sm whitespace-nowrap">
            {formatDateTime(e.at)}
          </time>
        ),
      },
      {
        id: 'actor',
        header: 'Actor',
        width: '150px',
        cell: (e) => <PersonLabel user={e.actor} className="text-ink" />,
      },
      {
        id: 'action',
        header: 'Action',
        primary: true,
        cell: (e) => <span className="font-normal">{auditSentence(e)}</span>,
      },
      {
        id: 'target',
        header: 'Target',
        width: '190px',
        // The sentence, the card's heading, already names it.
        hideOnCard: true,
        cell: (e) => (
          <span className="grid min-w-0 text-right md:text-left">
            <span className="text-xs text-ink-3">{targetType(e.target.type)}</span>
            <span className="text-sm break-words">
              {e.target.label ? truncateMiddle(e.target.label, 40) : e.target.id}
            </span>
          </span>
        ),
      },
      {
        id: 'changes',
        header: 'Changes',
        width: '110px',
        cell: (e) => {
          if (!e.diff.length) return <span className="text-ink-3">None</span>;
          const open = expanded.has(e.id);
          return (
            <Button
              variant="ghost"
              size="compact"
              aria-expanded={open}
              icon={
                <ChevronRight
                  className={cn('transition-transform duration-150', open && 'rotate-90')}
                />
              }
              onClick={() =>
                setExpanded((s) => {
                  const next = new Set(s);
                  if (open) next.delete(e.id);
                  else next.add(e.id);
                  return next;
                })
              }
            >
              {open ? 'Hide' : 'Show'}
            </Button>
          );
        },
      },
      {
        id: 'ip',
        header: 'IP',
        width: '124px',
        cell: (e) => <span className="mono text-sm">{e.ip}</span>,
      },
      {
        id: 'request',
        header: 'Request ID',
        width: '172px',
        cell: (e) => (
          <span className="inline-flex items-center gap-1">
            <code className="mono text-xs">{e.requestId}</code>
            <CopyButton value={e.requestId} label={`Copy request ID ${e.requestId}`} />
          </span>
        ),
      },
    ],
    [expanded],
  );

  return (
    <>
      <PageHeader
        title="Audit log"
        description="Who changed what in this organization, and when."
      />
      <FilterChips label="Audit log filters">
        <SelectFilterChip
          label="Actor"
          value={filters.actorId ? [filters.actorId] : []}
          onChange={(v) => setFilters({ actorId: v[0] })}
          options={(members.data ?? []).map((m) => ({ value: m.user.id, label: m.user.name }))}
        />
        <SelectFilterChip
          label="Action"
          value={filters.action ? [filters.action] : []}
          onChange={(v) => setFilters({ action: v[0] })}
          options={AUDIT_ACTION_OPTIONS}
        />
        <DateChip
          from={filters.from}
          to={filters.to}
          onChange={(from, to) => setFilters({ from, to })}
        />
      </FilterChips>

      {log.isPending && <TableSkeleton rows={8} label="Loading audit log" />}
      {log.isError && <ProblemPanel error={log.error} onRetry={() => void log.refetch()} />}
      {log.isSuccess &&
        (rows.length ? (
          <DataTable
            ariaLabel="Audit log"
            columns={columns}
            data={rows}
            getRowId={(e) => e.id}
            renderExpanded={(e) => (expanded.has(e.id) ? <Diff entry={e} /> : null)}
          />
        ) : (
          <EmptyState
            action={
              hasFilters ? (
                <Button
                  onClick={() =>
                    setFilters({
                      actorId: undefined,
                      action: undefined,
                      from: undefined,
                      to: undefined,
                    })
                  }
                >
                  Clear filters
                </Button>
              ) : undefined
            }
          >
            {hasFilters
              ? 'No entries match these filters.'
              : 'Nothing has been changed yet. Admin actions will appear here.'}
          </EmptyState>
        ))}
      {log.hasNextPage && (
        <div className="mt-3 flex justify-center">
          <Button loading={log.isFetchingNextPage} onClick={() => void log.fetchNextPage()}>
            Load older entries
          </Button>
        </div>
      )}
    </>
  );
}

export default function AuditLogPage() {
  const { can } = useRole();
  if (!can('admin')) {
    return (
      <>
        <PageHeader title="Audit log" />
        <NoPermissionPanel detail="The audit log needs the admin role. Ask an admin of this organization for access." />
      </>
    );
  }
  return <AuditLog />;
}
