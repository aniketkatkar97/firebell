import { TriangleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/form-controls';

/**
 * Shown right after a secret is created or rotated. Closing is blocked until the user confirms
 * they stored it, because the server never returns it again.
 */
export function OneTimeSecret({
  children,
  onDone,
  doneLabel = 'Done',
}: {
  children: ReactNode;
  onDone: () => void;
  doneLabel?: string;
}) {
  const [saved, setSaved] = useState(false);
  const id = useId();
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
      <p className="flex gap-2 rounded-sm bg-warn-soft px-3 py-2 text-sm text-ink">
        <TriangleAlert className="mt-0.5 text-warn" aria-hidden />
        <span>Copy these now. For your security, the secret is shown only once.</span>
      </p>
      {children}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox id={id} checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
          I've saved these
        </label>
        <Button variant="primary" disabled={!saved} onClick={onDone}>
          {doneLabel}
        </Button>
      </div>
    </div>
  );
}
