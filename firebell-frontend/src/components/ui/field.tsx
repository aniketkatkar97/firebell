import { CircleAlert } from 'lucide-react';
import { cloneElement, useId, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

type ChildProps = {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
};

/** Label above, helper below in ink-3, error in brand-ink with an icon. */
export function Field({
  label,
  helper,
  error,
  required,
  className,
  children,
}: {
  label: ReactNode;
  helper?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactElement<ChildProps>;
}) {
  const id = useId();
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;
  const describedBy = [error && errorId, helper && helperId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={cn('grid gap-1', className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {cloneElement(children, {
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
        'aria-required': required || undefined,
      })}
      {helper && (
        <p id={helperId} className="text-xs text-ink-3">
          {helper}
        </p>
      )}
      {error && <FormError id={errorId}>{error}</FormError>}
    </div>
  );
}

export function FormError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-1 text-xs text-brand-ink">
      <CircleAlert className="mt-px size-3.5" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
