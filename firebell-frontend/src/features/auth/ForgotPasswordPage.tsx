import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { useForgotPassword } from '@/api/hooks';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { AuthLayout, authLink } from './AuthLayout';

const schema = z.object({ email: z.email('Enter a valid email.') });

export default function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [sent, setSent] = useState(false);
  const form = useForm({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { email: '' },
  });
  const back = (
    <Link className={authLink} to="/login">
      Back to log in
    </Link>
  );

  if (sent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle="If an account exists, we've sent a link to reset your password."
        footer={back}
      >
        {import.meta.env.VITE_API_MOCKS === 'true' && (
          <Button asChild variant="primary">
            <Link to="/reset-password?token=demo">Open the demo link</Link>
          </Button>
        )}
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we'll send you a reset link."
      footer={back}
    >
      <form
        className="grid gap-3"
        noValidate
        onSubmit={form.handleSubmit(({ email }) =>
          // Same screen on success or failure, so this can't reveal which emails exist.
          forgot.mutate(email, { onSettled: () => setSent(true) }),
        )}
      >
        <Field label="Email" error={form.formState.errors.email?.message}>
          <Input autoFocus type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Button type="submit" variant="primary" loading={forgot.isPending}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  );
}
