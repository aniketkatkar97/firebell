import { Moon, Plus } from 'lucide-react';
import { useNavigate } from 'react-router';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { toggleTheme } from '@/lib/theme';
import { MAIN_NAV, ORG_NAV } from './nav';
import { useShellData } from './useShellData';

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { orgId, memberships } = useShellData();
  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} label="Command palette">
      <CommandInput placeholder="Search incidents or jump to…" />
      <CommandList>
        <CommandEmpty>No results.</CommandEmpty>
        <CommandGroup heading="Go to">
          {[...MAIN_NAV, ...ORG_NAV].map((item) => (
            <CommandItem
              key={item.path}
              value={`go ${item.label}`}
              onSelect={() => run(() => navigate(`/orgs/${orgId}/${item.path}`))}
            >
              <item.icon aria-hidden className="text-ink-3" />
              {item.label}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Switch organization">
          {memberships.map((m) => (
            <CommandItem
              key={m.orgId}
              value={`switch ${m.orgName}`}
              onSelect={() => run(() => navigate(`/orgs/${m.orgId}/incidents`))}
            >
              <Plus aria-hidden className="text-ink-3" />
              {m.orgName}
            </CommandItem>
          ))}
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
