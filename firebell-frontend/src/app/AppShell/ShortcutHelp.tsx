import { Kbd } from '@/components/Kbd';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { modKey } from '@/lib/shortcuts';

const GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Anywhere',
    items: [
      { keys: [modKey, 'K'], label: 'Open command palette' },
      { keys: ['/'], label: 'Focus search' },
      { keys: ['?'], label: 'Show this help' },
      { keys: ['G', 'I'], label: 'Go to incidents' },
      { keys: ['G', 'O'], label: 'Go to on call now' },
      { keys: ['G', 'S'], label: 'Go to schedules' },
    ],
  },
  {
    title: 'Incident detail',
    items: [
      { keys: ['A'], label: 'Acknowledge' },
      { keys: ['R'], label: 'Resolve' },
      { keys: ['E'], label: 'Escalate now' },
      { keys: ['N'], label: 'Focus note composer' },
      { keys: [modKey, '↵'], label: 'Submit note' },
      { keys: ['Esc'], label: 'Close popovers' },
    ],
  },
];

export function ShortcutHelp({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Keyboard shortcuts">
        <div className="grid gap-4">
          {GROUPS.map((g) => (
            <section key={g.title} className="grid gap-1.5">
              <h3 className="label-caps">{g.title}</h3>
              <dl className="grid gap-1">
                {g.items.map((item) => (
                  <div key={item.label} className="flex items-center justify-between gap-4">
                    <dt className="text-ink-2">{item.label}</dt>
                    <dd className="flex gap-1">
                      {item.keys.map((k) => (
                        <Kbd key={k}>{k}</Kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
