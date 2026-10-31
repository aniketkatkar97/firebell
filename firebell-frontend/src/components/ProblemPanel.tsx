import { CircleAlert, RotateCw } from 'lucide-react';
import { Link } from 'react-router';
import { toProblem } from '@/api/problem';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { CopyButton } from './CopyButton';

/** Inline error: problem title, detail, copyable requestId, Retry. */
export function ProblemPanel({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const problem = toProblem(error);
  if (problem.status === 404 || problem.type === 'not-found') {
    return <NotFoundPanel className={className} />;
  }
  if (problem.status === 403) {
    return <NoPermissionPanel detail={problem.detail} className={className} />;
  }
  return (
    <div
      role="alert"
      className={cn('grid gap-2 rounded-md border border-line bg-surface p-4', className)}
    >
      <p className="flex items-center gap-2 font-semibold text-brand-ink">
        <CircleAlert aria-hidden />
        {problem.title}
      </p>
      {problem.detail && <p className="text-ink-2">{problem.detail}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {onRetry && (
          <Button size="compact" icon={<RotateCw />} onClick={onRetry}>
            Retry
          </Button>
        )}
        {problem.requestId && (
          <span className="flex items-center gap-1 text-xs text-ink-3">
            Request ID <code className="mono">{problem.requestId}</code>
            <CopyButton value={problem.requestId} label="Copy request ID" />
          </span>
        )}
      </div>
    </div>
  );
}

export function NotFoundPanel({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'grid justify-items-start gap-2 rounded-md border border-line bg-surface p-6',
        className,
      )}
    >
      <h2 className="font-title text-lg">Not found</h2>
      <p className="text-ink-2">This page doesn't exist, or you don't have access to it.</p>
      <Button asChild size="compact">
        <Link to="/">Go to incidents</Link>
      </Button>
    </div>
  );
}

export function NoPermissionPanel({ detail, className }: { detail?: string; className?: string }) {
  return (
    <div className={cn('grid gap-1 rounded-md border border-line bg-surface p-6', className)}>
      <h2 className="font-semibold">You don't have permission to view this</h2>
      <p className="text-ink-2">{detail ?? 'Ask an admin of this organization for access.'}</p>
    </div>
  );
}
