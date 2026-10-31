import { Navigate, Outlet, useLocation, useParams } from 'react-router';
import { lastOrgId, rememberOrg, useAuthStatus, useMe, useOrg } from '@/api/hooks';
import { ProblemPanel, NotFoundPanel } from '@/components/ProblemPanel';
import { DeletionProgress } from '@/features/settings/DeletionProgress';
import { setViewerZone } from '@/lib/time';

function Splash() {
  return <div role="status" aria-label="Loading Firebell" className="min-h-dvh bg-bg" />;
}

/** Signed-in routes. Waits for the boot refresh, then for `Me`. */
export function RequireAuth() {
  const status = useAuthStatus();
  const location = useLocation();
  const me = useMe();
  if (status === 'unknown') return <Splash />;
  if (status === 'signedOut') {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (me.isPending) return <Splash />;
  if (me.isError) {
    return (
      <div className="mx-auto max-w-[560px] p-6">
        <ProblemPanel error={me.error} onRetry={() => void me.refetch()} />
      </div>
    );
  }
  setViewerZone(me.data.timeZone);
  return <Outlet />;
}

/** Public auth pages bounce signed-in users onward. */
export function RedirectIfSignedIn() {
  const status = useAuthStatus();
  const location = useLocation();
  if (status === 'unknown') return <Splash />;
  if (status === 'signedIn') {
    const next = new URLSearchParams(location.search).get('next');
    return <Navigate to={next?.startsWith('/') ? next : '/'} replace />;
  }
  return <Outlet />;
}

/** `/`: no memberships → create an org; else the last-used org. */
export function RootRedirect() {
  const { data: me } = useMe();
  if (!me) return null;
  const last = lastOrgId();
  const org = me.memberships.find((m) => m.orgId === last) ?? me.memberships[0];
  return <Navigate to={org ? `/orgs/${org.orgId}/incidents` : '/orgs/new'} replace />;
}

/** Under `/orgs/:orgId`. Another tenant's org is a plain "Not found". */
export function OrgGuard() {
  const { orgId } = useParams();
  const { data: me } = useMe();
  const org = useOrg();
  const member = me?.memberships.some((m) => m.orgId === orgId);
  if (!member) return <NotFoundPanel />;
  rememberOrg(orgId!);
  if (org.data?.status === 'deleting') {
    return (
      <div className="grid gap-1 rounded-md border border-line bg-surface p-6">
        <h1 className="font-title text-lg">Organization is being deleted</h1>
        <p className="mb-3 text-ink-2">
          {org.data.name} is being removed. This can't be stopped. Its data is no longer available.
        </p>
        <DeletionProgress orgName={org.data.name} />
      </div>
    );
  }
  return <Outlet />;
}
