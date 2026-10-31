import { cn } from '@/lib/cn';

export type IncidentStatus = 'triggered' | 'acknowledged' | 'resolved';
export type ComponentStatus =
  'operational' | 'degraded' | 'partial_outage' | 'major_outage' | 'maintenance';

const incident: Record<IncidentStatus, { label: string; colour: string; marker: string }> = {
  triggered: {
    label: 'Triggered',
    colour: 'text-st-triggered',
    marker: 'rounded-full bg-current animate-pulse-ring',
  },
  acknowledged: {
    label: 'Acknowledged',
    colour: 'text-st-ack',
    marker: 'rounded-[2px] bg-current',
  },
  resolved: {
    label: 'Resolved',
    colour: 'text-st-resolved',
    marker: 'rounded-full border-2 border-current',
  },
};

/** Colour, marker shape and label, always all three. */
export function StatusPill({ status, className }: { status: IncidentStatus; className?: string }) {
  const s = incident[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-[7px] font-medium whitespace-nowrap',
        s.colour,
        className,
      )}
    >
      <i aria-hidden className={cn('size-[9px] shrink-0', s.marker)} />
      {s.label}
    </span>
  );
}

const component: Record<ComponentStatus, { label: string; colour: string; marker: string }> = {
  operational: {
    label: 'Operational',
    colour: 'text-st-resolved',
    marker: 'rounded-full border-2 border-current',
  },
  degraded: { label: 'Degraded', colour: 'text-sev3-fg', marker: 'rounded-[2px] bg-current' },
  partial_outage: {
    label: 'Partial outage',
    colour: 'text-sev2-fg',
    marker: 'rotate-45 rounded-[1px] bg-current',
  },
  major_outage: {
    label: 'Major outage',
    colour: 'text-st-triggered',
    marker: 'rounded-full bg-current',
  },
  maintenance: {
    label: 'Maintenance',
    colour: 'text-info',
    marker:
      'rounded-full border-2 border-current bg-[linear-gradient(90deg,currentColor_50%,transparent_50%)]',
  },
};

export const COMPONENT_STATUS_LABEL: Record<ComponentStatus, string> = {
  operational: component.operational.label,
  degraded: component.degraded.label,
  partial_outage: component.partial_outage.label,
  major_outage: component.major_outage.label,
  maintenance: component.maintenance.label,
};

export function ComponentStatusPill({
  status,
  className,
}: {
  status: ComponentStatus;
  className?: string;
}) {
  const s = component[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-[7px] font-medium whitespace-nowrap',
        s.colour,
        className,
      )}
    >
      <i aria-hidden className={cn('size-[9px] shrink-0', s.marker)} />
      {s.label}
    </span>
  );
}
