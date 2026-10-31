import type { Postmortem } from '@/api/types';
import { cn } from '@/lib/cn';
import { STATUS_LABEL } from './model';

const CHIP: Record<Postmortem['status'], { box: string; marker: string }> = {
  draft: { box: 'bg-surface-2', marker: 'rounded-full border-2 border-ink-3' },
  in_review: { box: 'bg-warn-soft', marker: 'rounded-[2px] bg-warn' },
  published: { box: 'bg-ok-soft', marker: 'rounded-full bg-ok' },
};

/** Colour, marker shape and label. The text stays in ink so it passes on every soft background. */
export function PostmortemStatusChip({ status }: { status: Postmortem['status'] }) {
  const chip = CHIP[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap text-ink',
        chip.box,
      )}
    >
      <i aria-hidden className={cn('size-2 shrink-0', chip.marker)} />
      {STATUS_LABEL[status]}
    </span>
  );
}
