import { useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useVerifyEmail } from '@/api/hooks';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';
import { AuthLayout, authLink } from './AuthLayout';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const verify = useVerifyEmail();
  const started = useRef(false);

  useEffect(() => {
    // StrictMode mounts twice; the token is single-use.
    if (started.current) return;
    started.current = true;
    if (token) verify.mutate(token);
  }, [token, verify]);

  if (!token || verify.isError) {
    return (
      <AuthLayout
        title="This link isn't valid"
        subtitle={verify.isError ? problemMessage(verify.error) : 'The link has no token in it.'}
        footer={
          <Link className={authLink} to="/signup">
            Sign up again
          </Link>
        }
      >
        <></>
      </AuthLayout>
    );
  }
  if (verify.isSuccess) {
    return (
      <AuthLayout title="Email verified" subtitle="Your account is ready. Log in to continue.">
        <Button asChild variant="primary">
          <Link to="/login?next=/orgs/new">Continue</Link>
        </Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout title="Verifying your email">
      <Skeleton className="h-4 w-2/3" />
    </AuthLayout>
  );
}
