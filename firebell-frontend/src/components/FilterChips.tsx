import { Plus, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { OptionList, type ComboOption } from '@/components/ui/combobox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/menu';
import { cn } from '@/lib/cn';

const chipBase =
  'inline-flex min-h-7 items-center gap-1.5 rounded-full border px-[11px] py-1 text-sm transition-colors duration-150';

/** Dashed "+ Filter" that becomes solid with its value and a clear button. */
export function FilterChip({
  label,
  summary,
  onClear,
  children,
  contentClassName,
}: {
  label: string;
  /** The current value. Falsy means unset. */
  summary?: ReactNode;
  onClear?: () => void;
  children: (close: () => void) => ReactNode;
  contentClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const set = Boolean(summary);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <span
        className={cn(
          chipBase,
          'p-0',
          set
            ? 'border-solid border-line bg-surface text-ink'
            : 'border-dashed border-line text-ink-2 hover:border-ink-3 hover:text-ink',
        )}
      >
        <PopoverTrigger
          className={cn(
            'inline-flex min-h-[26px] items-center gap-1 rounded-full pl-[11px]',
            set ? 'pr-1' : 'pr-[11px]',
          )}
        >
          {set ? (
            <>
              {label}: {summary}
            </>
          ) : (
            <>
              <Plus className="size-3" aria-hidden />
              {label}
            </>
          )}
        </PopoverTrigger>
        {set && onClear && (
          <button
            type="button"
            onClick={onClear}
            aria-label={`Clear ${label} filter`}
            className="mr-1 grid size-5 place-items-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <X className="size-3" />
          </button>
        )}
      </span>
      <PopoverContent className={cn('w-[260px] p-1', contentClassName)}>
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  );
}

/** Option-list chip. `multi` keeps the popover open and toggles values. */
export function SelectFilterChip({
  label,
  options,
  value,
  onChange,
  multi,
}: {
  label: string;
  options: ComboOption[];
  value: string[];
  onChange: (value: string[]) => void;
  multi?: boolean;
}) {
  const names = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return (
    <FilterChip
      label={label}
      summary={names.length ? names.join(', ') : undefined}
      onClear={() => onChange([])}
    >
      {(close) => (
        <OptionList
          options={options}
          selected={value}
          placeholder={`Filter by ${label.toLowerCase()}…`}
          onToggle={(v) => {
            if (multi) {
              onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
            } else {
              onChange(value.includes(v) ? [] : [v]);
              close();
            }
          }}
        />
      )}
    </FilterChip>
  );
}

export function FilterChips({
  children,
  label = 'Filters',
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <div role="group" aria-label={label} className="mb-3 flex flex-wrap items-center gap-2">
      {children}
    </div>
  );
}
