import { describe, expect, it } from 'vitest';
import { snippetFor, type IntegrationSecret } from './integrationSnippets';

const base: Omit<IntegrationSecret, 'type'> = {
  name: 'Prod Alertmanager',
  ingestUrl: 'https://api.firebell.dev/v1/ingest/abc',
  signingSecret: 'whsec_123',
};

describe('snippetFor', () => {
  it('gives Alertmanager webhook_configs YAML', () => {
    const { code } = snippetFor({ ...base, type: 'alertmanager' });
    expect(code).toContain('name: firebell-prod-alertmanager');
    expect(code).toContain('webhook_configs:');
    expect(code).toContain("- url: 'https://api.firebell.dev/v1/ingest/abc'");
    expect(code).toContain("credentials: 'whsec_123'");
  });

  it('gives GitHub webhook settings', () => {
    const { code } = snippetFor({ ...base, type: 'github' });
    expect(code).toContain('Payload URL:   https://api.firebell.dev/v1/ingest/abc');
    expect(code).toContain('Secret:        whsec_123');
    expect(code).toContain('Workflow runs');
  });

  it('gives a curl example with an HMAC header', () => {
    const { code } = snippetFor({ ...base, type: 'generic' });
    expect(code).toContain("openssl dgst -sha256 -hmac 'whsec_123'");
    expect(code).toContain('X-Firebell-Signature: sha256=$SIGNATURE');
    expect(code).toContain("curl -X POST 'https://api.firebell.dev/v1/ingest/abc'");
  });
});
