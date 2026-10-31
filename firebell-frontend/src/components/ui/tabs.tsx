import { Tabs as T } from 'radix-ui';
import { type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

const tabStyles =
  '-mb-px whitespace-nowrap border-b-2 border-transparent px-3 py-2 font-medium text-ink-2 transition-colors duration-150 hover:text-ink focus-visible:-outline-offset-2 data-[state=active]:border-brand data-[state=active]:text-ink';

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ className, ...props }: ComponentProps<typeof T.List>) {
  return (
    <T.List
      className={cn('flex gap-0.5 overflow-x-auto border-b border-line', className)}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  count,
  children,
  ...props
}: ComponentProps<typeof T.Trigger> & { count?: ReactNode }) {
  return (
    <T.Trigger className={cn(tabStyles, className)} {...props}>
      {children}
      {count !== undefined && <TabCount>{count}</TabCount>}
    </T.Trigger>
  );
}

export function TabCount({ children }: { children: ReactNode }) {
  return <span className="mono ml-1.5 text-xs font-medium text-ink-3">{children}</span>;
}
