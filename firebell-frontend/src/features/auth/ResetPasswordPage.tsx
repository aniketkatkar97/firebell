import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useResetPassword } from '@/api/hooks';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyProblem } from '@/lib/forms';
import { AuthLayout, authLink } from './AuthLayout';
import { passwordHint, passwordSchema } from './SignupPage';

const schema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: "Passwords don't match.",
  });

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const reset = useResetPassword();
  const [error, setError] = useState<string>();
  const form = useForm({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { password: '', confirm: '' },
  });
  const errors = form.formState.errors;

  if (reset.isSuccess) {
    return (
      <AuthLayout title="Password changed" subtitle="Log in with your new password.">
        <Button asChild variant="primary">
          <Link to="/login">Log in</Link>
        </Button>
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      title="Choose a new password"
      footer={
        <Link className={authLink} to="/forgot-password">
          Request a new link
        </Link>
      }
    >
      <form
        className="grid gap-3"
        noValidate
        onSubmit={form.handleSubmit(({ password }) => {
          setError(undefined);
          reset.mutate(
            { token, password },
            {
              onError: (e) => setError(applyProblem(e, form.setError, ['password']) ?? undefined),
            },
          );
        })}
      >
        <Field
          label="New password"
          helper={passwordHint(form.watch('password'))}
          error={errors.password?.message}
        >
          <Input
            autoFocus
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
          />
        </Field>
        <Field label="Confirm password" error={errors.confirm?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" loading={reset.isPending}>
          Change password
        </Button>
      </form>
    </AuthLayout>
  );
}
