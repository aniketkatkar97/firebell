import { PageHeader } from './PageHeader';
import { EmptyState } from './EmptyState';

/** Placeholder for a route whose screen is built in a later phase. */
export function PageStub({ title, phase }: { title: string; phase: number }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState>This screen arrives in phase {phase}.</EmptyState>
    </>
  );
}
