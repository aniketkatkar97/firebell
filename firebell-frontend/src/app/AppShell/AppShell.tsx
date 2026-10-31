import { WifiOff } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { Sheet } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { useShortcuts } from '@/lib/shortcuts';
import { CommandPalette } from './CommandPalette';
import { ShortcutHelp } from './ShortcutHelp';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { useGlobalIncidentEvents } from './useGlobalIncidentEvents';
import { useShellData } from './useShellData';

// Mock mode only: Vite inlines the flag, so real builds never include the Simulator or MSW.
const Simulator =
  import.meta.env.VITE_API_MOCKS === 'true'
    ? lazy(() =>
        import('@/mocks/simulator/SimulatorPanel').then((m) => ({ default: m.SimulatorPanel })),
      )
    : null;

const COLLAPSE_KEY = 'firebell-sidebar-collapsed';

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

function ConnectionBanner() {
  const { connected } = useShellData();
  if (connected) return null;
  return (
    <div
      role="status"
      className="sticky top-[52px] z-20 flex items-center justify-center gap-2 border-b border-line bg-warn-soft px-4 py-1 text-sm text-ink"
    >
      <WifiOff className="size-3.5 text-warn" aria-hidden />
      Live updates paused. Reconnecting…
    </div>
  );
}

export function AppShell() {
  const { orgId } = useShellData();
  useGlobalIncidentEvents();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => setDrawer(false), [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useShortcuts({
    'g i': () => navigate(`/orgs/${orgId}/incidents`),
    'g o': () => navigate(`/orgs/${orgId}/oncall`),
    'g s': () => navigate(`/orgs/${orgId}/schedules`),
    '?': () => setHelp(true),
    '/': () => {
      const search = document.querySelector<HTMLElement>('[data-page-search]');
      if (search) search.focus();
      else setPalette(true);
    },
  });

  const toggleCollapsed = () =>
    setCollapsed((v) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, v ? '0' : '1');
      } catch {
        /* the choice lasts for this page only */
      }
      return !v;
    });

  return (
    <div
      className={cn(
        'grid min-h-dvh grid-cols-[232px_minmax(0,1fr)] max-md:grid-cols-[minmax(0,1fr)]',
        collapsed && 'grid-cols-[64px_minmax(0,1fr)]',
      )}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-sm focus:bg-surface focus:px-3 focus:py-1.5"
      >
        Skip to content
      </a>
      <aside aria-label="Sidebar" className="sticky top-0 h-dvh border-r border-line max-md:hidden">
        <Sidebar
          collapsed={collapsed}
          onToggleCollapsed={toggleCollapsed}
          onShortcuts={() => setHelp(true)}
        />
      </aside>
      <Sheet open={drawer} onOpenChange={setDrawer} side="left" title="Navigation" hideTitle>
        <Sidebar onNavigate={() => setDrawer(false)} onShortcuts={() => setHelp(true)} />
      </Sheet>
      <div className="flex min-w-0 flex-col">
        <TopBar onOpenMenu={() => setDrawer(true)} onOpenPalette={() => setPalette(true)} />
        <ConnectionBanner />
        <main id="main" className="min-w-0 flex-1 px-6 pt-5 pb-8 max-md:p-4">
          <Outlet />
        </main>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} />
      <ShortcutHelp open={help} onOpenChange={setHelp} />
      {Simulator && (
        <Suspense fallback={null}>
          <Simulator />
        </Suspense>
      )}
    </div>
  );
}
