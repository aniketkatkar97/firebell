import { Link, useNavigate, useParams } from 'react-router';
import {
  useAcceptInvitation,
  useAuthStatus,
  useInvitePreview,
  useLogout,
  useMe,
} from '@/api/hooks';
import { isProblem } from '@/api/problem';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';
import { AuthLayout } from './AuthLayout';

export default function InvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const status = useAuthStatus();
  const { data: me } = useMe();
  const preview = useInvitePreview(token);
  const accept = useAcceptInvitation();
  const logout = useLogout();
  const next = encodeURIComponent(`/invite/${token}`);

  if (preview.isPending || status === 'unknown') {
    return (
      <AuthLayout title="Invitation">
        <Skeleton className="h-4 w-2/3" />
      </AuthLayout>
    );
  }
  if (preview.isError) {
    return (
      <AuthLayout title="This invitation isn't valid" subtitle={problemMessage(preview.error)}>
        <Button asChild>
          <Link to="/">Go to Firebell</Link>
        </Button>
      </AuthLayout>
    );
  }

  const invite = preview.data;
  const heading = `Join ${invite.orgName}`;
  const subtitle = (
    <>
      You've been invited as <b className="font-semibold">{invite.role}</b>.
    </>
  );

  if (status === 'signedOut') {
    return (
      <AuthLayout title={heading} subtitle={subtitle}>
        <div className="grid gap-2">
          <Button asChild variant="primary">
            <Link to={`/login?next=${next}`}>Log in as {invite.email}</Link>
          </Button>
          <Button asChild>
            <Link to="/signup">Sign up as {invite.email}</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  const mismatch =
    (me && me.email !== invite.email) ||
    (accept.isError && isProblem(accept.error, 'email-mismatch'));
  if (mismatch) {
    return (
      <AuthLayout
        title="This invitation is for a different email"
        subtitle={
          <>
            It was sent to <b className="font-semibold">{invite.email}</b>, and you're logged in as{' '}
            <b className="font-semibold">{me?.email}</b>. Log out, then log in with the invited
            email.
          </>
        }
      >
        <Button
          variant="primary"
          loading={logout.isPending}
          onClick={() =>
            logout.mutate(undefined, { onSettled: () => void navigate(`/login?next=${next}`) })
          }
        >
          Log out
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={heading} subtitle={subtitle}>
      {accept.isError && <FormError>{problemMessage(accept.error)}</FormError>}
      <Button
        variant="primary"
        loading={accept.isPending}
        onClick={() =>
          accept.mutate(token, {
            onSuccess: ({ orgId }) => void navigate(`/orgs/${orgId}/incidents`, { replace: true }),
          })
        }
      >
        Accept invitation
      </Button>
    </AuthLayout>
  );
}
