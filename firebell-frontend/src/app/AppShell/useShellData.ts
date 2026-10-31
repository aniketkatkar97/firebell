// Phase 1 placeholder. Phase 2 replaces this with data from src/api.
export type ShellMembership = { orgId: string; orgName: string; orgSlug: string; role: string };

export function useShellData() {
  return {
    me: { id: 'me', name: 'Priya Nair', email: 'priya@acme.dev', avatarColor: undefined },
    memberships: [
      { orgId: 'demo', orgName: 'Acme', orgSlug: 'acme', role: 'responder' },
    ] as ShellMembership[],
    orgId: 'demo',
    triggeredCount: 3,
    overduePostmortems: 0,
    onCall: { onCall: true, detail: 'Payments primary · until Fri 09:00' },
    connected: true,
    canSeeAudit: true,
    logout: () => undefined,
  };
}
