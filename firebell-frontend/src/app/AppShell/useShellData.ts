import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import {
  useIncidentCounts,
  useLogout,
  useMe,
  useOrgId,
  useOrgOnCall,
  useOverduePostmortemCount,
  useRole,
} from '@/api/hooks';
import { formatWeekdayTime } from '@/lib/time';
import { useConnectionState } from '@/realtime';

export function useShellData() {
  const { data: me } = useMe();
  const orgId = useOrgId();
  const { can } = useRole();
  const counts = useIncidentCounts();
  const overdue = useOverduePostmortemCount();
  const oncall = useOrgOnCall();
  const logoutMutation = useLogout();
  const navigate = useNavigate();
  const connection = useConnectionState();

  const onCall = useMemo(() => {
    const rows = oncall.data ?? [];
    const mine = rows.find((r) => r.now.user?.id === me?.id);
    if (mine) {
      const until = mine.now.shiftEnd ? ` · until ${formatWeekdayTime(mine.now.shiftEnd)}` : '';
      return { onCall: true, detail: `${mine.schedule.name}${until}` };
    }
    const next = rows
      .filter((r) => r.next.user?.id === me?.id && r.next.shiftStart)
      .map((r) => r.next.shiftStart!)
      .sort()[0];
    return { onCall: false, detail: next ? `next: ${formatWeekdayTime(next)}` : '' };
  }, [oncall.data, me?.id]);

  return {
    // RequireAuth guarantees `me` before the shell renders.
    me: me!,
    memberships: me?.memberships ?? [],
    orgId,
    triggeredCount: counts.data?.triggered ?? 0,
    overduePostmortems: overdue.data ?? 0,
    onCall,
    connected: connection !== 'disconnected',
    canSeeAudit: can('admin'),
    logout: () => logoutMutation.mutate(undefined, { onSettled: () => void navigate('/login') }),
  };
}
