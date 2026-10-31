import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { useUpdateMe } from '@/api/hooks';
import type { Me } from '@/api/types';
import { SectionPanel } from '@/components/SectionPanel';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyProblem } from '@/lib/forms';
import { timeZoneOptions, setViewerZone } from '@/lib/time';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter your name.'),
  timeZone: z.string().min(1, 'Choose a time zone.'),
});
type Values = z.infer<typeof schema>;

export function ProfileTab({ me }: { me: Me }) {
  const update = useUpdateMe();
  const [error, setError] = useState<string>();
  const zones = useMemo(() => timeZoneOptions(me.timeZone), [me.timeZone]);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: me.name, timeZone: me.timeZone },
  });
  const errors = form.formState.errors;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setError(undefined);
        update.mutate(values, {
          onSuccess: () => {
            setViewerZone(values.timeZone);
            form.reset(values);
            toast.success('Profile saved');
          },
          onError: (e) =>
            setError(applyProblem(e, form.setError, ['name', 'timeZone']) ?? undefined),
        });
      })}
    >
      <SectionPanel
        title="Your details"
        footer={
          <Button
            type="submit"
            variant="primary"
            loading={update.isPending}
            disabled={!form.formState.isDirty}
          >
            Save profile
          </Button>
        }
      >
        <div className="grid gap-3">
          <Field label="Name" error={errors.name?.message}>
            <Input autoComplete="name" {...form.register('name')} />
          </Field>
          <Field label="Email" helper="You log in with this address.">
            <Input value={me.email} readOnly disabled />
          </Field>
          <Controller
            control={form.control}
            name="timeZone"
            render={({ field }) => (
              <Field
                label="Time zone"
                helper="Every time in Firebell is shown in this zone."
                error={errors.timeZone?.message}
              >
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
        </div>
      </SectionPanel>
    </form>
  );
}
