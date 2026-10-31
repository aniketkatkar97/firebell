import { useEffect, useSyncExternalStore, useState } from 'react';
import type { UserRef } from '@/api/types';
import type { ConnectionState, RealtimeClient } from './RealtimeClient';
import { createSocketClient } from './socketClient';

let client: RealtimeClient = createSocketClient();

/** The mock bootstrap swaps in the mock client before the app renders. */
export function setRealtimeClient(next: RealtimeClient) {
  client = next;
}

export function getRealtime(): RealtimeClient {
  return client;
}

export function useConnectionState(): ConnectionState {
  return useSyncExternalStore(
    (l) => client.onStateChange(l),
    () => client.getState(),
  );
}

/** Joins `incident:<id>` while mounted and returns who else is viewing. */
export function useIncidentRoom(incidentId: string): UserRef[] {
  const [viewers, setViewers] = useState<UserRef[]>([]);
  useEffect(() => {
    client.joinIncident(incidentId);
    const off = client.on('presence.changed', (e) => {
      if (e.incidentId === incidentId) setViewers(e.viewers);
    });
    return () => {
      off();
      client.leaveIncident(incidentId);
      setViewers([]);
    };
  }, [incidentId]);
  return viewers;
}
