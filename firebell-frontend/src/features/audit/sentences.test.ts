import { describe, expect, it } from 'vitest';
import type { AuditEntry } from '@/api/types';
import { auditSentence, formatValue } from './sentences';

const entry = (over: Partial<AuditEntry>): AuditEntry => ({
  id: '1',
  at: '2026-10-13T00:00:00Z',
  actor: { id: 'a', name: 'Meera Iyer' },
  action: 'member.role_changed',
  target: { type: 'member', id: 't', label: 'Arjun Mehta' },
  diff: [{ path: ['role'], from: 'responder', to: 'admin' }],
  ip: '203.0.113.1',
  requestId: 'req_1',
  ...over,
});

describe('auditSentence', () => {
  it('names the person and both roles', () => {
    expect(auditSentence(entry({}))).toBe("changed Arjun's role from responder to admin");
  });

  it('survives a role change with no diff', () => {
    expect(auditSentence(entry({ diff: [] }))).toBe("changed Arjun's role");
  });

  it('reads a rename and a time zone change differently', () => {
    const base = { action: 'org.updated', target: { type: 'org', id: 'o', label: 'Acme' } };
    expect(
      auditSentence(entry({ ...base, diff: [{ path: ['name'], from: 'Old', to: 'Acme' }] })),
    ).toBe('renamed the organization from Old to Acme');
    expect(
      auditSentence(
        entry({ ...base, diff: [{ path: ['timeZone'], from: 'UTC', to: 'Asia/Tokyo' }] }),
      ),
    ).toBe("changed the organization's time zone to Asia/Tokyo");
  });

  it('falls back to words for an action it does not know', () => {
    expect(
      auditSentence(
        entry({
          action: 'status_page.archived',
          target: { type: 'status_page', id: 's', label: 'Acme Status' },
          diff: [],
        }),
      ),
    ).toBe('archived status page Acme Status');
  });
});

describe('formatValue', () => {
  it('shows empties as none, and objects as JSON', () => {
    expect(formatValue(null)).toBe('none');
    expect(formatValue(30)).toBe('30');
    expect(formatValue({ a: 1 })).toBe('{"a":1}');
  });
});
