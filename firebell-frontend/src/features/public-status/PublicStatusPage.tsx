import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useParams } from 'react-router';
import { z } from 'zod';
import { usePublicStatus, usePublicUptime, useSubscribe } from '@/api/hooks';
import { toProblem } from '@/api/problem';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { applyProblem } from '@/lib/forms';
import {
  StatusPageView,
  SUBSCRIBE_INPUT_ID,
  subscribeHint,
  type StatusViewComponent,
} from './StatusPageView';

const schema = z.object({ email: z.email('Enter a valid email address.') });
type Values = z.infer<typeof schema>;

function SubscribeForm({ slug }: { slug: string }) {
  const subscribe = useSubscribe(slug);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { email: '' },
  });

  if (sentTo) {
    return (
      <p role="status" className="rounded-sm bg-ok-soft px-3 py-2 text-ink">
        <span className="font-semibold">Check your inbox to confirm.</span> We sent a link to{' '}
        <span className="break-all">{sentTo}</span>.
      </p>
    );
  }

  const fieldError = errors.email?.message;
  return (
    <form
      noValidate
      onSubmit={handleSubmit((values) => {
        setFormError(null);
        return subscribe
          .mutateAsync(values.email)
          .then(() => setSentTo(values.email))
          .catch((e: unknown) => setFormError(applyProblem(e, setError, ['email'])));
      })}
    >
      <div className="flex flex-wrap gap-2">
        <label htmlFor={SUBSCRIBE_INPUT_ID} className="sr-only">
          Email address
        </label>
        <Input
          id={SUBSCRIBE_INPUT_ID}
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${SUBSCRIBE_INPUT_ID}-error` : undefined}
          className="min-w-[200px] flex-1 bg-surface"
          {...register('email')}
        />
        <Button type="submit" variant="primary" loading={subscribe.isPending}>
          Subscribe
        </Button>
      </div>
      {fieldError && (
        <div className="mt-1.5">
          <FormError id={`${SUBSCRIBE_INPUT_ID}-error`}>{fieldError}</FormError>
        </div>
      )}
      {formError && (
        <div className="mt-1.5">
          <FormError>{formError}</FormError>
        </div>
      )}
      <p className="mt-2 text-xs text-ink-3">{subscribeHint}</p>
    </form>
  );
}

function LoadingPage() {
  return (
    <div
      role="status"
      aria-label="Loading status"
      className="mx-auto max-w-[820px] px-5 pt-9 pb-12"
    >
      <div className="mb-6 flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-8 w-40" />
      </div>
      <Skeleton className="mb-[22px] h-[52px] w-full rounded-md" />
      <div className="mb-[22px] rounded-md border border-line bg-surface">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-2.5 border-b border-line-2 px-4 py-3.5 last:border-0">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-[30px] w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="mx-auto grid max-w-[480px] gap-2 px-5 py-24 text-center">
      <h1 className="font-title text-xl">Status page not found</h1>
      <p className="text-ink-2">Check the address, or ask the company for its status page link.</p>
    </div>
  );
}

export default function PublicStatusPage() {
  const { slug = '' } = useParams();
  const status = usePublicStatus(slug);
  const uptime = usePublicUptime(slug);
  const title = status.data?.title;

  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = title;
    return () => {
      document.title = previous;
    };
  }, [title]);

  const components = useMemo<StatusViewComponent[]>(() => {
    const history = new Map(uptime.data?.components.map((c) => [c.name, c.days]));
    return (status.data?.components ?? []).map((c) => ({
      ...c,
      // If the history can't load, the live status still shows, without bars.
      days: uptime.isError ? [] : uptime.data ? (history.get(c.name) ?? []) : undefined,
    }));
  }, [status.data, uptime.data, uptime.isError]);

  return (
    <main className="min-h-dvh bg-bg">
      {status.data ? (
        <StatusPageView
          title={status.data.title}
          overall={status.data.overall}
          components={components}
          activeIncidents={status.data.activeIncidents}
          updatedAt={status.data.updatedAt}
          subscribe={<SubscribeForm slug={slug} />}
        />
      ) : status.isPending ? (
        <LoadingPage />
      ) : toProblem(status.error).status === 404 ? (
        <NotFoundPage />
      ) : (
        <div className="mx-auto max-w-[820px] px-5 py-9">
          <ProblemPanel error={status.error} onRetry={() => void status.refetch()} />
        </div>
      )}
    </main>
  );
}
