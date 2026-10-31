import { type ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export const fieldStyles =
  'w-full rounded-sm border border-line bg-surface-2 text-base text-ink transition-colors duration-150 ease-out hover:border-ink-3 focus-visible:border-brand focus-visible:bg-surface disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-brand';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldStyles, 'h-8 px-[10px]', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(fieldStyles, 'min-h-16 px-[10px] py-2 resize-y', className)}
      {...props}
    />
  );
}
