import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { useLogin, type LoginInput } from '@/api/hooks';
import { isProblem, ProblemError } from '@/api/problem';
import { Button } from '@/components/ui/button';
import { Field, FormError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { AuthLayout, authLink } from './AuthLayout';

const schema = z.object({
  email: z.email('Enter a valid email.'),
  password: z.string().min(1, 'Enter your password.'),
});
type Credentials = z.infer<typeof schema>;

function rateLimitMessage(error: ProblemError) {
  const minutes = Math.max(1, Math.ceil((error.retryAfter ?? 60) / 60));
  return `Too many attempts, try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

function CodeStep({
  credentials,
  onDone,
  onBack,
}: {
  credentials: Credentials;
  onDone: () => void;
  onBack: () => void;
}) {
  const login = useLogin();
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();

  const submit = (value: string) => {
    setError(undefined);
    const body: LoginInput = {
      ...credentials,
      ...(recovery ? { recoveryCode: value } : { totp: value }),
    };
    login.mutate(body, {
      onSuccess: onDone,
      onError: (e) => {
        setCode('');
        if (isProblem(e, 'rate-limited')) setError(rateLimitMessage(e));
        else setError('That code is not correct. Check your authenticator app and try again.');
      },
    });
  };

  return (
    <AuthLayout
      title={recovery ? 'Use a recovery code' : 'Enter your code'}
      subtitle={
        recovery
          ? 'Each recovery code works once.'
          : 'Enter the 6-digit code from your authenticator app.'
      }
    >
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit(code);
        }}
      >
        <Field label={recovery ? 'Recovery code' : 'Authentication code'}>
          <Input
            autoFocus
            value={code}
            className="mono"
            inputMode={recovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            maxLength={recovery ? 32 : 6}
            onChange={(e) => {
              const value = recovery ? e.target.value : e.target.value.replace(/\D/g, '');
              setCode(value);
              // Auto-submit on the sixth digit.
              if (!recovery && value.length === 6) submit(value);
            }}
          />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" loading={login.isPending} disabled={!code}>
          Verify
        </Button>
        <div className="flex justify-between text-sm">
          <button type="button" className={authLink} onClick={onBack}>
            Back
          </button>
          <button
            type="button"
            className={authLink}
            onClick={() => {
              setRecovery(!recovery);
              setCode('');
              setError(undefined);
            }}
          >
            {recovery ? 'Use your authenticator' : 'Use a recovery code'}
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}

export default function LoginPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const login = useLogin();
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [error, setError] = useState<string>();
  const next = params.get('next');
  const destination = next?.startsWith('/') ? next : '/';
  const finish = () => void navigate(destination, { replace: true });
  const form = useForm<Credentials>({
    resolver: zodResolver(schema),
    mode: 'onBlur',
    defaultValues: { email: '', password: '' },
  });

  if (credentials) {
    return (
      <CodeStep credentials={credentials} onDone={finish} onBack={() => setCredentials(null)} />
    );
  }

  const onSubmit = form.handleSubmit((values) => {
    setError(undefined);
    login.mutate(values, {
      onSuccess: finish,
      onError: (e) => {
        if (isProblem(e, 'totp-required')) setCredentials(values);
        else if (isProblem(e, 'rate-limited')) setError(rateLimitMessage(e));
        else if (isProblem(e, 'invalid-credentials')) setError('Email or password is incorrect');
        else setError("Can't log in right now. Check your connection and try again.");
      },
    });
  });

  return (
    <AuthLayout
      title="Log in"
      footer={
        <>
          New to Firebell?{' '}
          <Link className={authLink} to="/signup">
            Create an account
          </Link>
        </>
      }
    >
      <form className="grid gap-3" onSubmit={onSubmit} noValidate>
        <Field label="Email" error={form.formState.errors.email?.message}>
          <Input autoFocus type="email" autoComplete="username" {...form.register('email')} />
        </Field>
        <Field label="Password" error={form.formState.errors.password?.message}>
          <Input type="password" autoComplete="current-password" {...form.register('password')} />
        </Field>
        {error && <FormError>{error}</FormError>}
        <Button type="submit" variant="primary" loading={login.isPending}>
          Log in
        </Button>
        <Link className={`${authLink} justify-self-start text-sm`} to="/forgot-password">
          Forgot your password?
        </Link>
      </form>
      {import.meta.env.VITE_API_MOCKS === 'true' && (
        <p className="rounded-sm bg-sunken px-3 py-2 text-xs text-ink-2">
          Demo: <span className="mono">priya@acme.dev</span> /{' '}
          <span className="mono">firebell-demo</span>. Also{' '}
          <span className="mono">meera@acme.dev</span> (owner) and{' '}
          <span className="mono">arjun@acme.dev</span> (admin, code{' '}
          <span className="mono">123456</span>).
        </p>
      )}
    </AuthLayout>
  );
}
