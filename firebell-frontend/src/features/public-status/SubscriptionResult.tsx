import { useEffect, useRef } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { problemMessage } from '@/lib/forms';

type Mutation = {
  mutate: (token: string) => void;
  isError: boolean;
  isSuccess: boolean;
  error: unknown;
};

/** POSTs the emailed token once on load, then shows the outcome. */
export function SubscriptionResult({
  mutation,
  loading,
  success,
  successDetail,
}: {
  mutation: Mutation;
  loading: string;
  success: string;
  successDetail: string;
}) {
  const { slug = '' } = useParams();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const started = useRef(false);

  useEffect(() => {
    // StrictMode mounts twice; the token is single-use.
    if (started.current) return;
    started.current = true;
    if (token) mutation.mutate(token);
  }, [token, mutation]);

  const failed = !token || mutation.isError;
  const title = failed ? "This link isn't valid" : mutation.isSuccess ? success : loading;
  const detail = failed
    ? token
      ? problemMessage(mutation.error)
      : 'The link has no token in it.'
    : mutation.isSuccess
      ? successDetail
      : null;

  return (
    <main className="grid min-h-dvh place-items-center bg-bg p-4">
      <div
        role="status"
        className="grid w-full max-w-[480px] justify-items-start gap-3 rounded-md border border-line bg-surface p-6"
      >
        <h1 className="font-title text-xl">{title}</h1>
        {detail ? <p className="text-ink-2">{detail}</p> : <Skeleton className="h-4 w-2/3" />}
        {(failed || mutation.isSuccess) && (
          <Button asChild>
            <Link to={`/status/${encodeURIComponent(slug)}`}>View status page</Link>
          </Button>
        )}
      </div>
    </main>
  );
}
