import { type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Markdown } from './Markdown';

export type TimelineTone = 'neutral' | 'red' | 'ok' | 'warn';

const tones: Record<TimelineTone, string> = {
  neutral: 'border border-line bg-surface-2 text-ink-2',
  red: 'bg-brand-soft text-brand-ink',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
};

export function Timeline({ className, ...props }: ComponentProps<'ol'>) {
  return <ol className={cn('grid px-3.5 pt-1.5 pb-3.5', className)} {...props} />;
}

/** Mono time column (72 px, 58 px on phones), 22 px icon on a connecting line, then the content. */
export function TimelineItem({
  time,
  dateTime,
  title,
  icon,
  tone = 'neutral',
  children,
  className,
}: {
  time: ReactNode;
  dateTime?: string;
  title?: string;
  icon: ReactNode;
  tone?: TimelineTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <li
      className={cn(
        'relative grid grid-cols-[72px_22px_minmax(0,1fr)] gap-2.5 py-2 max-sm:grid-cols-[58px_22px_minmax(0,1fr)]',
        'before:absolute before:top-7 before:-bottom-2 before:left-[92.5px] before:w-px before:bg-line last:before:hidden max-sm:before:left-[78.5px]',
        className,
      )}
    >
      <time dateTime={dateTime} title={title} className="mono pt-0.5 text-xs text-ink-3">
        {time}
      </time>
      <span
        aria-hidden
        className={cn(
          'relative z-[1] grid size-[22px] place-items-center rounded-full [&>svg]:size-3',
          tones[tone],
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

/** Sentence with the actor in semibold: wrap the actor in `<b>`. */
export function TimelineText({ children }: { children: ReactNode }) {
  return <p className="text-ink-2 [&_b]:font-semibold [&_b]:text-ink">{children}</p>;
}

export function TimelineSub({ children }: { children: ReactNode }) {
  return <div className="text-[12.5px] leading-[18px] text-ink-3">{children}</div>;
}

export function TimelineNote({ markdown }: { markdown: string }) {
  return (
    <div className="mt-1.5 rounded-sm border border-line bg-surface-2 px-[10px] py-2 text-ink">
      <Markdown>{markdown}</Markdown>
    </div>
  );
}
