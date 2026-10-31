import { setupWorker } from 'msw/browser';
import { setRealtimeClient } from '@/realtime';
import { db, reloadFromStorage, persist, userRef } from './db';
import { tickEscalations } from './engine';
import { handlers } from './handlers';
import { userFromToken } from './http';
import { createMockRealtime, flushEvents, onRemoteEvent, setEventSink } from './realtime';

export const mockRealtime = createMockRealtime(
  (token, orgId) => {
    const user = userFromToken(token);
    return !!user && !!db.orgs[orgId]?.members.some((m) => m.userId === user.id);
  },
  (token, incidentId) => {
    const user = userFromToken(token);
    if (!user) return null;
    const org = Object.values(db.orgs).find((o) => o.incidents.some((i) => i.id === incidentId));
    if (!org) return null;
    // A second viewer so presence is visible with one browser tab.
    const other = org.members.find((m) => m.userId !== user.id && m.role === 'admin');
    const viewers = [userRef(user.id), ...(other ? [userRef(other.userId)] : [])];
    return { incidentId, viewers };
  },
);

/** Starts MSW and the mock real-time layer. Must finish before the app's first request. */
export async function startMocks() {
  const worker = setupWorker(...handlers);
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
  setRealtimeClient(mockRealtime);
  setEventSink((message) => mockRealtime.deliver(message));
  onRemoteEvent((message) => {
    reloadFromStorage();
    mockRealtime.deliver(message);
  });
  persist();
  // Exactly one tab runs the escalation clock: whichever holds this lock.
  const tick = () => {
    tickEscalations();
    persist();
    flushEvents();
  };
  if ('locks' in navigator) {
    void navigator.locks.request('firebell-mock-clock', () => {
      setInterval(tick, 1000);
      return new Promise(() => undefined);
    });
  } else {
    setInterval(tick, 1000);
  }
}
