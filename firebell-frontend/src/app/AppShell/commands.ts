import { useEffect, useSyncExternalStore } from 'react';

export type PageCommand = { id: string; label: string; run: () => void };

// Commands the current page contributes to the palette, e.g. actions on the open incident.
let commands: PageCommand[] = [];
let label = '';
const listeners = new Set<() => void>();

export function usePageCommands(heading: string, next: PageCommand[]) {
  const signature = next.map((c) => c.id).join('|');
  useEffect(() => {
    commands = next;
    label = heading;
    listeners.forEach((l) => l());
    return () => {
      commands = [];
      listeners.forEach((l) => l());
    };
    // Rebuilt only when the set of actions changes; each `run` reads current state when called.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, heading]);
}

export function useRegisteredCommands() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => commands,
  );
  return { heading: label, commands: list };
}
