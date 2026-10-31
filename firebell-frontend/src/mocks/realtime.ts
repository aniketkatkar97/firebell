import type {
  ConnectionState,
  RealtimeClient,
  ServerEventName,
  ServerEvents,
} from '@/realtime/RealtimeClient';

// The mock "server": handlers and the Simulator emit here; the mock client delivers to the app.
// A BroadcastChannel carries events to other tabs, so a second tab updates like a real socket.

type Message = { orgId: string; event: ServerEventName; payload: unknown };
type Sink = (message: Message) => void;

let sink: Sink = () => undefined;
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('firebell-mock-events');

export function setEventSink(next: Sink) {
  sink = next;
}

/** Called after the mutation has been persisted, so other tabs can reload before delivering. */
const pending: Message[] = [];
export function emit<E extends ServerEventName>(orgId: string, event: E, payload: ServerEvents[E]) {
  pending.push({ orgId, event, payload });
}

export function flushEvents() {
  for (const message of pending.splice(0)) {
    sink(message);
    channel?.postMessage(message);
  }
}

export function onRemoteEvent(handler: (message: Message) => void) {
  if (channel) channel.onmessage = (e: MessageEvent<Message>) => handler(e.data);
}

type Handler = (payload: never) => void;

export type MockRealtime = RealtimeClient & {
  deliver(message: Message): void;
  drop(): void;
  restore(): void;
};

export function createMockRealtime(
  canSee: (token: string, orgId: string) => boolean,
  presence: (token: string, incidentId: string) => ServerEvents['presence.changed'] | null,
): MockRealtime {
  let token: string | null = null;
  let state: ConnectionState = 'disconnected';
  let dropped = false;
  const handlers = new Map<ServerEventName, Set<Handler>>();
  const stateListeners = new Set<() => void>();
  const reconnectListeners = new Set<() => void>();
  const rooms = new Set<string>();

  const setState = (next: ConnectionState) => {
    state = next;
    stateListeners.forEach((l) => l());
  };
  const send = <E extends ServerEventName>(event: E, payload: ServerEvents[E]) =>
    handlers.get(event)?.forEach((h) => (h as (p: ServerEvents[E]) => void)(payload));
  const announce = (incidentId: string) => {
    if (!token || dropped) return;
    const p = presence(token, incidentId);
    if (p) setTimeout(() => send('presence.changed', p), 50);
  };

  return {
    setToken(next) {
      token = next;
      if (!next) return setState('disconnected');
      if (!dropped) setState('connected');
    },
    on(event, handler) {
      const set = handlers.get(event) ?? new Set<Handler>();
      handlers.set(event, set);
      set.add(handler as Handler);
      return () => set.delete(handler as Handler);
    },
    joinIncident(id) {
      rooms.add(id);
      announce(id);
    },
    leaveIncident(id) {
      rooms.delete(id);
    },
    getState: () => state,
    onStateChange(l) {
      stateListeners.add(l);
      return () => stateListeners.delete(l);
    },
    onReconnect(l) {
      reconnectListeners.add(l);
      return () => reconnectListeners.delete(l);
    },
    deliver({ orgId, event, payload }) {
      if (!token || dropped || !canSee(token, orgId)) return;
      send(event, payload as never);
    },
    drop() {
      dropped = true;
      setState('disconnected');
    },
    restore() {
      dropped = false;
      if (!token) return;
      setState('connected');
      rooms.forEach(announce);
      reconnectListeners.forEach((l) => l());
    },
  };
}
