import { X } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  title,
  description,
  children,
  className,
  hideClose,
  ...props
}: Omit<ComponentProps<typeof D.Content>, 'title'> & {
  title: ReactNode;
  description?: ReactNode;
  hideClose?: boolean;
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 animate-in bg-scrim" />
      <D.Content
        aria-describedby={description ? undefined : undefined}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 animate-in gap-4 overflow-y-auto rounded-md border border-line bg-surface p-5 shadow-pop',
          className,
        )}
        {...props}
      >
        <div className="grid gap-1 pr-8">
          <D.Title className="text-md font-semibold">{title}</D.Title>
          {description ? (
            <D.Description className="text-sm text-ink-2">{description}</D.Description>
          ) : (
            <D.Description className="sr-only">{title}</D.Description>
          )}
        </div>
        {children}
        {!hideClose && (
          <D.Close asChild>
            <Button
              variant="ghost"
              size="icon-compact"
              aria-label="Close"
              className="absolute top-4 right-4"
            >
              <X />
            </Button>
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />;
}

/** Side sheet on desktop. Pass side="bottom" for the mobile "More" sheet, "left" for the nav drawer. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  side = 'right',
  children,
  className,
  hideTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  side?: 'left' | 'right' | 'bottom';
  children: ReactNode;
  className?: string;
  hideTitle?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 animate-in bg-scrim" />
        <D.Content
          className={cn(
            'fixed z-50 flex flex-col overflow-y-auto border-line bg-surface shadow-pop',
            side === 'left' && 'inset-y-0 left-0 w-[280px] max-w-[85vw] animate-drawer border-r',
            side === 'right' &&
              'inset-y-0 right-0 w-[560px] max-w-[92vw] animate-drawer-right border-l',
            side === 'bottom' &&
              'inset-x-0 bottom-0 max-h-[80dvh] animate-sheet-up rounded-t-md border-t pb-[env(safe-area-inset-bottom)]',
            className,
          )}
        >
          {hideTitle ? (
            <D.Title className="sr-only">{title}</D.Title>
          ) : (
            <div className="flex items-start justify-between gap-3 border-b border-line-2 p-4">
              <div className="grid gap-1">
                <D.Title className="text-md font-semibold">{title}</D.Title>
                {description && (
                  <D.Description className="text-sm text-ink-2">{description}</D.Description>
                )}
              </div>
              <D.Close asChild>
                <Button variant="ghost" size="icon-compact" aria-label="Close">
                  <X />
                </Button>
              </D.Close>
            </div>
          )}
          {(!description || hideTitle) && (
            <D.Description className="sr-only">{title}</D.Description>
          )}
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Confirm dialog for destructive or irreversible actions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive,
  loading,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        {children}
        <DialogFooter>
          <DialogClose asChild>
            <Button>Cancel</Button>
          </DialogClose>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
