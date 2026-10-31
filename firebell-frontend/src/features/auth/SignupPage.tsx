import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useSignup } from '@/api/hooks';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { applyProblem } from '@/lib/forms';
import { AuthLayout, authLink } from './AuthLayout';

export const passwordSchema = z.string().min(12, 'Use at least 12 characters.');

const schema = z
  .object({
    name: z.string().trim().min(1, 'Enter your name.'),
    email: z.email('Enter a valid email.'),
    password: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ['confirm'],
    message: "Passwords don't match.",
  });
type Values = z.infer<typeof schema>;

export function passwordHint(password: string): string {
  if (password.length === 0) return 'At least 12 characters.';
  if (password.length < 12) return `${12 - password.length} more characters needed.`;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(password)).length;
  if (password.length >= 16 && kinds >= 3) return 'Strong password.';
  return 'Good. A longer password, or mixing letters, numbers and symbols, is stronger.';
}

export default function SignupPage() {
  const signup = useSignup();
  const [sentTo, setSentTo] = useState<string>();
  const [error, setError] = useState<string>();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { name: '', email: '', password: '', confirm: '' },
  });
  const errors = form.formState.errors;
  const password = form.watch('password');

  if (sentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={
          <>
            We sent a verification link to <b className="font-semibold">{sentTo}</b>. Open it to
            finish setting up your account.
          </>
        }
        footer={
          <Link className={authLink} to="/login">
            Back to log in
          </Link>
        }
      >
        {import.meta.env.VITE_API_MOCKS === 'true' && (
          <Button asChild variant="primary">
            <Link to="/verify-email?token=demo">Open the demo link</Link>
          </Button>
        )}
      </AuthLayout>
    );
  }

  const onSubmit = form.handleSubmit(({ name, email, password: pw }) => {
    setError(undefined);
    signup.mutate(
      { name, email, password: pw },
      {
        onSuccess: () => setSentTo(email),
        onError: (e) =>
          setError(applyProblem(e, form.setError, ['name', 'email', 'password']) ?? undefined),
      },
    );
  });

  return (
    <AuthLayout
      title="Create your account"
      footer={
        <>
          Already have an account?{' '}
          <Link className={authLink} to="/login">
            Log in
          </Link>
        </>
      }
    >
      <form className="grid gap-3" onSubmit={onSubmit} noValidate>
        <Field label="Name" error={errors.name?.message}>
          <Input autoFocus autoComplete="name" {...form.register('name')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <Input type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Field label="Password" helper={passwordHint(password)} error={errors.password?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('password')} />
        </Field>
        <Field label="Confirm password" error={errors.confirm?.message}>
          <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" loading={signup.isPending}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
