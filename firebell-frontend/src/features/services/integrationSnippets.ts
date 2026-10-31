import type { IntegrationType } from '@/api/types';
import { slugify } from '@/lib/format';

export const SIGNATURE_HEADER = 'X-Firebell-Signature';

export const INTEGRATION_TYPES: { value: IntegrationType; label: string; description: string }[] = [
  {
    value: 'generic',
    label: 'Generic',
    description: 'Send JSON from anything that can make a signed HTTP request.',
  },
  {
    value: 'alertmanager',
    label: 'Prometheus Alertmanager',
    description: 'Point a webhook receiver at Firebell. Alerts resolve on their own.',
  },
  {
    value: 'github',
    label: 'GitHub Actions',
    description: 'Open an incident when a workflow run fails.',
  },
];

export type IntegrationSecret = {
  name: string;
  type: IntegrationType;
  ingestUrl: string;
  signingSecret: string;
};

function quoteSingle(value: string) {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function alertmanagerSnippet({ name, ingestUrl, signingSecret }: IntegrationSecret) {
  return `# alertmanager.yml
receivers:
  - name: firebell-${slugify(name) || 'integration'}
    webhook_configs:
      - url: ${quoteSingle(ingestUrl)}
        send_resolved: true
        http_config:
          authorization:
            type: Bearer
            credentials: ${quoteSingle(signingSecret)}
`;
}

export function githubSnippet({ ingestUrl, signingSecret }: IntegrationSecret) {
  return `# Repository → Settings → Webhooks → Add webhook
Payload URL:   ${ingestUrl}
Content type:  application/json
Secret:        ${signingSecret}
SSL:           Enable SSL verification
Events:        Let me select individual events → Workflow runs
Active:        Yes
`;
}

export function curlSnippet({ ingestUrl, signingSecret }: IntegrationSecret) {
  return `BODY='{"summary":"Error rate above 5%","severity":"SEV2","fingerprint":"checkout-errors","status":"firing"}'
SIGNATURE=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac ${quoteSingle(signingSecret)} | sed 's/^.* //')

curl -X POST ${quoteSingle(ingestUrl)} \\
  -H 'Content-Type: application/json' \\
  -H "${SIGNATURE_HEADER}: sha256=$SIGNATURE" \\
  -d "$BODY"
`;
}

export function snippetFor(secret: IntegrationSecret): { title: string; code: string } {
  if (secret.type === 'alertmanager') {
    return { title: 'Alertmanager webhook_configs', code: alertmanagerSnippet(secret) };
  }
  if (secret.type === 'github') {
    return { title: 'GitHub webhook settings', code: githubSnippet(secret) };
  }
  return { title: 'curl example', code: curlSnippet(secret) };
}
