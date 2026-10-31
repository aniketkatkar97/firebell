import type { QueryClient } from '@tanstack/react-query';
import { authStore, bootSession, clearSession } from '@/api/client';
import { listenForCrossTabLogout } from '@/api/hooks/auth';
import { getRealtime } from '@/realtime';
import { connectCache } from '@/realtime/cachePatchers';
import type { router as Router } from './router';

/** Wires auth, the socket and the cache together once, before first render. */
export function installSession(client: QueryClient, router: typeof Router) {
  const realtime = getRealtime();
  authStore.onToken((token) => realtime.setToken(token));
  connectCache(client, realtime);

  const toLogin = () => {
    const { pathname, search } = window.location;
    const next = pathname === '/login' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    void router.navigate(`/login${next}`);
  };
  authStore.onSessionExpired(() => {
    client.clear();
    toLogin();
  });
  listenForCrossTabLogout(() => {
    clearSession();
    client.clear();
    toLogin();
  });
  void bootSession();
}
