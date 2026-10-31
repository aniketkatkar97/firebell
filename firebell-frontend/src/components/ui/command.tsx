import { Command as Cmd } from 'cmdk';
import { Search } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function CommandDialog({
  open,
  onOpenChange,
  label,
  children,
  shouldFilter,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  children: ReactNode;
  shouldFilter?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 animate-in bg-scrim" />
        <D.Content className="fixed top-[12dvh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-[560px] -translate-x-1/2 animate-in overflow-hidden rounded-md border border-line bg-surface shadow-pop">
          <D.Title className="sr-only">{label}</D.Title>
          <D.Description className="sr-only">
            Type to search. Use the arrow keys to move and Enter to select.
          </D.Description>
          <Cmd label={label} shouldFilter={shouldFilter}>
            {children}
          </Cmd>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function CommandInput({ className, ...props }: ComponentProps<typeof Cmd.Input>) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3">
      <Search className="text-ink-3" aria-hidden />
      <Cmd.Input
        className={cn('h-11 w-full bg-transparent text-base outline-none', className)}
        {...props}
      />
    </div>
  );
}

export function CommandList({ className, ...props }: ComponentProps<typeof Cmd.List>) {
  return <Cmd.List className={cn('max-h-[50dvh] overflow-y-auto p-1', className)} {...props} />;
}

export function CommandEmpty(props: ComponentProps<typeof Cmd.Empty>) {
  return <Cmd.Empty className="px-3 py-6 text-center text-ink-3" {...props} />;
}

export function CommandGroup({ className, ...props }: ComponentProps<typeof Cmd.Group>) {
  return (
    <Cmd.Group
      className={cn(
        '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-ink-3',
        className,
      )}
      {...props}
    />
  );
}

export function CommandItem({ className, ...props }: ComponentProps<typeof Cmd.Item>) {
  return (
    <Cmd.Item
      className={cn(
        'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1 data-[disabled=true]:cursor-not-allowed data-[disabled=true]:opacity-50 data-[selected=true]:bg-surface-2',
        className,
      )}
      {...props}
    />
  );
}
