import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { TabCount } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';

export type NavTab = { id: string; label: string; to: string; count?: ReactNode };

/** Tabs as real links, for tabs whose state lives in the URL. */
export function NavTabs({
  tabs,
  active,
  label,
  className,
}: {
  tabs: NavTab[];
  active: string;
  label: string;
  className?: string;
}) {
  const navRef = useRef<HTMLElement>(null);
  // On a phone the strip scrolls, and the active tab must not sit cut off at the edge.
  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && link) nav.scrollLeft = link.offsetLeft - nav.offsetLeft - 16;
  }, [active]);

  return (
    <nav
      ref={navRef}
      aria-label={label}
      className={cn('mb-4 flex gap-0.5 overflow-x-auto border-b border-line', className)}
    >
      {tabs.map((t) => (
        <Link
          key={t.id}
          to={t.to}
          aria-current={active === t.id ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 border-transparent px-3 py-2 font-medium whitespace-nowrap text-ink-2 no-underline transition-colors duration-150 hover:text-ink focus-visible:-outline-offset-2',
            active === t.id && 'border-brand text-ink',
          )}
        >
          {t.label}
          {t.count !== undefined && <TabCount>{t.count}</TabCount>}
        </Link>
      ))}
    </nav>
  );
}
