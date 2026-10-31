import type { Incident, IncidentSummary, TimelineEvent, UserRef } from '@/api/types';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

export type ServerEvents = {
  'incident.created': IncidentSummary & { orgId: string };
  'incident.updated': Incident & { orgId: string };
  'incident.timeline': { incidentId: string; event: TimelineEvent };
  'presence.changed': { incidentId: string; viewers: UserRef[] };
  'oncall.changed': { scheduleId: string };
};

export type ServerEventName = keyof ServerEvents;

/** All real-time access goes through this. Never put socket logic in components. */
export interface RealtimeClient {
  /** Connects, or reconnects with a new token. `null` disconnects. */
  setToken(token: string | null): void;
  on<E extends ServerEventName>(event: E, handler: (payload: ServerEvents[E]) => void): () => void;
  joinIncident(incidentId: string): void;
  leaveIncident(incidentId: string): void;
  getState(): ConnectionState;
  onStateChange(listener: () => void): () => void;
  /** Fires on every reconnect. Events are not replayed, so callers must refetch. */
  onReconnect(listener: () => void): () => void;
}
