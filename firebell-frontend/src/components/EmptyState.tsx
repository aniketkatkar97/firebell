import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** One sentence of what this is, one primary action. No illustrations. */
export function EmptyState({
  children,
  action,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'grid justify-items-center gap-3 rounded-md border border-line bg-surface px-6 py-10 text-center',
        className,
      )}
    >
      <p className="max-w-[52ch] text-ink-2">{children}</p>
      {action}
    </div>
  );
}
