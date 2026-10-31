import { useMemo, type ComponentProps } from 'react';
import { Tooltip } from '@/components/ui/menu';
import { formatAge, formatCountdown, formatDuration } from '@/lib/format';
import { formatFullTimestamp, secondsSince, secondsUntil } from '@/lib/time';
import { cn } from '@/lib/cn';
import { useNow } from '@/lib/useNow';

type Variant = 'age' | 'duration' | 'ago';

function format(seconds: number, variant: Variant) {
  if (variant === 'age') return formatAge(seconds);
  if (variant === 'duration') return formatDuration(seconds);
  return seconds < 60 ? 'just now' : `${formatAge(seconds)} ago`;
}

function FullTimestamp({ iso }: { iso: string }) {
  const { local, utc } = useMemo(() => formatFullTimestamp(iso), [iso]);
  return (
    <span className="mono grid gap-0.5">
      <span>{local}</span>
      <span className="text-ink-3">{utc}</span>
    </span>
  );
}

function Live({ iso, variant }: { iso: string; variant: Variant }) {
  // Ticks every second under 1 h, every minute after.
  const granularity = secondsSince(iso) < 3600 ? 1000 : 60_000;
  const now = useNow(granularity);
  return <>{format(secondsSince(iso, Math.max(now, 0)), variant)}</>;
}

/** Elapsed time since `iso`, with the exact time in a tooltip in the viewer's zone and UTC. */
export function RelativeTime({
  iso,
  live,
  variant = 'age',
  until,
  className,
  ...props
}: {
  iso: string;
  live?: boolean;
  variant?: Variant;
  /** Freeze the timer at this moment (a resolved incident's duration). */
  until?: string | null;
} & Omit<ComponentProps<'time'>, 'dateTime'>) {
  const frozen = until ? secondsSince(iso, Date.parse(until)) : null;
  return (
    <Tooltip content={<FullTimestamp iso={iso} />}>
      <time dateTime={iso} tabIndex={0} className={cn('mono', className)} {...props}>
        {frozen !== null ? (
          format(frozen, variant)
        ) : live ? (
          <Live iso={iso} variant={variant} />
        ) : (
          format(secondsSince(iso), variant)
        )}
      </time>
    </Tooltip>
  );
}

/** Live countdown to `iso`: "9:48". */
export function Countdown({ iso, className }: { iso: string; className?: string }) {
  const now = useNow(1000);
  return (
    <time dateTime={iso} className={cn('mono', className)}>
      {formatCountdown(secondsUntil(iso, now))}
    </time>
  );
}
