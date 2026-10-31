import { useCallback, useSyncExternalStore } from 'react';

// One interval drives every live timer on the page.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => listeners.forEach((l) => l()), 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/** Current time in ms, re-rendering only when `granularityMs` rolls over. */
export function useNow(granularityMs = 1000): number {
  const getSnapshot = useCallback(
    () => Math.floor(Date.now() / granularityMs) * granularityMs,
    [granularityMs],
  );
  return useSyncExternalStore(subscribe, getSnapshot);
}
