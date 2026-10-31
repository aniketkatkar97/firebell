import { io, type Socket } from 'socket.io-client';
import type {
  ConnectionState,
  RealtimeClient,
  ServerEventName,
  ServerEvents,
} from './RealtimeClient';

type Handler = (payload: never) => void;

export function createSocketClient(): RealtimeClient {
  let socket: Socket | null = null;
  let state: ConnectionState = 'disconnected';
  let everConnected = false;
  const handlers = new Map<ServerEventName, Set<Handler>>();
  const stateListeners = new Set<() => void>();
  const reconnectListeners = new Set<() => void>();
  const rooms = new Set<string>();

  const setState = (next: ConnectionState) => {
    state = next;
    stateListeners.forEach((l) => l());
  };

  const attach = (s: Socket) => {
    s.on('connect', () => {
      setState('connected');
      rooms.forEach((incidentId) => s.emit('join:incident', { incidentId }));
      if (everConnected) reconnectListeners.forEach((l) => l());
      everConnected = true;
    });
    s.on('disconnect', () => setState('disconnected'));
    s.on('connect_error', () => setState('disconnected'));
    for (const name of [
      'incident.created',
      'incident.updated',
      'incident.timeline',
      'presence.changed',
      'oncall.changed',
    ] satisfies ServerEventName[]) {
      s.on(name, (payload: ServerEvents[typeof name]) => {
        handlers.get(name)?.forEach((h) => (h as (p: typeof payload) => void)(payload));
      });
    }
  };

  return {
    setToken(token) {
      if (!token) {
        socket?.disconnect();
        socket = null;
        everConnected = false;
        setState('disconnected');
        return;
      }
      if (socket) {
        // The handshake token is only read on connect, so reconnect with the new one.
        socket.auth = { token };
        socket.disconnect().connect();
        return;
      }
      setState('connecting');
      socket = io(import.meta.env.VITE_API_URL || undefined, {
        path: '/socket.io',
        auth: { token },
      });
      attach(socket);
    },
    on(event, handler) {
      const set = handlers.get(event) ?? new Set<Handler>();
      handlers.set(event, set);
      set.add(handler as Handler);
      return () => set.delete(handler as Handler);
    },
    joinIncident(incidentId) {
      rooms.add(incidentId);
      socket?.emit('join:incident', { incidentId });
    },
    leaveIncident(incidentId) {
      rooms.delete(incidentId);
      socket?.emit('leave:incident', { incidentId });
    },
    getState: () => state,
    onStateChange(listener) {
      stateListeners.add(listener);
      return () => stateListeners.delete(listener);
    },
    onReconnect(listener) {
      reconnectListeners.add(listener);
      return () => reconnectListeners.delete(listener);
    },
  };
}
