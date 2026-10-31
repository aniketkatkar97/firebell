import { Bell, CircleCheck, TriangleAlert, Wrench } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ComponentStatus, PublicStatus } from '@/api/types';
import { COMPONENT_STATUS_LABEL, ComponentStatusPill } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/format';
import { formatDateTime } from '@/lib/time';
import { averageUptime, formatDay, type UptimeDay } from './statusModel';

export const SUBSCRIBE_INPUT_ID = 'status-subscribe-email';

export type StatusViewComponent = {
  name: string;
  status: ComponentStatus;
  /** Undefined while the history loads. */
  days?: UptimeDay[];
};

const BAR_COLOUR: Record<ComponentStatus, string> = {
  operational: 'bg-st-resolved',
  degraded: 'bg-sev3-fg',
  partial_outage: 'bg-sev2-fg',
  major_outage: 'bg-st-triggered',
  maintenance: 'bg-info',
};

// Solid by worst status. The -fg tokens are the only solid orange, amber and blue in the system.
const BANNER: Record<ComponentStatus, string> = {
  operational: 'border border-line bg-ok-soft text-ink',
  degraded: 'bg-sev3-fg text-surface',
  partial_outage: 'bg-sev2-fg text-surface',
  major_outage: 'bg-sev1-bg text-sev1-fg',
  maintenance: 'bg-info text-surface',
};

const PHASE_LABEL: Record<
  PublicStatus['activeIncidents'][number]['updates'][number]['phase'],
  string
> = {
  investigating: 'Investigating',
  identified: 'Identified',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

function bannerText(overall: ComponentStatus, components: StatusViewComponent[]) {
  if (overall === 'operational') return 'All systems operational';
  const names = components.filter((c) => c.status === overall).map((c) => c.name);
  const label = COMPONENT_STATUS_LABEL[overall];
  return names.length ? `${label}: ${names.join(', ')}` : label;
}

function StatusBanner({
  overall,
  components,
}: {
  overall: ComponentStatus;
  components: StatusViewComponent[];
}) {
  const Icon =
    overall === 'operational' ? CircleCheck : overall === 'maintenance' ? Wrench : TriangleAlert;
  return (
    <div
      role="status"
      className={cn(
        'mb-[22px] flex items-center gap-3 rounded-md px-4 py-3.5 font-semibold',
        BANNER[overall],
      )}
    >
      <Icon aria-hidden className={cn('shrink-0', overall === 'operational' && 'text-ok')} />
      {bannerText(overall, components)}
    </div>
  );
}

function dayText(day: UptimeDay) {
  return `${formatDay(day.date)}: ${day.uptimePct}% uptime, ${COMPONENT_STATUS_LABEL[day.worst]}`;
}

/**
 * One tab stop for the whole row, with the arrow keys moving between days, so a keyboard user
 * doesn't tab through 90 stops per component. Pointer and keyboard share one tooltip.
 */
function UptimeBars({ name, days }: { name: string; days: UptimeDay[] }) {
  const [active, setActive] = useState<number | null>(null);
  const focused = useRef(false);
  const last = days.length - 1;

  const onPointer = (e: { clientX: number; currentTarget: HTMLElement }) => {
    const box = e.currentTarget.getBoundingClientRect();
    const index = Math.floor(((e.clientX - box.left) / box.width) * days.length);
    setActive(Math.min(last, Math.max(0, index)));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const current = active ?? last;
    const next: Record<string, number> = {
      ArrowLeft: Math.max(0, current - 1),
      ArrowDown: Math.max(0, current - 1),
      ArrowRight: Math.min(last, current + 1),
      ArrowUp: Math.min(last, current + 1),
      Home: 0,
      End: last,
    };
    const target = next[e.key];
    if (target !== undefined) {
      e.preventDefault();
      setActive(target);
    } else if (e.key === 'Escape') {
      setActive(null);
    }
  };

  const day = active === null ? null : days[active];
  const position = active === null ? 0 : (active + 0.5) / days.length;

  return (
    <div className="relative">
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${name} daily uptime`}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={active ?? last}
        aria-valuetext={dayText(days[active ?? last]!)}
        onKeyDown={onKeyDown}
        onFocus={() => {
          focused.current = true;
          setActive((a) => a ?? last);
        }}
        onBlur={() => {
          focused.current = false;
          setActive(null);
        }}
        onPointerDown={onPointer}
        onPointerMove={onPointer}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && !focused.current) setActive(null);
        }}
        className="grid h-[30px] touch-pan-y gap-px sm:gap-0.5"
        style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      >
        {days.map((d, i) => (
          <span
            key={d.date}
            className={cn(
              'rounded-[2px]',
              BAR_COLOUR[d.worst],
              i === active && 'outline-1 outline-offset-1 outline-ink',
            )}
          />
        ))}
      </div>
      {day && (
        <div
          aria-hidden
          data-testid="uptime-tooltip"
          style={{ left: `${position * 100}%` }}
          className={cn(
            'pointer-events-none absolute bottom-full z-10 mb-1.5 grid w-max gap-0.5 rounded-sm border border-line bg-surface px-2 py-1.5 text-xs shadow-pop',
            position < 0.25 ? '' : position > 0.75 ? '-translate-x-full' : '-translate-x-1/2',
          )}
        >
          <span className="font-medium text-ink">{formatDay(day.date)}</span>
          <span className="mono text-ink-2">{day.uptimePct}% uptime</span>
          <ComponentStatusPill status={day.worst} className="text-xs" />
        </div>
      )}
    </div>
  );
}

function uptimeSummary(name: string, days: UptimeDay[], average: string | null) {
  const bad = days.filter((d) => d.worst !== 'operational');
  const head = `${name}: ${average}% uptime over ${plural(days.length, 'day')}.`;
  if (bad.length === 0) return `${head} No issues recorded.`;
  const recent = bad.slice(-10).reverse();
  const list = recent
    .map((d) => `${formatDay(d.date)}, ${COMPONENT_STATUS_LABEL[d.worst]}, ${d.uptimePct}%`)
    .join('; ');
  return `${head} ${plural(bad.length, 'day')} with issues. Most recent: ${list}.`;
}

function ComponentRow({ component }: { component: StatusViewComponent }) {
  const { name, status, days } = component;
  const average = days ? averageUptime(days) : null;
  return (
    <div className="border-b border-line-2 px-4 py-3.5 last:border-0">
      <div className="mb-2.5 flex items-center justify-between gap-2.5 font-medium">
        <span className="min-w-0 break-words">{name}</span>
        <ComponentStatusPill status={status} />
      </div>
      {!days && <Skeleton className="h-[30px] w-full" />}
      {days && days.length > 0 && (
        <>
          <UptimeBars name={name} days={days} />
          <p className="sr-only">{uptimeSummary(name, days, average)}</p>
          <div
            aria-hidden
            className="mt-1.5 flex justify-between gap-2 text-xs whitespace-nowrap text-ink-3"
          >
            <span>{days.length} days ago</span>
            <span className="mono">{average}% uptime</span>
            <span>Today</span>
          </div>
        </>
      )}
    </div>
  );
}

const card = 'mb-[22px] rounded-md border border-line bg-surface';

/**
 * The public page, free of API calls so the editor can render it from unsaved values. The subscribe
 * form is a slot: the real page passes a working one, the preview an inert one.
 */
export function StatusPageView({
  title,
  overall,
  components,
  activeIncidents,
  updatedAt,
  subscribe,
  preview,
}: {
  title: string;
  overall: ComponentStatus;
  components: StatusViewComponent[];
  activeIncidents: PublicStatus['activeIncidents'];
  updatedAt?: string;
  subscribe: ReactNode;
  /** Rendered inside the app, where the page already has an h1. */
  preview?: boolean;
}) {
  const Title = preview ? 'p' : 'h1';
  const Heading = preview ? 'h3' : 'h2';
  return (
    <div className={cn('mx-auto max-w-[820px]', preview ? 'p-4' : 'px-5 pt-9 pb-12')}>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Title className="font-title min-w-0 text-[22px] leading-7 break-words">{title}</Title>
        <Button
          icon={<Bell />}
          onClick={() => document.getElementById(SUBSCRIBE_INPUT_ID)?.focus()}
        >
          Subscribe to updates
        </Button>
      </header>

      <StatusBanner overall={overall} components={components} />

      {activeIncidents.map((incident) => (
        <section
          key={`${incident.title}-${incident.startedAt}`}
          className={cn(card, 'p-4')}
          aria-label={incident.title}
        >
          <Heading className="mb-2.5 text-[17px] leading-6 font-semibold">{incident.title}</Heading>
          {incident.updates.map((update) => (
            <div
              key={`${update.at}-${update.phase}`}
              className="grid gap-2.5 border-t border-line-2 py-2 min-[560px]:grid-cols-[110px_minmax(0,1fr)]"
            >
              <b className="text-sm font-semibold">{PHASE_LABEL[update.phase]}</b>
              <div>
                <p>{update.message}</p>
                <p className="mono text-xs text-ink-3">{formatDateTime(update.at)}</p>
              </div>
            </div>
          ))}
        </section>
      ))}

      <section className={card} aria-label="Components">
        {components.map((c) => (
          <ComponentRow key={c.name} component={c} />
        ))}
        {components.length === 0 && (
          <p className="px-4 py-3.5 text-ink-3">No components have been added yet.</p>
        )}
      </section>

      <section className={cn(card, 'p-4')}>
        <Heading className="mb-2.5 text-[17px] leading-6 font-semibold">
          Get updates by email
        </Heading>
        {subscribe}
      </section>

      <p className="text-center text-xs text-ink-3">
        {updatedAt && (
          <>
            Updated <span className="mono">{formatDateTime(updatedAt)}</span> ·{' '}
          </>
        )}
        Powered by Firebell
      </p>
    </div>
  );
}

export const subscribeHint = "We'll send a confirmation link first. Unsubscribe from any email.";

/** The subscribe form as it looks to visitors, for the editor's preview. */
export function SubscribePreview() {
  const id = useId();
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <label htmlFor={id} className="sr-only">
          Email address (preview)
        </label>
        <Input
          id={id}
          disabled
          placeholder="you@company.com"
          className="min-w-[200px] flex-1 bg-surface"
        />
        <Button variant="primary" disabled>
          Subscribe
        </Button>
      </div>
      <p className="mt-2 text-xs text-ink-3">{subscribeHint}</p>
    </>
  );
}
