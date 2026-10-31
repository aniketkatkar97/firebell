import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Kbd({
  children,
  inButton,
  className,
}: {
  children: ReactNode;
  /** Inherits the button's colour and hides on small screens. */
  inButton?: boolean;
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        'mono inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-xs border border-b-2 px-[5px] text-2xs font-medium',
        inButton
          ? 'border-current bg-transparent text-inherit opacity-70 max-sm:hidden'
          : 'border-line bg-surface text-ink-2',
        className,
      )}
    >
      {children}
    </kbd>
  );
}
