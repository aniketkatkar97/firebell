import { type ReactNode } from 'react';

export function PageHeader({
  title,
  description,
  breadcrumb,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  breadcrumb?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-3.5 grid gap-1">
      {breadcrumb && (
        <nav aria-label="Breadcrumb" className="text-sm text-ink-3">
          {breadcrumb}
        </nav>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-title min-w-0 text-xl">{title}</h1>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {description && <p className="max-w-[70ch] text-ink-2">{description}</p>}
    </header>
  );
}
