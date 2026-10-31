import { z } from 'zod';

// Zod mirror of docs/api-contract.md. Orval replaces this once ../firebell-backend/openapi.json
// exists. Plain z.object strips unknown fields, so additive backend changes stay harmless.

const obj = z.object;

export const idSchema = z.string();
export const isoSchema = z.string();
export const roleSchema = z.enum(['viewer', 'responder', 'admin', 'owner']);
export const severitySchema = z.enum(['SEV1', 'SEV2', 'SEV3', 'SEV4']);
export const incidentStatusSchema = z.enum(['triggered', 'acknowledged', 'resolved']);
export const channelSchema = z.enum(['push', 'slack', 'email']);
export const componentStatusSchema = z.enum([
  'operational',
  'degraded',
  'partial_outage',
  'major_outage',
  'maintenance',
]);

export const userRefSchema = obj({
  id: idSchema,
  name: z.string(),
  email: z.string().optional(),
  avatarColor: z.string().optional(),
});

export const membershipSchema = obj({
  orgId: idSchema,
  orgName: z.string(),
  orgSlug: z.string(),
  role: roleSchema,
});

export const meSchema = obj({
  id: idSchema,
  email: z.string(),
  name: z.string(),
  timeZone: z.string(),
  emailVerified: z.boolean(),
  twoFactor: z.boolean(),
  memberships: z.array(membershipSchema),
  // Not in the contract's Me type; see docs/contract-drift.md.
  avatarColor: z.string().optional(),
});

export const authTokenSchema = obj({
  accessToken: z.string(),
  expiresIn: z.number(),
});
export const loginResponseSchema = authTokenSchema.extend({ user: meSchema });
export const signupResponseSchema = obj({ user: obj({ id: idSchema, email: z.string() }) });

export const orgSchema = obj({
  id: idSchema,
  name: z.string(),
  slug: z.string(),
  timeZone: z.string(),
  status: z.enum(['active', 'deleting']),
  settings: obj({ weeklyReport: z.boolean() }),
});
export const memberSchema = obj({ user: userRefSchema, role: roleSchema, joinedAt: isoSchema });
export const invitationSchema = obj({
  id: idSchema,
  email: z.string(),
  role: roleSchema,
  invitedBy: userRefSchema,
  expiresAt: isoSchema,
});
export const teamSchema = obj({ id: idSchema, name: z.string(), members: z.array(userRefSchema) });

const namedRef = obj({ id: idSchema, name: z.string() });

export const serviceSchema = obj({
  id: idSchema,
  name: z.string(),
  description: z.string().optional(),
  team: namedRef.nullable(),
  escalationPolicy: namedRef.nullable(),
  defaultSeverity: severitySchema,
  autoResolve: z.boolean(),
  ackTimeoutMinutes: z.number().nullable(),
  groupingLabels: z.array(z.string()),
  slackChannelId: z.string().nullable(),
  openIncidentCount: z.number(),
  createdAt: isoSchema,
  // Not in the contract; see docs/contract-drift.md.
  lastAlertAt: isoSchema.nullable().optional(),
});

export const integrationTypeSchema = z.enum(['generic', 'alertmanager', 'github']);
export const integrationSchema = obj({
  id: idSchema,
  name: z.string(),
  type: integrationTypeSchema,
  keyPrefix: z.string(),
  lastUsedAt: isoSchema.nullable(),
  createdAt: isoSchema,
  ingestUrl: z.string().optional(),
  signingSecret: z.string().optional(),
});

export const alertSchema = obj({
  id: idSchema,
  serviceId: idSchema,
  incidentId: idSchema.nullable(),
  status: z.enum(['firing', 'resolved']),
  severity: severitySchema,
  summary: z.string(),
  details: z.string().optional(),
  labels: z.record(z.string(), z.string()),
  fingerprint: z.string(),
  source: z.string(),
  occurredAt: isoSchema,
  receivedAt: isoSchema,
  raw: z.unknown().optional(),
});

export const incidentSummarySchema = obj({
  id: idSchema,
  number: z.number(),
  title: z.string(),
  status: incidentStatusSchema,
  severity: severitySchema,
  service: obj({ id: idSchema, name: z.string(), teamName: z.string().optional() }),
  assignee: userRefSchema.nullable(),
  alertCount: z.number(),
  createdAt: isoSchema,
  ackedAt: isoSchema.nullable(),
  resolvedAt: isoSchema.nullable(),
  escalation: obj({
    currentLevel: z.number(),
    nextAt: isoSchema.nullable(),
    exhausted: z.boolean(),
  }),
});

export const incidentSchema = incidentSummarySchema.extend({
  description: z.string().optional(),
  responders: z.array(userRefSchema),
  dedupKey: z.string(),
  escalation: obj({
    currentLevel: z.number(),
    nextAt: isoSchema.nullable(),
    exhausted: z.boolean(),
    policyId: idSchema,
    policyName: z.string(),
    levels: z.array(
      obj({
        level: z.number(),
        label: z.string(),
        pagedAt: isoSchema.nullable(),
        targets: z.array(z.string()),
      }),
    ),
  }),
  statusPages: z.array(
    obj({
      id: idSchema,
      title: z.string(),
      componentName: z.string(),
      componentStatus: componentStatusSchema,
    }),
  ),
  postmortemId: idSchema.nullable(),
  postmortemRequired: z.boolean(),
  reopenCount: z.number(),
  version: z.number(),
});

export const timelineEventTypeSchema = z.enum([
  'incident.triggered',
  'incident.acknowledged',
  'incident.unacknowledged',
  'incident.resolved',
  'incident.reopened',
  'incident.escalated',
  'escalation.exhausted',
  'incident.severity_changed',
  'incident.assigned',
  'alert.grouped',
  'notification.sent',
  'notification.failed',
  'responder.added',
  'note.added',
  'status_update.posted',
  'postmortem.created',
]);

export const timelineActorSchema = z.discriminatedUnion('type', [
  obj({
    type: z.literal('user'),
    id: idSchema,
    name: z.string(),
    via: z.enum(['web', 'slack', 'api']).optional(),
  }),
  obj({ type: z.literal('source'), name: z.string() }),
  obj({ type: z.literal('system') }),
]);

export const timelineEventSchema = obj({
  id: idSchema,
  at: isoSchema,
  type: timelineEventTypeSchema,
  actor: timelineActorSchema,
  data: z.record(z.string(), z.unknown()),
});

export const escalationTargetSchema = obj({
  type: z.enum(['user', 'schedule', 'team']),
  id: idSchema,
  name: z.string(),
});
export const escalationPolicySchema = obj({
  id: idSchema,
  name: z.string(),
  repeat: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  version: z.number(),
  levels: z.array(obj({ delayMinutes: z.number(), targets: z.array(escalationTargetSchema) })),
  services: z.array(namedRef),
});

export const weekdaySchema = z.enum(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
export const scheduleLayerSchema = obj({
  name: z.string(),
  start: isoSchema,
  rotation: z.enum(['daily', 'weekly']),
  handoffTime: z.string(),
  participants: z.array(userRefSchema),
  restrictions: z
    .array(obj({ days: z.array(weekdaySchema), from: z.string(), to: z.string() }))
    .optional(),
});
export const scheduleOverrideSchema = obj({
  id: idSchema,
  user: userRefSchema,
  start: isoSchema,
  end: isoSchema,
  createdBy: userRefSchema,
});
export const scheduleSchema = obj({
  id: idSchema,
  name: z.string(),
  timeZone: z.string(),
  layers: z.array(scheduleLayerSchema),
  overrides: z.array(scheduleOverrideSchema),
});
export const onCallSchema = obj({
  user: userRefSchema.nullable(),
  source: z.enum(['override', 'layer', 'none']),
  layer: z.string().optional(),
  shiftStart: isoSchema.optional(),
  shiftEnd: isoSchema.optional(),
});
export const shiftSchema = obj({
  user: userRefSchema,
  start: isoSchema,
  end: isoSchema,
  source: z.enum(['layer', 'override']),
  layer: z.string().optional(),
});
export const shiftsResponseSchema = obj({
  layers: z.array(obj({ name: z.string(), shifts: z.array(shiftSchema) })),
  overrides: z.array(shiftSchema),
  final: z.array(shiftSchema),
});
export const orgOnCallSchema = obj({
  schedule: obj({ id: idSchema, name: z.string(), timeZone: z.string() }),
  now: onCallSchema,
  next: onCallSchema,
});

export const contactMethodSchema = obj({
  id: idSchema,
  type: channelSchema,
  label: z.string(),
  address: z.string().optional(),
  verified: z.boolean(),
});
export const notificationRuleSchema = obj({
  severity: severitySchema,
  steps: z.array(obj({ channel: channelSchema, delayMinutes: z.number() })),
});
export const notificationRulesSchema = obj({ rules: z.array(notificationRuleSchema) });
export const deliverySchema = obj({
  id: idSchema,
  user: userRefSchema,
  channel: channelSchema,
  status: z.enum(['queued', 'sent', 'failed']),
  attempts: z.array(obj({ at: isoSchema, ok: z.boolean(), error: z.string().optional() })),
  createdAt: isoSchema,
});
export const sessionSchema = obj({
  id: idSchema,
  device: z.string(),
  ip: z.string(),
  lastUsedAt: isoSchema,
  current: z.boolean(),
});
export const twoFactorSetupSchema = obj({ otpauthUrl: z.string(), qrSvg: z.string() });
export const recoveryCodesSchema = obj({ recoveryCodes: z.array(z.string()) });

export const statusPageComponentSchema = obj({
  name: z.string(),
  serviceIds: z.array(idSchema),
  status: componentStatusSchema,
  override: obj({ status: componentStatusSchema, until: isoSchema.nullable() }).optional(),
});
export const statusPageSchema = obj({
  id: idSchema,
  slug: z.string(),
  title: z.string(),
  subscriberCount: z.number(),
  components: z.array(statusPageComponentSchema),
});
export const publicUpdatePhaseSchema = z.enum([
  'investigating',
  'identified',
  'monitoring',
  'resolved',
]);
export const publicStatusSchema = obj({
  title: z.string(),
  overall: componentStatusSchema,
  components: z.array(obj({ name: z.string(), status: componentStatusSchema })),
  activeIncidents: z.array(
    obj({
      title: z.string(),
      startedAt: isoSchema,
      updates: z.array(obj({ phase: publicUpdatePhaseSchema, message: z.string(), at: isoSchema })),
    }),
  ),
  updatedAt: isoSchema,
});
export const uptimeSchema = obj({
  components: z.array(
    obj({
      name: z.string(),
      days: z.array(obj({ date: z.string(), uptimePct: z.number(), worst: componentStatusSchema })),
    }),
  ),
});

export const postmortemSchema = obj({
  id: idSchema,
  incident: incidentSummarySchema,
  status: z.enum(['draft', 'in_review', 'published']),
  dueAt: isoSchema.nullable(),
  author: userRefSchema,
  summary: z.string(),
  impact: z.string(),
  rootCause: z.string(),
  timeline: z.array(obj({ at: isoSchema, text: z.string() })),
  wentWell: z.string(),
  wentPoorly: z.string(),
  actionItems: z.array(
    obj({
      id: idSchema,
      text: z.string(),
      owner: userRefSchema.nullable(),
      dueDate: z.string().nullable(),
      done: z.boolean(),
    }),
  ),
  attachments: z.array(
    obj({ id: idSchema, fileName: z.string(), contentType: z.string(), size: z.number() }),
  ),
  updatedAt: isoSchema,
});
export const presignSchema = obj({
  uploadId: idSchema,
  url: z.string(),
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  expiresAt: isoSchema,
});
export const uploadUrlSchema = obj({ url: z.string(), expiresAt: isoSchema });

export const webhookEndpointSchema = obj({
  id: idSchema,
  url: z.string(),
  description: z.string().optional(),
  events: z.array(z.string()),
  status: z.enum(['active', 'disabled']),
  consecutiveFailures: z.number(),
  createdAt: isoSchema,
  signingSecret: z.string().optional(),
});
export const webhookDeliverySchema = obj({
  id: idSchema,
  eventType: z.string(),
  status: z.enum(['pending', 'succeeded', 'failed']),
  attempts: z.array(
    obj({
      at: isoSchema,
      responseCode: z.number().nullable(),
      durationMs: z.number(),
      error: z.string().optional(),
    }),
  ),
  nextRetryAt: isoSchema.nullable(),
});

export const auditEntrySchema = obj({
  id: idSchema,
  at: isoSchema,
  actor: userRefSchema,
  action: z.string(),
  target: obj({ type: z.string(), id: idSchema, label: z.string().optional() }),
  diff: z.array(obj({ path: z.array(z.string()), from: z.unknown(), to: z.unknown() })),
  ip: z.string(),
  requestId: z.string(),
});

export const analyticsSummarySchema = obj({
  incidents: obj({
    total: z.number(),
    SEV1: z.number(),
    SEV2: z.number(),
    SEV3: z.number(),
    SEV4: z.number(),
  }),
  mttaSeconds: z.number().nullable(),
  mttrSeconds: z.number().nullable(),
  ackedWithin5mPct: z.number().nullable(),
  escalationExhausted: z.number(),
});
export const analyticsServiceSchema = obj({
  service: namedRef,
  incidents: z.number(),
  mttaSeconds: z.number().nullable(),
  mttrSeconds: z.number().nullable(),
});
export const analyticsVolumeSchema = obj({
  bucket: isoSchema,
  SEV1: z.number(),
  SEV2: z.number(),
  SEV3: z.number(),
  SEV4: z.number(),
});
export const noisyServiceSchema = obj({
  service: namedRef,
  alertCount: z.number(),
  incidentCount: z.number(),
});
export const reportSettingsSchema = obj({
  weeklyEnabled: z.boolean(),
  recipients: z.array(z.enum(['owners', 'admins'])),
});
export const slackStateSchema = obj({
  connected: z.boolean(),
  teamName: z.string().optional(),
});
export const deletionStateSchema = obj({
  status: z.enum(['running', 'done', 'failed']),
  steps: z.array(obj({ name: z.string(), status: z.string() })),
});
export const deletionStartSchema = obj({ deletionId: idSchema, status: z.string() });
export const bulkAckSchema = obj({
  results: z.array(
    obj({
      id: idSchema,
      ok: z.boolean(),
      problem: obj({
        type: z.string(),
        title: z.string(),
        status: z.number(),
        detail: z.string().optional(),
      }).optional(),
    }),
  ),
});
export const inviteAcceptSchema = obj({ orgId: idSchema, role: roleSchema });
export const invitePreviewSchema = obj({
  orgName: z.string(),
  role: roleSchema,
  email: z.string(),
});

export function pageSchema<T extends z.ZodType>(item: T) {
  return obj({ data: z.array(item), nextCursor: z.string().nullable() });
}
