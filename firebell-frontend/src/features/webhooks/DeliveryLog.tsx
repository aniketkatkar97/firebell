import { CircleCheck, CircleDashed, CircleX, ChevronRight, Send } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useRedeliverWebhook, useWebhookDeliveries } from '@/api/hooks';
import type { WebhookDelivery } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { TableSkeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatMilliseconds, plural } from '@/lib/format';
import { problemMessage } from '@/lib/forms';
import { formatDateTime } from '@/lib/time';

function DeliveryStatus({ status }: { status: WebhookDelivery['status'] }) {
  const { icon, label } = {
    succeeded: { icon: <CircleCheck className="text-ok" aria-hidden />, label: 'Succeeded' },
    failed: { icon: <CircleX className="text-brand-ink" aria-hidden />, label: 'Failed' },
    pending: { icon: <CircleDashed className="text-warn" aria-hidden />, label: 'Pending' },
  }[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-ink">
      {icon}
      {label}
    </span>
  );
}

function Attempts({ delivery }: { delivery: WebhookDelivery }) {
  return (
    <ol aria-label={`Attempts for ${delivery.eventType}`} className="grid gap-1 text-sm">
      {delivery.attempts.map((a, i) => (
        <li key={a.at} className="mono flex flex-wrap gap-x-3">
          <span className="w-7 text-ink-3">#{i + 1}</span>
          <span className="text-ink-2 max-sm:w-[calc(100%-40px)] sm:w-[170px]">
            {formatDateTime(a.at)}
          </span>
          <span className="w-10 text-ink max-sm:ml-10">{a.responseCode ?? 'none'}</span>
          <span className="w-[72px] text-ink-2">{formatMilliseconds(a.durationMs)}</span>
          {a.error && <span className="break-words text-brand-ink">{a.error}</span>}
        </li>
      ))}
    </ol>
  );
}

export function DeliveryLog({
  webhookId,
  onSendTest,
}: {
  webhookId: string;
  onSendTest: () => void;
}) {
  const deliveries = useWebhookDeliveries(webhookId);
  const redeliver = useRedeliverWebhook(webhookId);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const rows = useMemo(
    () => deliveries.data?.pages.flatMap((p) => p.data) ?? [],
    [deliveries.data],
  );

  const columns = useMemo<Column<WebhookDelivery>[]>(() => {
    const last = (d: WebhookDelivery) => d.attempts[d.attempts.length - 1];
    return [
      {
        id: 'event',
        header: 'Event',
        primary: true,
        cell: (d) => <span className="mono text-sm font-normal">{d.eventType}</span>,
      },
      {
        id: 'status',
        header: 'Status',
        width: '120px',
        cell: (d) => <DeliveryStatus status={d.status} />,
      },
      {
        id: 'code',
        header: 'Response',
        width: '90px',
        align: 'right',
        cell: (d) => <span className="mono text-sm">{last(d)?.responseCode ?? 'none'}</span>,
      },
      {
        id: 'duration',
        header: 'Duration',
        width: '90px',
        align: 'right',
        cell: (d) => {
          const attempt = last(d);
          return (
            <span className="mono text-sm">
              {attempt ? formatMilliseconds(attempt.durationMs) : 'none'}
            </span>
          );
        },
      },
      {
        id: 'attempts',
        header: 'Attempts',
        width: '130px',
        cell: (d) => {
          const open = expanded.has(d.id);
          return (
            <Button
              variant="ghost"
              size="compact"
              aria-expanded={open}
              aria-label={`${plural(d.attempts.length, 'attempt')} for ${d.eventType}`}
              icon={
                <ChevronRight
                  className={cn('transition-transform duration-150', open && 'rotate-90')}
                />
              }
              onClick={() =>
                setExpanded((s) => {
                  const next = new Set(s);
                  if (open) next.delete(d.id);
                  else next.add(d.id);
                  return next;
                })
              }
            >
              {plural(d.attempts.length, 'attempt')}
            </Button>
          );
        },
      },
      {
        id: 'retry',
        header: 'Next retry',
        width: '170px',
        cell: (d) =>
          d.nextRetryAt ? (
            <span className="mono text-sm">{formatDateTime(d.nextRetryAt)}</span>
          ) : (
            <span className="text-ink-3">None</span>
          ),
      },
      {
        id: 'redeliver',
        header: <span className="sr-only">Redeliver</span>,
        width: '110px',
        align: 'right',
        cell: (d) =>
          d.status === 'pending' ? null : (
            <Button
              size="compact"
              variant={d.status === 'failed' ? 'secondary' : 'ghost'}
              aria-label={`Redeliver ${d.eventType}`}
              disabled={redeliver.isPending}
              onClick={() =>
                redeliver.mutate(d.id, {
                  onSuccess: () => toast.success(`${d.eventType} redelivered`),
                  onError: (e) => toast.error(problemMessage(e)),
                })
              }
            >
              Redeliver
            </Button>
          ),
      },
    ];
  }, [expanded, redeliver]);

  return (
    <section aria-labelledby="delivery-log" className="min-w-0">
      <h2 id="delivery-log" className="mb-2 font-semibold">
        Delivery log
      </h2>
      {deliveries.isPending && <TableSkeleton rows={4} label="Loading deliveries" />}
      {deliveries.isError && (
        <ProblemPanel error={deliveries.error} onRetry={() => void deliveries.refetch()} />
      )}
      {deliveries.isSuccess &&
        (rows.length ? (
          <DataTable
            ariaLabel="Deliveries"
            columns={columns}
            data={rows}
            getRowId={(d) => d.id}
            renderExpanded={(d) => (expanded.has(d.id) ? <Attempts delivery={d} /> : null)}
          />
        ) : (
          <EmptyState
            action={
              <Button variant="primary" icon={<Send />} onClick={onSendTest}>
                Send test
              </Button>
            }
          >
            No deliveries yet. Events sent to this endpoint are logged here.
          </EmptyState>
        ))}
      {deliveries.hasNextPage && (
        <div className="mt-3 flex justify-center">
          <Button
            loading={deliveries.isFetchingNextPage}
            onClick={() => void deliveries.fetchNextPage()}
          >
            Load older deliveries
          </Button>
        </div>
      )}
    </section>
  );
}
