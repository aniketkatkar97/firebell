import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAlerts, useIncidents, useOrgId, useRole, useService } from '@/api/hooks';
import type { Service } from '@/api/types';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { NoPermissionPanel, ProblemPanel } from '@/components/ProblemPanel';
import { RelativeTime } from '@/components/RelativeTime';
import { SeverityBadge } from '@/components/SeverityBadge';
import { StatusPill } from '@/components/StatusPill';
import { PanelSkeleton, Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { incidentNumber } from '@/lib/format';
import { IntegrationsTab } from './IntegrationsTab';
import { ServiceSettingsTab } from './ServiceSettingsTab';

const TABS = ['overview', 'integrations', 'settings'] as const;
type Tab = (typeof TABS)[number];

function ListSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="grid">
      {Array.from({ length: 3 }, (_, i) => (
        <div
          key={i}
          className="flex h-11 items-center gap-3 border-b border-line-2 px-3 last:border-0"
        >
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

function OpenIncidents({ service }: { service: Service }) {
  const orgId = useOrgId();
  const filters = useMemo(
    () => ({ serviceId: service.id, status: 'triggered,acknowledged' }),
    [service.id],
  );
  const query = useIncidents(filters);
  const rows = query.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <section aria-labelledby="open-incidents" className="min-w-0">
      <h2 id="open-incidents" className="mb-2 text-md font-semibold">
        Open incidents
      </h2>
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && (
        <div className="rounded-md border border-line bg-surface">
          <ListSkeleton label="Loading open incidents" />
        </div>
      )}
      {!query.isPending && !query.isError && rows.length === 0 && (
        <EmptyState>No open incidents on {service.name}.</EmptyState>
      )}
      {rows.length > 0 && (
        <ul className="overflow-hidden rounded-md border border-line bg-surface">
          {rows.map((incident) => (
            <li
              key={incident.id}
              className="relative flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-2 px-3 py-2 transition-colors duration-150 last:border-0 hover:bg-surface-2"
            >
              <SeverityBadge severity={incident.severity} />
              <span className="mono text-sm text-ink-2">{incidentNumber(incident.number)}</span>
              <Link
                to={`/orgs/${orgId}/incidents/${incident.id}`}
                className="min-w-[40%] flex-1 truncate font-medium text-ink no-underline after:absolute after:inset-0 after:content-[''] hover:underline"
              >
                {incident.title}
              </Link>
              <StatusPill status={incident.status} />
              <RelativeTime
                iso={incident.createdAt}
                live
                className="relative z-[1] text-sm text-ink-2"
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentAlerts({ service }: { service: Service }) {
  const orgId = useOrgId();
  const filters = useMemo(() => ({ serviceId: service.id }), [service.id]);
  const query = useAlerts(filters);
  const rows = query.data?.pages[0]?.data.slice(0, 10) ?? [];
  return (
    <section aria-labelledby="recent-alerts" className="min-w-0">
      <h2 id="recent-alerts" className="mb-2 text-md font-semibold">
        Recent alerts
      </h2>
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && (
        <div className="rounded-md border border-line bg-surface">
          <ListSkeleton label="Loading recent alerts" />
        </div>
      )}
      {!query.isPending && !query.isError && rows.length === 0 && (
        <EmptyState>No alerts yet. Alerts from this service's integrations appear here.</EmptyState>
      )}
      {rows.length > 0 && (
        <ul className="overflow-hidden rounded-md border border-line bg-surface">
          {rows.map((alert) => (
            <li
              key={alert.id}
              className="grid gap-0.5 border-b border-line-2 px-3 py-2 last:border-0"
            >
              <div className="flex items-center gap-2">
                <SeverityBadge severity={alert.severity} />
                <span className="min-w-0 flex-1 truncate text-ink">
                  {alert.incidentId ? (
                    <Link to={`/orgs/${orgId}/incidents/${alert.incidentId}`} className="text-ink">
                      {alert.summary}
                    </Link>
                  ) : (
                    alert.summary
                  )}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-3 text-xs text-ink-3">
                <span className="truncate">
                  {alert.status === 'firing' ? 'Firing' : 'Resolved'} · {alert.source}
                </span>
                <RelativeTime iso={alert.receivedAt} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {query.hasNextPage && (
        <div className="mt-2 flex justify-end">
          <Button asChild size="compact" variant="ghost">
            <Link to={`/orgs/${orgId}/incidents?serviceId=${service.id}`} className="no-underline">
              See incidents for this service
            </Link>
          </Button>
        </div>
      )}
    </section>
  );
}

export default function ServiceDetailPage() {
  const { id = '' } = useParams();
  const orgId = useOrgId();
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = TABS.find((t) => t === raw) ?? 'overview';
  const query = useService(id);

  if (query.isPending) {
    return (
      <div className="grid gap-4">
        <PanelSkeleton lines={2} />
        <PanelSkeleton lines={5} />
      </div>
    );
  }
  if (query.isError) {
    return <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />;
  }
  const service = query.data;

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link to={`/orgs/${orgId}/services`} className="text-ink-3 no-underline hover:underline">
            Services
          </Link>
        }
        title={service.name}
        description={service.description}
      />
      <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <div className="flex gap-1.5">
          <dt className="text-ink-3">Team</dt>
          <dd className="text-ink">{service.team?.name ?? 'None'}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-ink-3">Escalation policy</dt>
          <dd>
            {service.escalationPolicy ? (
              <Link
                className="text-ink"
                to={`/orgs/${orgId}/escalation-policies/${service.escalationPolicy.id}`}
              >
                {service.escalationPolicy.name}
              </Link>
            ) : (
              <span className="font-medium text-brand-ink">None, so nobody gets paged</span>
            )}
          </dd>
        </div>
        <div className="flex items-center gap-1.5">
          <dt className="text-ink-3">Default severity</dt>
          <dd>
            <SeverityBadge severity={service.defaultSeverity} />
          </dd>
        </div>
      </dl>
      <Tabs
        value={tab}
        onValueChange={(value) =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev);
              if (value === 'overview') next.delete('tab');
              else next.set('tab', value);
              return next;
            },
            { replace: true },
          )
        }
      >
        <TabsList aria-label="Service sections" className="mb-4">
          <TabsTrigger value="overview" count={service.openIncidentCount || undefined}>
            Overview
          </TabsTrigger>
          {can('admin') && <TabsTrigger value="integrations">Integrations</TabsTrigger>}
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" tabIndex={-1}>
          <div className="grid gap-5 lg:grid-cols-2">
            <OpenIncidents service={service} />
            <RecentAlerts service={service} />
          </div>
        </TabsContent>
        <TabsContent value="integrations" tabIndex={-1}>
          {can('admin') ? (
            <IntegrationsTab service={service} />
          ) : (
            <NoPermissionPanel detail="Viewing integrations needs the admin role." />
          )}
        </TabsContent>
        <TabsContent value="settings" tabIndex={-1}>
          <ServiceSettingsTab key={service.id} service={service} />
        </TabsContent>
      </Tabs>
    </>
  );
}
