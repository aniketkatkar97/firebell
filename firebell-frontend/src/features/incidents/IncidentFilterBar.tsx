import { DateTime } from 'luxon';
import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMembers, useServices, useTeams } from '@/api/hooks';
import { FilterChip, FilterChips, SelectFilterChip } from '@/components/FilterChips';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { formatDate, isoToLocalInput, localInputToIso, viewerZone } from '@/lib/time';
import type { useIncidentFilters } from './filters';

const PRESETS = [
  { label: 'Last 24 hours', hours: 24 },
  { label: 'Last 7 days', hours: 24 * 7 },
  { label: 'Last 30 days', hours: 24 * 30 },
];

export function DateChip({
  from,
  to,
  onChange,
}: {
  from?: string;
  to?: string;
  onChange: (from: string | undefined, to: string | undefined) => void;
}) {
  const zone = viewerZone();
  const summary = from
    ? `${formatDate(from)}${to ? ` to ${formatDate(to)}` : ' onward'}`
    : to
      ? `until ${formatDate(to)}`
      : undefined;
  return (
    <FilterChip
      label="Date"
      summary={summary}
      onClear={() => onChange(undefined, undefined)}
      contentClassName="p-2"
    >
      {(close) => (
        <div className="grid gap-2">
          <div className="grid gap-1">
            {PRESETS.map((p) => (
              <Button
                key={p.label}
                variant="ghost"
                size="compact"
                className="justify-start"
                onClick={() => {
                  onChange(DateTime.utc().minus({ hours: p.hours }).toISO()!, undefined);
                  close();
                }}
              >
                {p.label}
              </Button>
            ))}
          </div>
          <Field label="From">
            <Input
              type="datetime-local"
              value={from ? isoToLocalInput(from, zone) : ''}
              onChange={(e) =>
                onChange(e.target.value ? localInputToIso(e.target.value, zone) : undefined, to)
              }
            />
          </Field>
          <Field label="To">
            <Input
              type="datetime-local"
              value={to ? isoToLocalInput(to, zone) : ''}
              onChange={(e) =>
                onChange(from, e.target.value ? localInputToIso(e.target.value, zone) : undefined)
              }
            />
          </Field>
        </div>
      )}
    </FilterChip>
  );
}

export function IncidentFilterBar({ state }: { state: ReturnType<typeof useIncidentFilters> }) {
  const { filters, setFilter, setRange } = state;
  const services = useServices();
  const teams = useTeams();
  const members = useMembers();
  const [q, setQ] = useState(filters.q ?? '');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => setQ(filters.q ?? ''), [filters.q]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <FilterChips label="Incident filters">
      <SelectFilterChip
        multi
        label="Severity"
        value={filters.severity?.split(',') ?? []}
        onChange={(v) => setFilter('severity', v.join(',') || undefined)}
        options={['SEV1', 'SEV2', 'SEV3', 'SEV4'].map((s) => ({ value: s, label: s }))}
      />
      <SelectFilterChip
        label="Service"
        value={filters.serviceId ? [filters.serviceId] : []}
        onChange={(v) => setFilter('serviceId', v[0])}
        options={(services.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
      />
      <SelectFilterChip
        label="Team"
        value={filters.teamId ? [filters.teamId] : []}
        onChange={(v) => setFilter('teamId', v[0])}
        options={(teams.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
      />
      <SelectFilterChip
        label="Assignee"
        value={filters.assigneeId ? [filters.assigneeId] : []}
        onChange={(v) => setFilter('assigneeId', v[0])}
        options={[
          { value: 'me', label: 'Me' },
          { value: 'unassigned', label: 'Unassigned' },
          ...(members.data ?? []).map((m) => ({ value: m.user.id, label: m.user.name })),
        ]}
      />
      <DateChip from={filters.from} to={filters.to} onChange={setRange} />
      <label className="relative ml-auto w-[240px] max-sm:ml-0 max-sm:w-full">
        <span className="sr-only">Search incidents</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <Input
          data-page-search
          type="search"
          placeholder="Search by title or number"
          className="pl-8"
          value={q}
          onChange={(e) => {
            const value = e.target.value;
            setQ(value);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setFilter('q', value.trim() || undefined), 300);
          }}
        />
      </label>
    </FilterChips>
  );
}
