import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useOrgId, usePolicies, useRole } from '@/api/hooks';
import type { EscalationPolicy } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { plural } from '@/lib/format';

const REPEAT_LABELS = ["Doesn't repeat", 'Once', 'Twice', '3 times'];

export default function PolicyListPage() {
  const orgId = useOrgId();
  const { can } = useRole();
  const query = usePolicies();

  const columns = useMemo(
    (): Column<EscalationPolicy>[] => [
      { id: 'name', header: 'Name', primary: true, cell: (p) => p.name },
      {
        id: 'levels',
        header: 'Levels',
        align: 'right',
        width: '100px',
        cell: (p) => <span className="mono">{p.levels.length}</span>,
      },
      {
        id: 'repeat',
        header: 'Repeat',
        width: '160px',
        cell: (p) => REPEAT_LABELS[p.repeat],
      },
      {
        id: 'services',
        header: 'Used by',
        width: '180px',
        cell: (p) => (
          <span className={p.services.length ? undefined : 'text-ink-3'}>
            {plural(p.services.length, 'service')}
          </span>
        ),
      },
    ],
    [],
  );

  const action = can('admin') ? (
    <Button asChild variant="primary">
      <Link to={`/orgs/${orgId}/escalation-policies/new`} className="no-underline">
        <Plus aria-hidden />
        New policy
      </Link>
    </Button>
  ) : (
    <Tooltip content="Creating a policy needs the admin role.">
      <span tabIndex={0}>
        <Button variant="primary" icon={<Plus />} disabled>
          New policy
        </Button>
      </span>
    </Tooltip>
  );

  return (
    <>
      <PageHeader title="Escalation policies" actions={action} />
      {query.isPending && <TableSkeleton label="Loading escalation policies" rows={4} />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.data?.length === 0 && (
        <EmptyState action={action}>
          No escalation policies yet. A policy decides who gets paged, and who's next if nobody
          responds.
        </EmptyState>
      )}
      {!!query.data?.length && (
        <DataTable
          ariaLabel="Escalation policies"
          columns={columns}
          data={query.data}
          getRowId={(p) => p.id}
          getRowHref={(p) => `/orgs/${orgId}/escalation-policies/${p.id}`}
        />
      )}
    </>
  );
}
