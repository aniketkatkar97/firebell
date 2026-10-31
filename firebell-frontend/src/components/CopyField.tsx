import { useId } from 'react';
import { CopyButton } from './CopyButton';

/** Read-only value in a well with a copy button. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex min-w-0 items-center gap-1 rounded-sm border border-line bg-sunken py-0.5 pr-0.5 pl-[10px]">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="mono min-w-0 flex-1 truncate border-0 bg-transparent text-sm outline-none"
        />
        <CopyButton value={value} label={`Copy ${label.toLowerCase()}`} />
      </div>
    </div>
  );
}

/** Multi-line code block with a copy button. */
export function CodeSnippet({ code, label = 'Copy snippet' }: { code: string; label?: string }) {
  return (
    <div className="relative min-w-0 rounded-sm border border-line bg-sunken">
      <div className="absolute top-1 right-1">
        <CopyButton value={code} label={label} />
      </div>
      <pre
        tabIndex={0}
        className="mono overflow-x-auto p-3 pr-10 text-xs leading-5 text-ink"
        aria-label={label.replace(/^Copy /, '')}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
