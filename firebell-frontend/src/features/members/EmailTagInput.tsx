import { CircleAlert, X } from 'lucide-react';
import { useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { z } from 'zod';
import { fieldStyles } from '@/components/ui/input';
import { cn } from '@/lib/cn';

const emailSchema = z.email();
export const isValidEmail = (value: string) => emailSchema.safeParse(value).success;

const SEPARATORS = /[\s,;]+/;

/**
 * A tag per email. Enter, comma, space or blur turn the text into tags, and pasting a list splits
 * it. Invalid addresses stay as flagged tags, so they can be seen and removed.
 */
export function EmailTagInput({
  value,
  onChange,
  id,
  invalidEmails = [],
  'aria-describedby': describedBy,
  'aria-invalid': ariaInvalid,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  id?: string;
  /** Addresses the server or the form rejected, beyond the format check. */
  invalidEmails?: string[];
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  const [draft, setDraft] = useState('');

  const add = (text: string) => {
    const incoming = text
      .split(SEPARATORS)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (incoming.length) onChange([...new Set([...value, ...incoming])]);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === ';') && draft.trim()) {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text');
    if (SEPARATORS.test(text.trim())) {
      e.preventDefault();
      add(text);
    }
  };

  return (
    <div
      className={cn(
        fieldStyles,
        'flex min-h-8 flex-wrap items-center gap-1 px-1.5 py-1 focus-within:border-brand focus-within:bg-surface',
      )}
    >
      <ul className="contents" aria-label="Addresses to invite">
        {value.map((email) => {
          const bad = !isValidEmail(email) || invalidEmails.includes(email);
          return (
            <li
              key={email}
              className={cn(
                'flex max-w-full items-center gap-1 rounded-xs border py-px pr-0.5 pl-1.5 text-sm',
                bad ? 'border-brand bg-brand-soft text-brand-ink' : 'border-line bg-surface',
              )}
            >
              {bad && <CircleAlert className="size-3.5" aria-label="Problem with this address" />}
              <span className="min-w-0 truncate">{email}</span>
              <button
                type="button"
                aria-label={`Remove ${email}`}
                onClick={() => onChange(value.filter((v) => v !== email))}
                className="grid size-[22px] shrink-0 place-items-center rounded-xs text-ink-3 hover:bg-surface-2 hover:text-ink"
              >
                <X className="size-3" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <input
        id={id}
        type="email"
        multiple
        autoComplete="off"
        placeholder={value.length ? 'Add another' : 'name@company.com, name@company.com'}
        value={draft}
        aria-describedby={describedBy}
        aria-invalid={ariaInvalid}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={() => add(draft)}
        className="h-[22px] min-w-[120px] flex-1 bg-transparent px-1 outline-none"
      />
    </div>
  );
}
