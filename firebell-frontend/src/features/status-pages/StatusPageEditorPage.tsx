import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import {
  useDeleteStatusPage,
  useOrgId,
  usePublicStatus,
  usePublicUptime,
  useRole,
  useStatusPage,
  useUpdateStatusPage,
} from '@/api/hooks';
import { isProblem } from '@/api/problem';
import type { StatusPage } from '@/api/types';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PanelSkeleton, Skeleton } from '@/components/ui/skeleton';
import {
  StatusPageView,
  SubscribePreview,
  type StatusViewComponent,
} from '@/features/public-status/StatusPageView';
import { emptyHistory, worstOf } from '@/features/public-status/statusModel';
import { applyProblem, problemMessage } from '@/lib/forms';
import { viewerZone } from '@/lib/time';
import { ComponentsEditor } from './ComponentsEditor';
import {
  editorSchema,
  previewStatus,
  toFormValues,
  toPatch,
  type EditorValues,
} from './editorModel';
import { SlugHelper } from './SlugHelper';
import { useSlugCheck } from './useSlugCheck';

/** The public page's own component, fed from the form's current values. */
function LivePreview({ page }: { page: StatusPage }) {
  const values = useWatch<EditorValues>() as EditorValues;
  const publicStatus = usePublicStatus(page.slug);
  const uptime = usePublicUptime(page.slug);
  const zone = viewerZone();
  const history = useMemo(() => emptyHistory(), []);

  const now = new Date().toISOString();
  const components: StatusViewComponent[] = (values.components ?? []).map((c, i) => ({
    name: c.name?.trim() || `Component ${i + 1}`,
    status: previewStatus(
      c,
      page.components.find((s) => s.name === c.name),
      zone,
      now,
    ),
    days: uptime.data?.components.find((u) => u.name === c.name)?.days ?? history,
  }));

  return (
    <section
      aria-labelledby="sp-preview"
      className="overflow-hidden rounded-md border border-line bg-bg lg:sticky lg:top-[68px]"
    >
      <h2 id="sp-preview" className="label-caps border-b border-line bg-surface px-3.5 py-2.5">
        Live preview, unsaved changes included
      </h2>
      <div data-testid="status-preview">
        <StatusPageView
          preview
          title={values.title?.trim() || 'Untitled status page'}
          overall={worstOf(components.map((c) => c.status))}
          components={components}
          activeIncidents={publicStatus.data?.activeIncidents ?? []}
          subscribe={<SubscribePreview />}
        />
      </div>
    </section>
  );
}

function DangerZone({ page }: { page: StatusPage }) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const remove = useDeleteStatusPage();
  const [confirming, setConfirming] = useState(false);
  return (
    <section
      aria-labelledby="sp-danger"
      className="mt-5 grid gap-2 rounded-md border border-line bg-surface p-4"
    >
      <h2 id="sp-danger" className="text-md font-semibold">
        Danger zone
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[52ch] text-ink-2">
          Deleting removes the public page and its {page.subscriberCount} subscribers.
        </p>
        <Button variant="destructive" onClick={() => setConfirming(true)}>
          Delete status page
        </Button>
      </div>
      <ConfirmDialog
        destructive
        open={confirming}
        onOpenChange={setConfirming}
        title={`Delete ${page.title}?`}
        description={`/status/${page.slug} stops working and ${page.subscriberCount} subscribers stop getting updates. This can't be undone.`}
        confirmLabel="Delete status page"
        loading={remove.isPending}
        onConfirm={() =>
          remove.mutate(page.id, {
            onSuccess: () => {
              toast.success(`Status page ${page.title} deleted`);
              void navigate(`/orgs/${orgId}/status-pages`);
            },
            onError: (e) => {
              setConfirming(false);
              toast.error(problemMessage(e));
            },
          })
        }
      />
    </section>
  );
}

function Editor({ page }: { page: StatusPage }) {
  const orgId = useOrgId();
  const { can } = useRole();
  const readOnly = !can('admin');
  const zone = viewerZone();
  const update = useUpdateStatusPage(page.id);
  const slug = useSlugCheck(page.slug);
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<EditorValues>({
    resolver: zodResolver(editorSchema),
    mode: 'onBlur',
    defaultValues: toFormValues(page, zone),
  });
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = form;

  const slugField = register('slug', {
    onChange: () => slug.reset(),
    onBlur: (e: { target: { value: string } }) => slug.check(e.target.value),
  });

  return (
    <>
      <PageHeader
        breadcrumb={
          <Link to={`/orgs/${orgId}/status-pages`} className="text-ink-3">
            Status pages
          </Link>
        }
        title={page.title}
        actions={
          <Button asChild>
            <a href={`/status/${page.slug}`} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden />
              View public page
            </a>
          </Button>
        }
      />
      {readOnly && (
        <div className="mb-3.5 flex items-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2.5 text-ink-2">
          <Lock className="shrink-0 text-ink-3" aria-hidden />
          Editing a status page needs the admin role.
        </div>
      )}
      <FormProvider {...form}>
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <div className="min-w-0">
            <form
              noValidate
              className="grid gap-5 rounded-md border border-line bg-surface p-4"
              onSubmit={handleSubmit((values) => {
                setFormError(null);
                if (slug.state === 'taken') return;
                return update
                  .mutateAsync(toPatch(values, zone))
                  .then((saved) => {
                    reset(toFormValues(saved, zone));
                    slug.reset();
                    toast.success(`Status page ${saved.title} saved`);
                  })
                  .catch((e: unknown) => {
                    if (isProblem(e) && e.problem.type === 'slug-taken') {
                      setError('slug', { message: 'That slug is taken. Choose a different one.' });
                    } else {
                      setFormError(applyProblem(e, setError, ['title', 'slug']));
                    }
                  });
              })}
            >
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Field label="Title" required error={errors.title?.message}>
                  <Input disabled={readOnly} {...register('title')} />
                </Field>
                <Field
                  label="Slug"
                  required
                  error={errors.slug?.message}
                  helper={<SlugHelper state={slug.state} warnOnChange />}
                >
                  <Input disabled={readOnly} className="mono text-sm" {...slugField} />
                </Field>
              </div>
              <ComponentsEditor readOnly={readOnly} />
              {formError && <FormError>{formError}</FormError>}
              {!readOnly && (
                <div className="flex items-center justify-end gap-3">
                  {isDirty && <span className="text-sm text-ink-3">Unsaved changes</span>}
                  <Button type="submit" variant="primary" loading={update.isPending}>
                    Save changes
                  </Button>
                </div>
              )}
            </form>
            {!readOnly && <DangerZone page={page} />}
          </div>
          <LivePreview page={page} />
        </div>
      </FormProvider>
    </>
  );
}

export default function StatusPageEditorPage() {
  const { id = '' } = useParams();
  const query = useStatusPage(id);
  if (query.data) return <Editor key={query.data.id} page={query.data} />;
  if (query.isError) {
    return <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />;
  }
  return (
    <>
      <div className="mb-3.5 grid gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-7 w-48" />
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <PanelSkeleton lines={6} />
        <PanelSkeleton lines={6} />
      </div>
    </>
  );
}
