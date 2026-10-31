import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { checkOrgSlug, useCreateOrg } from '@/api/hooks';
import { isProblem } from '@/api/problem';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyProblem } from '@/lib/forms';
import { slugify } from '@/lib/format';
import { allTimeZones, browserZone } from '@/lib/time';
import { AuthLayout } from './AuthLayout';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  slug: z.string().regex(/^[a-z0-9-]{2,40}$/, 'Use 2-40 lowercase letters, numbers and dashes.'),
  timeZone: z.string().min(1, 'Choose a time zone.'),
});
type Values = z.infer<typeof schema>;

export default function NewOrgPage() {
  const navigate = useNavigate();
  const create = useCreateOrg();
  const [error, setError] = useState<string>();
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugNote, setSlugNote] = useState<string>();
  const zones = useMemo(() => allTimeZones().map((z) => ({ value: z, label: z })), []);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', slug: '', timeZone: browserZone() },
  });
  const errors = form.formState.errors;
  const nameField = form.register('name');
  const slugField = form.register('slug');

  return (
    <AuthLayout
      title="Create your organization"
      subtitle="Incidents, schedules and members all live inside an organization."
    >
      <form
        className="grid gap-3"
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setError(undefined);
          create.mutate(values, {
            onSuccess: (org) => void navigate(`/orgs/${org.id}/incidents`, { replace: true }),
            onError: (e) => {
              if (isProblem(e, 'slug-taken'))
                form.setError('slug', { message: 'That slug is taken.' });
              else
                setError(applyProblem(e, form.setError, ['name', 'slug', 'timeZone']) ?? undefined);
            },
          });
        })}
      >
        <Field label="Name" error={errors.name?.message}>
          <Input
            autoFocus
            {...nameField}
            onChange={(e) => {
              void nameField.onChange(e);
              if (!slugEdited) form.setValue('slug', slugify(e.target.value));
            }}
          />
        </Field>
        <Field
          label="Slug"
          helper={slugNote ?? 'Short name used in your public URLs.'}
          error={errors.slug?.message}
        >
          <Input
            className="mono"
            {...slugField}
            onChange={(e) => {
              setSlugEdited(true);
              setSlugNote(undefined);
              void slugField.onChange(e);
            }}
            onBlur={async (e) => {
              await slugField.onBlur(e);
              const slug = form.getValues('slug');
              if (!/^[a-z0-9-]{2,40}$/.test(slug)) return;
              const { available } = await checkOrgSlug(slug);
              if (available) setSlugNote(`${slug} is available.`);
              else form.setError('slug', { message: 'That slug is taken.' });
            }}
          />
        </Field>
        <Controller
          control={form.control}
          name="timeZone"
          render={({ field }) => (
            <Field label="Time zone" error={errors.timeZone?.message}>
              <Combobox
                value={field.value}
                onChange={field.onChange}
                options={zones}
                searchPlaceholder="Search time zones…"
              />
            </Field>
          )}
        />
        {error && <FormError>{error}</FormError>}
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending}
          className="justify-self-end"
        >
          Create organization
        </Button>
      </form>
    </AuthLayout>
  );
}
