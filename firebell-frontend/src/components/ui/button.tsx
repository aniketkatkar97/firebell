import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { Slot } from 'radix-ui';
import { type ComponentProps, type ReactNode } from 'react';
import { Kbd } from '@/components/Kbd';
import { cn } from '@/lib/cn';

export const buttonStyles = cva(
  'inline-flex shrink-0 items-center justify-center gap-[7px] rounded-sm border text-base font-medium whitespace-nowrap transition-[background-color,border-color,filter] duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-55',
  {
    variants: {
      variant: {
        primary:
          'border-brand bg-brand text-on-brand hover:not-disabled:brightness-106 active:not-disabled:brightness-95',
        secondary:
          'border-line bg-surface text-ink hover:not-disabled:border-ink-3 active:not-disabled:bg-surface-2',
        ghost:
          'border-transparent bg-transparent text-ink-2 hover:not-disabled:bg-surface-2 hover:not-disabled:text-ink',
        destructive:
          'border-line bg-surface text-brand-ink hover:not-disabled:border-brand hover:not-disabled:bg-brand-soft',
      },
      size: {
        default: 'h-8 px-3',
        compact: 'h-7 px-2 text-sm',
        icon: 'size-8',
        'icon-compact': 'size-7',
        touch: 'h-11 px-4',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'default' },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonStyles> & {
    asChild?: boolean;
    icon?: ReactNode;
    /** Shown inside the button on desktop, hidden under 560 px. */
    kbd?: string;
    /** The spinner replaces the icon; width is preserved. */
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild,
  icon,
  kbd,
  loading,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = cn(buttonStyles({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden /> : icon}
      {children}
      {kbd && <Kbd inButton>{kbd}</Kbd>}
    </button>
  );
}
