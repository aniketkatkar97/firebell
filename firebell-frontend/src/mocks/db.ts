import type {
  Alert,
  AuditEntry,
  ContactMethod,
  Delivery,
  EscalationPolicy,
  Incident,
  Integration,
  Invitation,
  NotificationRule,
  Org,
  Postmortem,
  ReportSettings,
  Role,
  Schedule,
  Service,
  Session,
  StatusPage,
  TimelineEvent,
  UserRef,
  WebhookDelivery,
  WebhookEndpoint,
} from '@/api/types';
import { seed } from './seed';

export type MockUser = {
  id: string;
  name: string;
  email: string;
  password: string;
  totp?: string;
  recoveryCodes?: string[];
  timeZone: string;
  emailVerified: boolean;
  avatarColor?: string;
  contactMethods: ContactMethod[];
  rules: NotificationRule[];
  sessions: Session[];
};

export type MockTeam = { id: string; name: string; memberIds: string[] };
export type MockMember = { userId: string; role: Role; joinedAt: string };
export type MockInvitation = Invitation & { token: string };
export type MockIntegration = Integration & { serviceId: string };
export type StoredService = Omit<Service, 'openIncidentCount'>;
export type StoredStatusPage = StatusPage & { subscribers: string[] };

export type OrgData = {
  org: Org;
  members: MockMember[];
  invitations: MockInvitation[];
  teams: MockTeam[];
  services: StoredService[];
  integrations: MockIntegration[];
  alerts: Alert[];
  incidents: Incident[];
  timelines: Record<string, TimelineEvent[]>;
  deliveries: Record<string, Delivery[]>;
  policies: EscalationPolicy[];
  schedules: Schedule[];
  statusPages: StoredStatusPage[];
  uptime: Record<string, Record<string, { date: string; uptimePct: number; worst: string }[]>>;
  postmortems: Postmortem[];
  uploads: Record<
    string,
    {
      postmortemId: string;
      fileName: string;
      contentType: string;
      size: number;
      complete: boolean;
      dataUrl?: string;
    }
  >;
  webhooks: WebhookEndpoint[];
  webhookDeliveries: Record<string, WebhookDelivery[]>;
  audit: AuditEntry[];
  slack: { connected: boolean; teamName?: string };
  reportSettings: ReportSettings;
  deletion: { startedAt: string } | null;
  nextIncidentNumber: number;
};

export type Db = { users: MockUser[]; orgs: Record<string, OrgData> };

const KEY = 'firebell-mock-db-v1';

function load(): Db | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Db) : null;
  } catch {
    return null;
  }
}

export let db: Db = load() ?? seed();

/** Mock persistence only, so demo state survives reloads and is shared between tabs. */
export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* quota or blocked storage: state stays in memory for this tab */
  }
}

export function reloadFromStorage() {
  db = load() ?? db;
}

export function resetDb() {
  db = seed();
  persist();
}

export function userRef(id: string): UserRef {
  const u = db.users.find((x) => x.id === id);
  if (!u) return { id, name: 'Unknown user' };
  return { id: u.id, name: u.name, email: u.email, avatarColor: u.avatarColor };
}
