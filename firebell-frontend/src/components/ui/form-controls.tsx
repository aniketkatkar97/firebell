import { Check, ChevronDown, Minus } from 'lucide-react';
import { Checkbox as C, RadioGroup as R, Select as S, Switch as W } from 'radix-ui';
import { type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { fieldStyles } from './input';

export function Checkbox({ className, ...props }: ComponentProps<typeof C.Root>) {
  return (
    <C.Root
      className={cn(
        'relative grid size-4 shrink-0 place-items-center rounded-xs border border-ink-3 bg-surface before:absolute before:-inset-1 data-[state=checked]:border-brand data-[state=checked]:bg-brand data-[state=checked]:text-on-brand data-[state=indeterminate]:border-brand data-[state=indeterminate]:bg-brand data-[state=indeterminate]:text-on-brand disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <C.Indicator>
        {props.checked === 'indeterminate' ? (
          <Minus className="size-3" strokeWidth={3} />
        ) : (
          <Check className="size-3" strokeWidth={3} />
        )}
      </C.Indicator>
    </C.Root>
  );
}

export function Switch({ className, ...props }: ComponentProps<typeof W.Root>) {
  return (
    <W.Root
      className={cn(
        'h-5 w-9 shrink-0 rounded-full border border-line bg-surface-2 transition-colors duration-150 data-[state=checked]:border-brand data-[state=checked]:bg-brand disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <W.Thumb className="block size-4 translate-x-[1px] rounded-full bg-ink-3 transition-transform duration-150 data-[state=checked]:translate-x-[17px] data-[state=checked]:bg-on-brand" />
    </W.Root>
  );
}

export type SelectOption = { value: string; label: ReactNode; disabled?: boolean };

export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  className,
  disabled,
  id,
  name,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: {
  value: string | undefined;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  return (
    <S.Root value={value} onValueChange={onValueChange} disabled={disabled} name={name}>
      <S.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={cn(
          fieldStyles,
          'flex h-8 items-center justify-between gap-2 px-[10px] text-left data-[placeholder]:text-ink-3',
          className,
        )}
      >
        <S.Value placeholder={placeholder} />
        <S.Icon>
          <ChevronDown className="size-3.5 text-ink-3" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={4}
          className="z-[60] max-h-[320px] min-w-[var(--radix-select-trigger-width)] animate-in overflow-hidden rounded-md border border-line bg-surface shadow-pop"
        >
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className="relative flex min-h-8 cursor-pointer items-center rounded-sm py-1 pr-2 pl-7 outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-surface-2"
              >
                <S.ItemIndicator className="absolute left-2">
                  <Check className="size-3.5" />
                </S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

/** Segmented control. A radio group under the hood, so arrow keys move the selection. */
export function Segmented<V extends string>({
  value,
  onChange,
  options,
  'aria-label': ariaLabel,
  className,
  disabled,
}: {
  value: V;
  onChange: (value: V) => void;
  options: { value: V; label: ReactNode; description?: string }[];
  'aria-label': string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <R.Root
      value={value}
      onValueChange={(v) => onChange(v as V)}
      aria-label={ariaLabel}
      orientation="horizontal"
      disabled={disabled}
      className={cn('inline-flex overflow-hidden rounded-sm border border-line', className)}
    >
      {options.map((o) => (
        <R.Item
          key={o.value}
          value={o.value}
          title={o.description}
          className="min-h-7 flex-1 border-r border-line px-[10px] py-1 text-sm whitespace-nowrap text-ink-2 transition-colors duration-150 last:border-r-0 hover:bg-surface-2 focus-visible:-outline-offset-2 data-[state=checked]:bg-surface-2 data-[state=checked]:font-medium data-[state=checked]:text-ink disabled:cursor-not-allowed disabled:opacity-60"
        >
          {o.label}
        </R.Item>
      ))}
    </R.Root>
  );
}
