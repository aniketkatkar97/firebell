import { useEffect, useRef } from 'react';

type Handler = () => void;
type Binding = { keys: string; handler: () => void };

const bindings = new Set<Binding>();
let prefix: string | null = null;
let prefixTimer: ReturnType<typeof setTimeout> | undefined;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    target.closest('[role="dialog"],[role="menu"],[role="listbox"]') !== null
  );
}

function onKeyDown(e: KeyboardEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const combo = prefix ? `${prefix} ${key}` : key;
  const all = [...bindings];
  const exact = all.filter((b) => b.keys === combo);
  if (exact.length > 0) {
    e.preventDefault();
    prefix = null;
    // Latest registration wins so a page can shadow a global binding.
    exact[exact.length - 1]?.handler();
    return;
  }
  const isPrefix = !prefix && all.some((b) => b.keys.startsWith(`${key} `));
  prefix = isPrefix ? key : null;
  clearTimeout(prefixTimer);
  if (isPrefix) prefixTimer = setTimeout(() => (prefix = null), 1000);
}

/**
 * Registers keyboard shortcuts while mounted, e.g. `{ a: ack, 'g i': goToIncidents, '?': help }`.
 * Never fires while typing in inputs or while a dialog or menu has focus.
 */
export function useShortcuts(map: Record<string, Handler>, enabled = true) {
  const latest = useRef(map);
  useEffect(() => {
    latest.current = map;
  });
  const signature = Object.keys(map).join('|');
  useEffect(() => {
    if (!enabled) return;
    const added = signature.split('|').map((keys) => ({
      keys,
      handler: () => latest.current[keys]?.(),
    }));
    if (bindings.size === 0) window.addEventListener('keydown', onKeyDown);
    added.forEach((b) => bindings.add(b));
    return () => {
      added.forEach((b) => bindings.delete(b));
      if (bindings.size === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, [signature, enabled]);
}

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const modKey = isMac ? '⌘' : 'Ctrl';
