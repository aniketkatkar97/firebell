import { Link } from 'react-router';
import type { IncidentSummary } from '@/api/types';
import { PersonLabel } from '@/components/Avatar';
import { Countdown, RelativeTime } from '@/components/RelativeTime';
import { SeverityBadge } from '@/components/SeverityBadge';
import { StatusPill } from '@/components/StatusPill';
import { Checkbox } from '@/components/ui/form-controls';
import { cn } from '@/lib/cn';
import { incidentNumber, plural } from '@/lib/format';

export function EscalationHint({ incident }: { incident: IncidentSummary }) {
  if (incident.status !== 'triggered') return null;
  if (incident.escalation.exhausted) {
    return <div className="mono text-xs text-st-triggered">Escalation exhausted</div>;
  }
  if (!incident.escalation.nextAt) return null;
  return (
    <div className="mono text-xs text-st-triggered">
      L{incident.escalation.currentLevel + 1} in <Countdown iso={incident.escalation.nextAt} />
    </div>
  );
}

const titleLink =
  'block truncate font-medium text-ink no-underline after:absolute after:inset-0 after:content-[""] hover:underline focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand';

export function IncidentRow({
  incident,
  href,
  selected,
  onSelect,
  fresh,
  dim,
  selectable,
}: {
  incident: IncidentSummary;
  href: string;
  selected: boolean;
  onSelect: (checked: boolean) => void;
  fresh: boolean;
  dim?: boolean;
  selectable: boolean;
}) {
  const number = incidentNumber(incident.number);
  return (
    <tr
      className={cn(
        'relative border-b border-line-2 transition-colors duration-150 last:border-0 hover:bg-surface-2',
        fresh && 'animate-fresh',
      )}
    >
      <td className="w-9 pl-3.5">
        {selectable && (
          <Checkbox
            className="relative z-[1]"
            aria-label={`Select ${number}`}
            checked={selected}
            onCheckedChange={(v) => onSelect(v === true)}
          />
        )}
      </td>
      <td className="w-[62px] px-1.5 py-2.5">
        <SeverityBadge severity={incident.severity} />
      </td>
      <td className="mono w-[86px] px-1.5 text-sm font-medium text-ink-2">{number}</td>
      <td className="min-w-0 px-1.5 py-2.5">
        <Link to={href} className={cn(titleLink, dim && 'text-ink-2')}>
          {incident.title}
        </Link>
        <div className="truncate text-[12.5px] leading-[18px] text-ink-3">
          {incident.service.name}
          {incident.service.teamName && ` · ${incident.service.teamName}`}
        </div>
      </td>
      <td className="w-[160px] px-1.5">
        <StatusPill status={incident.status} />
        <EscalationHint incident={incident} />
      </td>
      <td className="w-[160px] px-1.5 text-ink-2">
        <PersonLabel user={incident.assignee} className="max-w-[150px]" />
      </td>
      <td className="mono w-[56px] px-1.5 text-right text-ink-2">{incident.alertCount}</td>
      <td className="w-[76px] pr-3.5 pl-1.5 text-right text-ink-2">
        <RelativeTime iso={incident.createdAt} live className="relative z-[1]" />
      </td>
    </tr>
  );
}

export function IncidentCard({
  incident,
  href,
  fresh,
}: {
  incident: IncidentSummary;
  href: string;
  fresh: boolean;
}) {
  return (
    <li>
      <Link
        to={href}
        className={cn(
          'grid gap-1.5 rounded-md border border-line bg-surface px-3.5 py-3 text-inherit no-underline',
          fresh && 'animate-fresh',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <SeverityBadge severity={incident.severity} />
            <span className="mono text-sm text-ink-2">{incidentNumber(incident.number)}</span>
          </span>
          <span className="text-right">
            <StatusPill status={incident.status} />
          </span>
        </div>
        <div className="font-medium">{incident.title}</div>
        <EscalationHint incident={incident} />
        <div className="flex justify-between gap-2.5 text-[12.5px] text-ink-3">
          <span className="min-w-0 truncate">
            {incident.service.name} · {incident.assignee?.name ?? 'unassigned'}
          </span>
          <span className="mono shrink-0">
            <RelativeTime iso={incident.createdAt} live tabIndex={-1} /> ·{' '}
            {plural(incident.alertCount, 'alert')}
          </span>
        </div>
      </Link>
    </li>
  );
}
