import { Check, CircleX, Circle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useOrgDeletion, useRefreshMemberships } from '@/api/hooks';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

const STEP_LABEL: Record<string, string> = {
  done: 'Done',
  running: 'In progress',
  pending: 'Waiting',
  failed: 'Failed',
};

function StepIcon({ status }: { status: string }) {
  if (status === 'done') return <Check className="text-ok" aria-hidden />;
  if (status === 'running') return <Loader2 className="animate-spin text-ink-2" aria-hidden />;
  if (status === 'failed') return <CircleX className="text-brand-ink" aria-hidden />;
  return <Circle className="text-ink-3" aria-hidden />;
}

/** The deletion saga: one line per step, polled until it ends. */
export function DeletionProgress({ orgName }: { orgName: string }) {
  const navigate = useNavigate();
  const deletion = useOrgDeletion(true);
  const refreshMemberships = useRefreshMemberships();

  if (deletion.isPending) {
    return (
      <div role="status" aria-label="Loading deletion progress" className="grid gap-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  }
  if (deletion.isError) {
    return <ProblemPanel error={deletion.error} onRetry={() => void deletion.refetch()} />;
  }

  const { status, steps } = deletion.data;
  return (
    <div className="grid gap-3">
      <ol aria-label="Deletion steps" className="grid gap-2">
        {steps.map((step) => (
          <li key={step.name} className="flex items-center gap-2.5">
            <StepIcon status={step.status} />
            <span
              className={cn(
                'min-w-0 flex-1',
                step.status === 'pending' ? 'text-ink-2' : 'text-ink',
              )}
            >
              {step.name}
            </span>
            <span className="text-xs text-ink-3">{STEP_LABEL[step.status] ?? step.status}</span>
          </li>
        ))}
      </ol>
      <p role="status" className="text-sm text-ink-2">
        {status === 'running' && `Deleting ${orgName}. You can't stop this now.`}
        {status === 'done' && `${orgName} is deleted.`}
        {status === 'failed' &&
          `Deleting ${orgName} stopped on a failed step. Contact support to finish it.`}
      </p>
      {status === 'done' && (
        <div className="flex justify-end">
          <Button
            variant="primary"
            onClick={() => {
              void refreshMemberships().then(() => navigate('/', { replace: true }));
            }}
          >
            Continue
          </Button>
        </div>
      )}
    </div>
  );
}
