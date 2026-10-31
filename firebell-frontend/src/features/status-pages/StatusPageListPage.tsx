import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { useCreateStatusPage, useOrgId, useRole, useStatusPages } from '@/api/hooks';
import { isProblem } from '@/api/problem';
import type { StatusPage } from '@/api/types';
import { CopyButton } from '@/components/CopyButton';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { ProblemPanel } from '@/components/ProblemPanel';
import { ComponentStatusPill } from '@/components/StatusPill';
import { Button } from '@/components/ui/button';
import { DataTable, type Column } from '@/components/ui/data-table';
import { Dialog, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Tooltip } from '@/components/ui/menu';
import { TableSkeleton } from '@/components/ui/skeleton';
import { worstOf } from '@/features/public-status/statusModel';
import { slugify } from '@/lib/format';
import { applyProblem } from '@/lib/forms';
import { SLUG_MESSAGE, SLUG_PATTERN } from './editorModel';
import { SlugHelper } from './SlugHelper';
import { useSlugCheck } from './useSlugCheck';

const publicPath = (slug: string) => `/status/${slug}`;

const columns: Column<StatusPage>[] = [
  { id: 'title', header: 'Title', primary: true, cell: (p) => p.title },
  {
    id: 'url',
    header: 'Public URL',
    cell: (p) => (
      <span className="relative z-[1] inline-flex items-center gap-1">
        <span className="mono text-sm">{publicPath(p.slug)}</span>
        <CopyButton
          value={`${window.location.origin}${publicPath(p.slug)}`}
          label={`Copy public URL of ${p.title}`}
        />
        <Button asChild variant="ghost" size="icon-compact">
          <a
            href={publicPath(p.slug)}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open ${p.title} in a new tab`}
          >
            <ExternalLink />
          </a>
        </Button>
      </span>
    ),
  },
  {
    id: 'components',
    header: 'Components',
    align: 'right',
    width: '110px',
    cell: (p) => <span className="mono text-sm">{p.components.length}</span>,
  },
  {
    id: 'subscribers',
    header: 'Subscribers',
    align: 'right',
    width: '110px',
    cell: (p) => <span className="mono text-sm">{p.subscriberCount}</span>,
  },
  {
    id: 'status',
    header: 'Current status',
    width: '150px',
    cell: (p) => <ComponentStatusPill status={worstOf(p.components.map((c) => c.status))} />,
  },
];

const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title.'),
  slug: z.string().regex(SLUG_PATTERN, SLUG_MESSAGE),
});
type Values = z.infer<typeof schema>;

function NewStatusPageDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const orgId = useOrgId();
  const navigate = useNavigate();
  const create = useCreateStatusPage();
  const slug = useSlugCheck();
  const [slugEdited, setSlugEdited] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { title: '', slug: '' },
  });

  const close = (next: boolean) => {
    if (!next) {
      reset();
      slug.reset();
      setSlugEdited(false);
      setFormError(null);
    }
    onOpenChange(next);
  };

  const titleField = register('title', {
    onChange: (e: { target: { value: string } }) => {
      if (!slugEdited) setValue('slug', slugify(e.target.value).slice(0, 40));
    },
    onBlur: () => {
      if (!slugEdited) slug.check(getValues('slug'));
    },
  });
  const slugField = register('slug', {
    onChange: () => {
      setSlugEdited(true);
      slug.reset();
    },
    onBlur: (e: { target: { value: string } }) => slug.check(e.target.value),
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent
        title="New status page"
        description="Give customers one place to check what's working. You can add components next."
      >
        <form
          noValidate
          className="grid gap-4"
          onSubmit={handleSubmit((values) => {
            setFormError(null);
            if (slug.state === 'taken') return;
            return create
              .mutateAsync({ ...values, components: [] })
              .then((page) => {
                toast.success(`Status page ${page.title} created`);
                void navigate(`/orgs/${orgId}/status-pages/${page.id}`);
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
          <Field label="Title" required error={errors.title?.message}>
            <Input placeholder="Acme Status" {...titleField} />
          </Field>
          <Field
            label="Slug"
            required
            error={errors.slug?.message}
            helper={<SlugHelper state={slug.state} />}
          >
            <Input className="mono text-sm" {...slugField} />
          </Field>
          {formError && <FormError>{formError}</FormError>}
          <DialogFooter>
            <Button onClick={() => close(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create status page
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreateButton({ onClick }: { onClick: () => void }) {
  const { can } = useRole();
  if (can('admin')) {
    return (
      <Button variant="primary" icon={<Plus />} onClick={onClick}>
        New status page
      </Button>
    );
  }
  return (
    <Tooltip content="Creating a status page needs the admin role.">
      <span tabIndex={0}>
        <Button variant="primary" icon={<Plus />} disabled>
          New status page
        </Button>
      </span>
    </Tooltip>
  );
}

export default function StatusPageListPage() {
  const orgId = useOrgId();
  const query = useStatusPages();
  const [open, setOpen] = useState(false);
  const rows = query.data ?? [];

  return (
    <>
      <PageHeader
        title="Status pages"
        actions={rows.length > 0 ? <CreateButton onClick={() => setOpen(true)} /> : undefined}
      />
      {query.isPending && <TableSkeleton rows={3} label="Loading status pages" />}
      {query.isError && <ProblemPanel error={query.error} onRetry={() => void query.refetch()} />}
      {query.isSuccess && rows.length === 0 && (
        <EmptyState action={<CreateButton onClick={() => setOpen(true)} />}>
          No status pages yet. A status page tells customers what's working during an incident.
        </EmptyState>
      )}
      {rows.length > 0 && (
        <DataTable
          ariaLabel="Status pages"
          columns={columns}
          data={rows}
          getRowId={(p) => p.id}
          getRowHref={(p) => `/orgs/${orgId}/status-pages/${p.id}`}
        />
      )}
      <NewStatusPageDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
