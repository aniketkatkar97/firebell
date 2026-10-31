import { type ReactNode } from 'react';

/** Public auth screens: no shell, centered 400 px card. */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="grid w-full max-w-[400px] gap-4">
        <div className="flex items-center gap-2 px-1">
          <span aria-hidden className="size-[9px] rounded-full bg-brand ring-4 ring-brand-soft" />
          <span className="font-display text-[18px] font-extrabold tracking-[-.01em]">
            Firebell
          </span>
        </div>
        <section className="grid gap-4 rounded-md border border-line bg-surface p-6">
          <div className="grid gap-1">
            <h1 className="font-title text-xl">{title}</h1>
            {subtitle && <p className="text-ink-2">{subtitle}</p>}
          </div>
          {children}
        </section>
        {footer && <p className="px-1 text-center text-sm text-ink-2">{footer}</p>}
      </div>
    </main>
  );
}

export const authLink = 'font-medium text-brand-ink underline-offset-2 hover:underline';
