import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useRevokeSession, useSessions } from '@/api/hooks';
import type { Session } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { ProblemPanel } from '@/components/ProblemPanel';
import { RelativeTime } from '@/components/RelativeTime';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { ConfirmDialog } from '@/components/ui/dialog';
import { TableSkeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';

export function SessionsTab() {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const [revoking, setRevoking] = useState<Session>();

  const columns = useMemo<Column<Session>[]>(
    () => [
      {
        id: 'device',
        header: 'Device',
        primary: true,
        cell: (s) => (
          <span className="inline-flex flex-wrap items-center gap-2">
            {s.device}
            {s.current && (
              <span className="rounded-xs bg-ok-soft px-1.5 py-px text-xs font-medium text-ink">
                This device
              </span>
            )}
          </span>
        ),
      },
      {
        id: 'ip',
        header: 'IP',
        width: '140px',
        cell: (s) => <span className="mono text-sm">{s.ip}</span>,
      },
      {
        id: 'lastUsed',
        header: 'Last used',
        width: '120px',
        cell: (s) => <RelativeTime iso={s.lastUsedAt} variant="ago" className="text-sm" />,
      },
      {
        id: 'revoke',
        header: <span className="sr-only">Revoke</span>,
        width: '96px',
        align: 'right',
        cell: (s) =>
          s.current ? null : (
            <Button size="compact" aria-label={`Revoke ${s.device}`} onClick={() => setRevoking(s)}>
              Revoke
            </Button>
          ),
      },
    ],
    [],
  );

  if (sessions.isPending) return <TableSkeleton rows={3} label="Loading sessions" />;
  if (sessions.isError) {
    return <ProblemPanel error={sessions.error} onRetry={() => void sessions.refetch()} />;
  }

  return (
    <>
      {sessions.data.length ? (
        <DataTable
          ariaLabel="Sessions"
          columns={columns}
          data={sessions.data}
          getRowId={(s) => s.id}
        />
      ) : (
        <EmptyState>Devices you're logged in on appear here.</EmptyState>
      )}
      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(undefined)}
        title={revoking ? `Revoke ${revoking.device}?` : ''}
        description="That device is logged out right away and has to log in again."
        confirmLabel="Revoke session"
        destructive
        loading={revoke.isPending}
        onConfirm={() => {
          if (!revoking) return;
          revoke.mutate(revoking.id, {
            onSuccess: () => {
              toast.success(`Revoked ${revoking.device}`);
              setRevoking(undefined);
            },
            onError: (e) => toast.error(problemMessage(e)),
          });
        }}
      />
    </>
  );
}
