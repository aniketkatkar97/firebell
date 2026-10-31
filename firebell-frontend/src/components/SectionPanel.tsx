import { type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** A titled panel for settings and forms. `danger` isolates destructive actions. */
export function SectionPanel({
  title,
  description,
  actions,
  footer,
  danger,
  flush,
  className,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Top-right, beside the title. */
  actions?: ReactNode;
  /** Bottom bar, right-aligned: the primary action goes here. */
  footer?: ReactNode;
  danger?: boolean;
  /** No body padding, for lists that run to the panel's edge. */
  flush?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      className={cn(
        'min-w-0 rounded-md border bg-surface',
        danger ? 'border-brand' : 'border-line',
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 pt-3.5 pb-3">
        <div className="grid min-w-0 flex-1 basis-[240px] gap-0.5">
          <h2 className={cn('font-semibold', danger && 'text-brand-ink')}>{title}</h2>
          {description && <p className="text-sm text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && (
        <div className={cn(flush ? 'border-t border-line-2' : 'px-4 pb-4')}>{children}</div>
      )}
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-2 px-4 py-3">
          {footer}
        </div>
      )}
    </section>
  );
}
