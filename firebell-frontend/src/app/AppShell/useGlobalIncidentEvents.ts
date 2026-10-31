import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useIncidentCounts, useOrgId } from '@/api/hooks';
import { announce } from '@/lib/announce';
import { incidentNumber } from '@/lib/format';
import { getRealtime } from '@/realtime';

/** SEV1/SEV2 toast and announcement, plus the `(1) Firebell` document title. */
export function useGlobalIncidentEvents() {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const { data: counts } = useIncidentCounts();
  const triggered = counts?.triggered ?? 0;

  useEffect(() => {
    document.title = triggered > 0 ? `(${triggered}) Firebell` : 'Firebell';
    return () => {
      document.title = 'Firebell';
    };
  }, [triggered]);

  useEffect(
    () =>
      getRealtime().on('incident.created', (incident) => {
        if (incident.orgId !== orgId) return;
        if (incident.severity !== 'SEV1' && incident.severity !== 'SEV2') return;
        const label = `New ${incident.severity} incident: ${incident.title}`;
        announce(label);
        toast.error(label, {
          description: `${incidentNumber(incident.number)} · ${incident.service.name}`,
          duration: 10_000,
          action: {
            label: 'View',
            onClick: () => void navigate(`/orgs/${orgId}/incidents/${incident.id}`),
          },
        });
      }),
    [orgId, navigate],
  );
}
