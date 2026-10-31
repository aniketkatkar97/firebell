import { Command as Cmd } from 'cmdk';
import { Check, ChevronDown } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { fieldStyles } from './input';
import { Popover, PopoverContent, PopoverTrigger } from './menu';

export type ComboOption = {
  value: string;
  label: string;
  group?: string;
  icon?: ReactNode;
  hint?: string;
  disabled?: boolean;
};

export function OptionList({
  options,
  selected,
  onToggle,
  placeholder = 'Search…',
  emptyText = 'No matches.',
}: {
  options: ComboOption[];
  selected: string[];
  onToggle: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  return (
    <Cmd label={placeholder} className="w-full">
      {options.length > 6 && (
        <Cmd.Input
          placeholder={placeholder}
          className="mb-1 h-8 w-full border-b border-line-2 bg-transparent px-2 outline-none"
        />
      )}
      <Cmd.List className="max-h-[260px] overflow-y-auto">
        <Cmd.Empty className="px-2 py-3 text-sm text-ink-3">{emptyText}</Cmd.Empty>
        {groups.map((group) => (
          <Cmd.Group
            key={group}
            heading={group || undefined}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3"
          >
            {options
              .filter((o) => (o.group ?? '') === group)
              .map((o) => (
                <Cmd.Item
                  key={o.value}
                  value={`${o.label} ${o.value}`}
                  disabled={o.disabled}
                  onSelect={() => onToggle(o.value)}
                  className="flex min-h-8 cursor-pointer items-center gap-2 rounded-sm px-2 py-1 data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50 data-[selected=true]:bg-surface-2"
                >
                  <Check
                    className={cn('size-3.5', !selected.includes(o.value) && 'invisible')}
                    aria-hidden
                  />
                  {o.icon}
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="text-xs text-ink-3">{o.hint}</span>}
                </Cmd.Item>
              ))}
          </Cmd.Group>
        ))}
      </Cmd.List>
    </Cmd>
  );
}

/** Searchable single select. */
export function Combobox({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  searchPlaceholder,
  disabled,
  id,
  className,
  'aria-label': ariaLabel,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  options: ComboOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          disabled={disabled}
          className={cn(
            fieldStyles,
            'flex h-8 items-center justify-between gap-2 px-[10px] text-left',
            !current && 'text-ink-3',
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            {current?.icon}
            {current?.label ?? placeholder}
          </span>
          <ChevronDown className="size-3.5 text-ink-3" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-1">
        <OptionList
          options={options}
          selected={value ? [value] : []}
          placeholder={searchPlaceholder}
          onToggle={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Searchable multi select. Trigger shows a summary; the popover stays open between picks. */
export function MultiCombobox({
  value,
  onChange,
  options,
  placeholder = 'Select…',
  disabled,
  id,
  className,
  'aria-label': ariaLabel,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  options: ComboOption[];
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
}) {
  const [open, setOpen] = useState(false);
  const labels = options.filter((o) => value.includes(o.value)).map((o) => o.label);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          disabled={disabled}
          className={cn(
            fieldStyles,
            'flex min-h-8 items-center justify-between gap-2 px-[10px] py-1 text-left',
            labels.length === 0 && 'text-ink-3',
            className,
          )}
        >
          <span className="min-w-0 truncate">{labels.join(', ') || placeholder}</span>
          <ChevronDown className="size-3.5 text-ink-3" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-1">
        <OptionList
          options={options}
          selected={value}
          onToggle={(v) =>
            onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])
          }
        />
      </PopoverContent>
    </Popover>
  );
}
