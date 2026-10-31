import { cn } from '@/lib/cn';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-xs bg-surface-2', className)} />;
}

/** Table-shaped loading state. */
export function TableSkeleton({ rows = 6, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="overflow-hidden rounded-md border border-line bg-surface"
    >
      <div className="h-8 border-b border-line-2 bg-surface-2" />
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="flex h-11 items-center gap-4 border-b border-line-2 px-3 last:border-0"
        >
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 w-1/5" />
          <Skeleton className="ml-auto h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Timeline-shaped loading state. */
export function TimelineSkeleton({ items = 4 }: { items?: number }) {
  return (
    <div role="status" aria-label="Loading timeline" className="grid gap-4 p-4">
      {Array.from({ length: items }, (_, i) => (
        <div key={i} className="grid grid-cols-[72px_22px_1fr] items-start gap-2.5">
          <Skeleton className="mt-1 h-3 w-14" />
          <Skeleton className="size-[22px] rounded-full" />
          <div className="grid gap-1.5">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Stacked panel placeholder for forms and cards. */
export function PanelSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="grid gap-3 rounded-md border border-line bg-surface p-4"
    >
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-4', i % 2 ? 'w-1/2' : 'w-3/4')} />
      ))}
    </div>
  );
}
