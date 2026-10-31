import { userRef, db, persist, resetDb, type OrgData } from '../db';
import {
  acknowledge,
  addAlert,
  createIncident,
  escalate,
  groupAlert,
  makeAlert,
  resolve,
  systemActor,
  userActor,
} from '../engine';
import { flushEvents } from '../realtime';

function commit() {
  persist();
  flushEvents();
}

const open = (o: OrgData) => o.incidents.filter((i) => i.status !== 'resolved');

/** The most recent incident the action applies to. */
const latestTriggered = (o: OrgData) => o.incidents.find((i) => i.status === 'triggered');

const SOURCE = 'Prod Alertmanager';

export const simulator = {
  orgs: () => Object.values(db.orgs).map((o) => o.org),
  services: (orgId: string) =>
    db.orgs[orgId]?.services.map((s) => ({ id: s.id, name: s.name })) ?? [],

  fireSev1(orgId: string, serviceId: string) {
    const o = db.orgs[orgId];
    const service = o?.services.find((s) => s.id === serviceId);
    if (!o || !service) return 'Choose a service first.';
    const fingerprint = `${service.name.toLowerCase().replace(/\W+/g, '-')}-sim-${Date.now()}`;
    const summary = `${service.name} error rate above 5%`;
    const incident = createIncident(o, {
      title: summary,
      severity: 'SEV1',
      service,
      actor: { type: 'source', name: SOURCE },
      dedupKey: fingerprint,
      source: SOURCE,
      summary,
    });
    incident.alertCount = 0;
    addAlert(o, incident, makeAlert(service.id, 'SEV1', summary, fingerprint, SOURCE));
    commit();
    return `Fired INC-${incident.number}.`;
  },

  fireDuplicate(orgId: string) {
    const o = db.orgs[orgId];
    const incident = o && open(o)[0];
    if (!o || !incident) return 'No open incident to group into.';
    groupAlert(o, incident, SOURCE, `${incident.title} (repeat)`);
    commit();
    return `Grouped into INC-${incident.number}.`;
  },

  advanceEscalation(orgId: string) {
    const o = db.orgs[orgId];
    const incident = o && latestTriggered(o);
    if (!o || !incident) return 'No triggered incident to escalate.';
    escalate(o, incident, systemActor, 'no acknowledgement in time (simulated)');
    commit();
    return `Advanced INC-${incident.number} to level ${incident.escalation.currentLevel}.`;
  },

  otherUserAcks(orgId: string, currentUserId: string | null) {
    const o = db.orgs[orgId];
    const incident = o && latestTriggered(o);
    if (!o || !incident) return 'No triggered incident to acknowledge.';
    const other = o.members.find((m) => m.userId !== currentUserId);
    if (!other) return 'No other member in this org.';
    acknowledge(o, incident, userActor(userRef(other.userId)));
    commit();
    return `${userRef(other.userId).name} acknowledged INC-${incident.number}.`;
  },

  resolveFromSource(orgId: string) {
    const o = db.orgs[orgId];
    const incident = o && open(o)[0];
    if (!o || !incident) return 'No open incident to resolve.';
    resolve(o, incident, { type: 'source', name: SOURCE }, 'Alert cleared at source');
    commit();
    return `Resolved INC-${incident.number} from source.`;
  },

  reset() {
    resetDb();
    location.reload();
  },
};
