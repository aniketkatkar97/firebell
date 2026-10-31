import type { AuditEntry } from '@/api/types';
import { firstName, truncateMiddle } from '@/lib/format';

type Spec = { label: string; sentence?: (e: AuditEntry) => string };

const name = (e: AuditEntry) => truncateMiddle(e.target.label ?? 'an item', 48);
const person = (e: AuditEntry) => (e.target.label ? firstName(e.target.label) : 'a member');

/** The value of the diff entry for one field, as text. */
function changed(e: AuditEntry, field: string) {
  const d = e.diff.find((x) => x.path.join('.') === field);
  return d ? { from: formatValue(d.from), to: formatValue(d.to) } : undefined;
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'none';
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export const AUDIT_GROUPS: { group: string; actions: Record<string, Spec> }[] = [
  {
    group: 'Members',
    actions: {
      'member.role_changed': {
        label: 'Role changed',
        sentence: (e) => {
          const role = changed(e, 'role');
          return role
            ? `changed ${person(e)}'s role from ${role.from} to ${role.to}`
            : `changed ${person(e)}'s role`;
        },
      },
      'member.removed': {
        label: 'Member removed',
        sentence: (e) => `removed ${name(e)} from the organization`,
      },
      'invitation.created': {
        label: 'Invitation sent',
        sentence: (e) => {
          const role = changed(e, 'role');
          return role ? `invited ${name(e)} as ${role.to}` : `invited ${name(e)}`;
        },
      },
      'invitation.cancelled': {
        label: 'Invitation cancelled',
        sentence: (e) => `cancelled the invitation to ${name(e)}`,
      },
    },
  },
  {
    group: 'Teams',
    actions: {
      'team.created': { label: 'Team created', sentence: (e) => `created team ${name(e)}` },
      'team.updated': { label: 'Team updated', sentence: (e) => `updated team ${name(e)}` },
      'team.deleted': { label: 'Team deleted', sentence: (e) => `deleted team ${name(e)}` },
    },
  },
  {
    group: 'Services',
    actions: {
      'service.created': {
        label: 'Service created',
        sentence: (e) => `created service ${name(e)}`,
      },
      'service.updated': {
        label: 'Service updated',
        sentence: (e) => `updated service ${name(e)}`,
      },
      'service.deleted': {
        label: 'Service deleted',
        sentence: (e) => `deleted service ${name(e)}`,
      },
      'integration.created': {
        label: 'Integration created',
        sentence: (e) => `created integration ${name(e)}`,
      },
      'integration.rotated': {
        label: 'Integration key rotated',
        sentence: (e) => `rotated the key of integration ${name(e)}`,
      },
      'integration.revoked': {
        label: 'Integration revoked',
        sentence: (e) => `revoked integration ${name(e)}`,
      },
    },
  },
  {
    group: 'On call',
    actions: {
      'escalation_policy.created': {
        label: 'Escalation policy created',
        sentence: (e) => `created escalation policy ${name(e)}`,
      },
      'escalation_policy.updated': {
        label: 'Escalation policy updated',
        sentence: (e) => `updated escalation policy ${name(e)}`,
      },
      'escalation_policy.deleted': {
        label: 'Escalation policy deleted',
        sentence: (e) => `deleted escalation policy ${name(e)}`,
      },
      'schedule.created': {
        label: 'Schedule created',
        sentence: (e) => `created schedule ${name(e)}`,
      },
      'schedule.updated': {
        label: 'Schedule updated',
        sentence: (e) => `updated schedule ${name(e)}`,
      },
      'schedule.override_created': {
        label: 'Override created',
        sentence: (e) => `added an override to schedule ${name(e)}`,
      },
    },
  },
  {
    group: 'Webhooks',
    actions: {
      'webhook.created': {
        label: 'Webhook created',
        sentence: (e) => `created webhook ${name(e)}`,
      },
      'webhook.updated': {
        label: 'Webhook updated',
        sentence: (e) => `updated webhook ${name(e)}`,
      },
      'webhook.disabled': {
        label: 'Webhook disabled',
        sentence: (e) => `disabled webhook ${name(e)}`,
      },
      'webhook.deleted': {
        label: 'Webhook deleted',
        sentence: (e) => `deleted webhook ${name(e)}`,
      },
      'webhook.secret_rotated': {
        label: 'Webhook secret rotated',
        sentence: (e) => `rotated the signing secret of webhook ${name(e)}`,
      },
    },
  },
  {
    group: 'Communication',
    actions: {
      'status_page.created': {
        label: 'Status page created',
        sentence: (e) => `created status page ${name(e)}`,
      },
      'status_page.updated': {
        label: 'Status page updated',
        sentence: (e) => `updated status page ${name(e)}`,
      },
      'postmortem.published': {
        label: 'Postmortem published',
        sentence: (e) => `published postmortem ${name(e)}`,
      },
    },
  },
  {
    group: 'Organization',
    actions: {
      'org.updated': {
        label: 'Organization updated',
        sentence: (e) => {
          const renamed = changed(e, 'name');
          if (renamed) return `renamed the organization from ${renamed.from} to ${renamed.to}`;
          const zone = changed(e, 'timeZone');
          if (zone) return `changed the organization's time zone to ${zone.to}`;
          return 'updated the organization';
        },
      },
      'slack.disconnected': {
        label: 'Slack disconnected',
        sentence: (e) => `disconnected Slack workspace ${name(e)}`,
      },
    },
  },
];

const SPECS = new Map(AUDIT_GROUPS.flatMap((g) => Object.entries(g.actions)));

export const AUDIT_ACTION_OPTIONS = AUDIT_GROUPS.flatMap(({ group, actions }) =>
  Object.entries(actions).map(([value, spec]) => ({ value, label: spec.label, group })),
);

/** What the actor did, in words. The actor's name sits in its own column. */
export function auditSentence(entry: AuditEntry): string {
  const spec = SPECS.get(entry.action);
  if (spec?.sentence) return spec.sentence(entry);
  // An action the UI doesn't know yet: "thing.was_done" on "Label" reads "was done thing Label".
  const [resource = '', verb = ''] = entry.action.split('.');
  const words = (s: string) => s.replace(/_/g, ' ');
  const target = entry.target.label ? ` ${name(entry)}` : '';
  return `${words(verb)} ${words(resource)}${target}`.trim();
}

const TARGET_LABEL: Record<string, string> = {
  escalation_policy: 'Escalation policy',
  status_page: 'Status page',
  org: 'Organization',
};

export function targetType(type: string): string {
  const known = TARGET_LABEL[type];
  if (known) return known;
  const text = type.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}
