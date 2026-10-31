import { CircleCheck, CircleSlash } from 'lucide-react';
import { useId } from 'react';
import { z } from 'zod';
import type { WebhookEndpoint } from '@/api/types';
import { CodeSnippet, CopyField } from '@/components/CopyField';
import { OneTimeSecret } from '@/components/OneTimeSecret';
import { FormError } from '@/components/ui/field';
import { Checkbox } from '@/components/ui/form-controls';
import { plural } from '@/lib/format';

export const WEBHOOK_EVENTS = [
  { type: 'incident.created', description: 'A new incident was triggered.' },
  { type: 'incident.acknowledged', description: 'A responder took an incident.' },
  { type: 'incident.resolved', description: 'An incident was resolved.' },
  { type: 'incident.reopened', description: 'A resolved incident was reopened.' },
  { type: 'incident.escalated', description: 'An incident moved to the next escalation level.' },
  { type: 'incident.severity_changed', description: "An incident's severity changed." },
  { type: 'status_update.posted', description: 'An update was posted to a status page.' },
  { type: 'postmortem.published', description: 'A postmortem was published.' },
];

export const webhookSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, 'Enter the URL that should receive events.')
    .regex(/^https:\/\/\S+$/, 'Use a full https:// URL.'),
  description: z.string().trim().max(200, 'Keep it under 200 characters.').optional(),
  events: z.array(z.string()).min(1, 'Choose at least one event.'),
});
export type WebhookValues = z.infer<typeof webhookSchema>;

export function disabledReason(hook: WebhookEndpoint): string {
  return hook.consecutiveFailures > 0
    ? `Turned off after ${plural(hook.consecutiveFailures, 'failed delivery', 'failed deliveries')} in a row`
    : 'Turned off by an admin';
}

export function WebhookStatus({ hook, compact }: { hook: WebhookEndpoint; compact?: boolean }) {
  if (hook.status === 'active') {
    return (
      <span className="inline-flex items-center gap-1.5 text-ink">
        <CircleCheck className="text-ok" aria-hidden />
        Active
      </span>
    );
  }
  return (
    <span className="grid justify-items-end gap-0.5 md:justify-items-start">
      <span className="inline-flex items-center gap-1.5 text-ink">
        <CircleSlash className="text-brand-ink" aria-hidden />
        Disabled
      </span>
      {!compact && <span className="text-xs text-ink-2">{disabledReason(hook)}</span>}
    </span>
  );
}

export function EventCheckboxes({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
  disabled?: boolean;
}) {
  const baseId = useId();
  return (
    <fieldset className="grid min-w-0 gap-1">
      <legend className="mb-1 text-sm font-medium">Events</legend>
      <ul className="grid gap-px overflow-hidden rounded-sm border border-line">
        {WEBHOOK_EVENTS.map((event, i) => {
          const id = `${baseId}-${i}`;
          return (
            <li key={event.type} className="bg-surface">
              <label
                htmlFor={id}
                className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-surface-2"
              >
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  disabled={disabled}
                  checked={value.includes(event.type)}
                  onCheckedChange={(checked) =>
                    onChange(
                      checked === true
                        ? [...value, event.type]
                        : value.filter((v) => v !== event.type),
                    )
                  }
                />
                <span className="grid min-w-0 gap-0.5">
                  <span className="mono text-sm break-all text-ink">{event.type}</span>
                  <span className="text-xs text-ink-2">{event.description}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {error && <FormError>{error}</FormError>}
    </fieldset>
  );
}

const VERIFY_SNIPPET = `// npm install standardwebhooks
import { Webhook } from 'standardwebhooks';

const webhook = new Webhook(process.env.FIREBELL_WEBHOOK_SECRET);

// Pass the raw request body, unparsed. Throws if the
// signature is wrong or the timestamp is too old.
const event = webhook.verify(rawBody, {
  'webhook-id': req.headers['webhook-id'],
  'webhook-timestamp': req.headers['webhook-timestamp'],
  'webhook-signature': req.headers['webhook-signature'],
});`;

/** The signing secret, once, with how to verify it. */
export function SecretReveal({ secret, onDone }: { secret: string; onDone: () => void }) {
  return (
    <OneTimeSecret onDone={onDone}>
      <CopyField label="Signing secret" value={secret} />
      <div className="grid min-w-0 gap-1">
        <p className="text-sm font-medium">Verify each delivery</p>
        <p className="text-xs text-ink-3">
          Firebell signs deliveries with the Standard Webhooks scheme. Reject anything that fails
          this check.
        </p>
        <CodeSnippet code={VERIFY_SNIPPET} label="Copy verification snippet" />
      </div>
    </OneTimeSecret>
  );
}
