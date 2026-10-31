import { Menu, Search } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar } from '@/components/Avatar';
import { Kbd } from '@/components/Kbd';
import { Button } from '@/components/ui/button';
import { modKey } from '@/lib/shortcuts';
import { useShellData } from './useShellData';

function OnCallChip() {
  const { orgId, onCall } = useShellData();
  return (
    <Link
      to={`/orgs/${orgId}/oncall`}
      className="ml-auto flex min-h-7 min-w-0 items-center gap-2 rounded-full border border-line py-[5px] pr-3 pl-2 text-sm text-ink-2 no-underline transition-colors duration-150 hover:border-ink-3"
    >
      <span
        aria-hidden
        className={
          onCall.onCall
            ? 'size-2 shrink-0 rounded-full bg-st-resolved ring-3 ring-ok-soft'
            : 'size-2 shrink-0 rounded-full bg-ink-3'
        }
      />
      <span className="min-w-0 truncate">
        <b className="font-semibold text-ink">{onCall.onCall ? "You're on call" : 'Not on call'}</b>
        {onCall.detail && <span className="max-md:hidden"> · {onCall.detail}</span>}
      </span>
    </Link>
  );
}

export function TopBar({
  onOpenMenu,
  onOpenPalette,
}: {
  onOpenMenu: () => void;
  onOpenPalette: () => void;
}) {
  const { me } = useShellData();
  return (
    <header className="sticky top-0 z-30 flex h-[52px] items-center gap-3 border-b border-line bg-surface px-5 max-md:px-3">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Open navigation"
        onClick={onOpenMenu}
      >
        <Menu />
      </Button>
      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-8 max-w-[460px] flex-1 items-center gap-2 rounded-sm border border-line bg-surface-2 px-[10px] text-ink-3 transition-colors duration-150 hover:border-ink-3 max-sm:hidden"
      >
        <Search aria-hidden />
        <span className="truncate">Search incidents or jump to…</span>
        <Kbd className="ml-auto">{modKey === '⌘' ? '⌘K' : 'Ctrl K'}</Kbd>
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="sm:hidden"
        aria-label="Search"
        onClick={onOpenPalette}
      >
        <Search />
      </Button>
      <OnCallChip />
      <Link to="/me" aria-label={`Profile: ${me.name}`} className="shrink-0 rounded-full">
        <Avatar user={me} decorative />
      </Link>
    </header>
  );
}
