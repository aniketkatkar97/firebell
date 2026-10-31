import { FlaskConical, Radio, RotateCcw, Unplug, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { useMe, useOrgId } from '@/api/hooks';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/form-controls';
import { useConnectionState } from '@/realtime';
import { db } from '../db';
import { mockRealtime } from '../browser';
import { simulator } from './actions';

/** Floating demo control, mock mode only: stands in for Alertmanager and other responders. */
export function SimulatorPanel() {
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState('');
  const { orgId: routeOrg } = useParams();
  const fallback = useOrgId();
  const orgId = routeOrg ?? fallback;
  const { data: me } = useMe();
  const connection = useConnectionState();
  const services = simulator.services(orgId);
  const [serviceId, setServiceId] = useState<string>();

  useEffect(() => {
    setServiceId((current) => (services.some((s) => s.id === current) ? current : services[0]?.id));
    // `services` is a fresh array each render; orgId is what actually changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  if (!me || !db.orgs[orgId]) return null;

  const run = (message: string) => setLog(message);

  return (
    <div className="fixed bottom-4 left-[248px] z-40 max-md:bottom-20 max-md:left-4">
      {open ? (
        <section
          aria-label="Simulator"
          className="grid w-[280px] gap-2.5 rounded-md border border-line bg-surface p-3 shadow-pop"
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold">
              <FlaskConical aria-hidden /> Simulator
            </h2>
            <Button
              variant="ghost"
              size="icon-compact"
              aria-label="Close simulator"
              onClick={() => setOpen(false)}
            >
              <X />
            </Button>
          </div>
          <Select
            aria-label="Service"
            value={serviceId}
            onValueChange={setServiceId}
            options={services.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Button
            variant="primary"
            disabled={!serviceId}
            onClick={() => run(simulator.fireSev1(orgId, serviceId!))}
          >
            Fire SEV1 alert
          </Button>
          <div className="grid gap-1.5">
            <Button onClick={() => run(simulator.fireDuplicate(orgId))}>
              Fire duplicate alert
            </Button>
            <Button onClick={() => run(simulator.advanceEscalation(orgId))}>
              Advance escalation to next level
            </Button>
            <Button onClick={() => run(simulator.otherUserAcks(orgId, me.id))}>
              Another user acknowledges
            </Button>
            <Button onClick={() => run(simulator.resolveFromSource(orgId))}>
              Resolve from source
            </Button>
            {connection === 'connected' ? (
              <Button
                icon={<Unplug />}
                onClick={() => (mockRealtime.drop(), run('Connection dropped.'))}
              >
                Drop connection
              </Button>
            ) : (
              <Button
                icon={<Radio />}
                onClick={() => (mockRealtime.restore(), run('Connection restored.'))}
              >
                Restore connection
              </Button>
            )}
            <Button variant="ghost" icon={<RotateCcw />} onClick={simulator.reset}>
              Reset demo data
            </Button>
          </div>
          <p aria-live="polite" className="min-h-[18px] text-sm text-ink-2">
            {log}
          </p>
        </section>
      ) : (
        <Button icon={<FlaskConical />} className="shadow-pop" onClick={() => setOpen(true)}>
          Simulator
        </Button>
      )}
    </div>
  );
}
