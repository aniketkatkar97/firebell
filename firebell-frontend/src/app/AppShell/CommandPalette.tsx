import { useQuery } from '@tanstack/react-query';
import { Building2, CornerDownRight, Moon, Plus, TriangleAlert, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { searchIncidents } from '@/api/hooks';
import { SeverityBadge } from '@/components/SeverityBadge';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { incidentNumber } from '@/lib/format';
import { toggleTheme } from '@/lib/theme';
import { useRegisteredCommands } from './commands';
import { MAIN_NAV, ORG_NAV } from './nav';
import { useShellData } from './useShellData';

function useDebounced(value: string, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { orgId, memberships } = useShellData();
  const page = useRegisteredCommands();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim().replace(/^inc-/i, ''), 150);
  const incidents = useQuery({
    queryKey: ['org', orgId, 'incidents', 'palette', q],
    enabled: open && q.length > 0,
    queryFn: () => searchIncidents(orgId, q),
    placeholderData: (previous) => previous,
  });

  useEffect(() => {
    if (!open) setSearch('');
  }, [open]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} label="Command palette">
      <CommandInput
        placeholder="Search incidents or jump to…"
        value={search}
        onValueChange={setSearch}
      />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        {page.commands.length > 0 && (
          <CommandGroup heading={page.heading}>
            {page.commands.map((c) => (
              <CommandItem key={c.id} value={`action ${c.label}`} onSelect={() => run(c.run)}>
                <CornerDownRight aria-hidden className="text-ink-3" />
                {c.label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {q && !!incidents.data?.length && (
          <CommandGroup heading="Incidents">
            {incidents.data.map((i) => (
              <CommandItem
                key={i.id}
                // Includes the raw query so cmdk's filter keeps what the server matched.
                value={`incident ${incidentNumber(i.number)} ${i.number} ${i.title} ${search}`}
                onSelect={() => run(() => void navigate(`/orgs/${orgId}/incidents/${i.id}`))}
              >
                <TriangleAlert aria-hidden className="text-ink-3" />
                <SeverityBadge severity={i.severity} />
                <span className="mono text-sm text-ink-2">{incidentNumber(i.number)}</span>
                <span className="min-w-0 flex-1 truncate">{i.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading="Go to">
          {[...MAIN_NAV, ...ORG_NAV].map((item) => (
            <CommandItem
              key={item.path}
              value={`go ${item.label}`}
              onSelect={() => run(() => void navigate(`/orgs/${orgId}/${item.path}`))}
            >
              <item.icon aria-hidden className="text-ink-3" />
              {item.label}
            </CommandItem>
          ))}
          <CommandItem value="go profile" onSelect={() => run(() => void navigate('/me'))}>
            <User aria-hidden className="text-ink-3" />
            Profile
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Switch organization">
          {memberships.map((m) => (
            <CommandItem
              key={m.orgId}
              value={`switch organization ${m.orgName}`}
              onSelect={() => run(() => void navigate(`/orgs/${m.orgId}/incidents`))}
            >
              <Building2 aria-hidden className="text-ink-3" />
              {m.orgName}
            </CommandItem>
          ))}
          <CommandItem
            value="create organization"
            onSelect={() => run(() => void navigate('/orgs/new'))}
          >
            <Plus aria-hidden className="text-ink-3" />
            Create organization
          </CommandItem>
        </CommandGroup>
        <CommandGroup heading="Actions">
          <CommandItem value="toggle theme dark light" onSelect={() => run(toggleTheme)}>
            <Moon aria-hidden className="text-ink-3" />
            Toggle theme
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
