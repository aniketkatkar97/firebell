import { useSyncExternalStore, type CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

const mobile = () => window.matchMedia('(max-width: 899px)');

function useIsMobile() {
  return useSyncExternalStore(
    (l) => {
      const m = mobile();
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => mobile().matches,
  );
}

export function Toaster() {
  const isMobile = useIsMobile();
  return (
    <Sonner
      position={isMobile ? 'top-center' : 'bottom-right'}
      closeButton
      style={
        {
          '--normal-bg': 'var(--surface)',
          '--normal-text': 'var(--ink)',
          '--normal-border': 'var(--line)',
          '--border-radius': '10px',
          '--font-family': 'var(--font-sans)',
        } as CSSProperties
      }
      toastOptions={{
        style: { boxShadow: 'var(--shadow-pop)', fontSize: 14 },
        actionButtonStyle: {
          background: 'var(--brand)',
          color: 'var(--on-brand)',
          borderRadius: 6,
        },
        cancelButtonStyle: { background: 'var(--surface-2)', color: 'var(--ink)', borderRadius: 6 },
      }}
    />
  );
}
