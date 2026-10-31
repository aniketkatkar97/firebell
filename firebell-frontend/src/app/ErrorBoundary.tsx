import { Component, type ErrorInfo, type ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { NotFoundPanel, ProblemPanel } from '@/components/ProblemPanel';

export function ErrorScreen({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="mx-auto grid min-h-dvh max-w-[560px] content-center p-4">
      <ProblemPanel error={error} onRetry={onRetry ?? (() => window.location.reload())} />
    </div>
  );
}

/** Router-level boundary: unknown routes and anything thrown during render or lazy loading. */
export function RouteError() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundScreen />;
  return <ErrorScreen error={error} />;
}

export function NotFoundScreen() {
  return (
    <div className="mx-auto grid min-h-dvh max-w-[560px] content-center p-4">
      <NotFoundPanel />
    </div>
  );
}

/** Last line of defence for errors outside the router (providers, shell toasts). */
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: unknown; hasError: boolean }
> {
  state = { error: null, hasError: false };

  static getDerivedStateFromError(error: unknown) {
    return { error, hasError: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.hasError ? <ErrorScreen error={this.state.error} /> : this.props.children;
  }
}
