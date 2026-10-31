import {
  ChevronDown,
  Keyboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  User,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from '@/components/ui/menu';
import { cn } from '@/lib/cn';
import { setTheme, useTheme, type ThemePreference } from '@/lib/theme';
import { MAIN_NAV, ORG_NAV, type NavItem } from './nav';
import { useShellData } from './useShellData';

function NavEntry({
  item,
  orgId,
  count,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  orgId: string;
  count?: number;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const link = (
    <NavLink
      to={`/orgs/${orgId}/${item.path}`}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          'relative flex min-h-[34px] items-center gap-2.5 rounded-sm px-2.5 py-[7px] font-medium no-underline transition-colors duration-150',
          isActive
            ? 'bg-brand-soft text-brand-ink'
            : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
          collapsed && 'justify-center px-0',
        )
      }
    >
      <item.icon aria-hidden />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
      {count !== undefined && count > 0 && (
        <span
          aria-label={`${count} ${item.badge === 'postmortems' ? 'overdue' : 'triggered'}`}
          className={cn(
            'mono rounded-full bg-brand px-[7px] text-2xs leading-[18px] font-semibold text-on-brand',
            collapsed && 'absolute -top-0.5 -right-0.5 px-[5px]',
          )}
        >
          {count}
        </span>
      )}
    </NavLink>
  );
  return collapsed ? (
    <Tooltip content={item.label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function OrgSwitcher({ collapsed }: { collapsed: boolean }) {
  const { memberships, orgId } = useShellData();
  const navigate = useNavigate();
  const current = memberships.find((m) => m.orgId === orgId) ?? memberships[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          collapsed ? `Switch organization. Current: ${current?.orgName ?? 'none'}` : undefined
        }
        className={cn(
          'flex min-h-[34px] items-center justify-between gap-2 rounded-sm border border-line bg-surface-2 px-2.5 py-[7px] text-left font-medium hover:border-ink-3',
          collapsed && 'justify-center px-0',
        )}
      >
        {collapsed ? (
          <span aria-hidden>{current?.orgName.slice(0, 2)}</span>
        ) : (
          <>
            <span className="min-w-0 truncate">
              {current?.orgName}{' '}
              <small className="text-xs font-normal text-ink-3">· {current?.role}</small>
            </span>
            <ChevronDown className="size-3.5 text-ink-3" aria-hidden />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[212px]">
        <DropdownMenuLabel>Your organizations</DropdownMenuLabel>
        {memberships.map((m) => (
          <DropdownMenuItem key={m.orgId} onSelect={() => navigate(`/orgs/${m.orgId}/incidents`)}>
            <span className="flex-1">{m.orgName}</span>
            <span className="text-xs text-ink-3">{m.role}</span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => navigate('/orgs/new')}>
          <Plus aria-hidden />
          Create organization
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ collapsed, onShortcuts }: { collapsed: boolean; onShortcuts: () => void }) {
  const { me, logout } = useShellData();
  const theme = useTheme();
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={collapsed ? 'Account menu' : undefined}
        className={cn(
          'flex w-full items-center gap-2.5 rounded-sm p-2 text-left hover:bg-surface-2',
          collapsed && 'justify-center p-1',
        )}
      >
        <Avatar user={me} decorative />
        {!collapsed && (
          <span className="grid min-w-0">
            <span className="truncate font-medium">{me.name}</span>
            <span className="truncate text-xs text-ink-3">{me.email}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-[212px]">
        <DropdownMenuItem onSelect={() => navigate('/me')}>
          <User aria-hidden />
          Profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Theme</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemePreference)}>
          <DropdownMenuRadioItem value="light">Light</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">System</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onShortcuts}>
          <Keyboard aria-hidden />
          Keyboard shortcuts
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={logout}>
          <LogOut aria-hidden />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Sidebar({
  collapsed = false,
  onToggleCollapsed,
  onNavigate,
  onShortcuts,
}: {
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  onNavigate?: () => void;
  onShortcuts: () => void;
}) {
  const { orgId, triggeredCount, overduePostmortems, canSeeAudit } = useShellData();
  const counts = { incidents: triggeredCount, postmortems: overduePostmortems };
  return (
    <div className="flex h-full min-h-0 flex-col gap-3.5 bg-surface px-2.5 py-3.5">
      <div className={cn('flex items-center justify-between', collapsed && 'justify-center')}>
        <Link
          to={`/orgs/${orgId}/incidents`}
          onClick={onNavigate}
          className="flex items-center gap-2 px-2 py-1 no-underline"
          aria-label="Firebell home"
        >
          <span aria-hidden className="size-[9px] rounded-full bg-brand ring-4 ring-brand-soft" />
          {!collapsed && (
            <span className="font-display text-[18px] font-extrabold tracking-[-.01em]">
              Firebell
            </span>
          )}
        </Link>
        {onToggleCollapsed && !collapsed && (
          <Button
            variant="ghost"
            size="icon-compact"
            aria-label="Collapse sidebar"
            onClick={onToggleCollapsed}
          >
            <PanelLeftClose />
          </Button>
        )}
      </div>
      <OrgSwitcher collapsed={collapsed} />
      <nav
        aria-label="Main"
        className="grid min-h-0 flex-1 content-start gap-px overflow-y-auto p-0.5"
      >
        {MAIN_NAV.map((item) => (
          <NavEntry
            key={item.path}
            item={item}
            orgId={orgId}
            collapsed={collapsed}
            onNavigate={onNavigate}
            count={item.badge ? counts[item.badge] : undefined}
          />
        ))}
        {collapsed ? (
          <div className="mx-2 my-2 h-px bg-line" />
        ) : (
          <div className="px-2.5 pt-2.5 pb-1 text-2xs tracking-[.08em] text-ink-3 uppercase">
            Organization
          </div>
        )}
        {ORG_NAV.filter((i) => i.minRole !== 'admin' || canSeeAudit).map((item) => (
          <NavEntry
            key={item.path}
            item={item}
            orgId={orgId}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      {onToggleCollapsed && collapsed && (
        <Button
          variant="ghost"
          size="icon"
          className="self-center"
          aria-label="Expand sidebar"
          onClick={onToggleCollapsed}
        >
          <PanelLeftOpen />
        </Button>
      )}
      <div className="border-t border-line pt-1">
        <UserMenu collapsed={collapsed} onShortcuts={onShortcuts} />
      </div>
    </div>
  );
}
