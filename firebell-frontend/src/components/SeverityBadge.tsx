import { cn } from '@/lib/cn';

export type Severity = 'SEV1' | 'SEV2' | 'SEV3' | 'SEV4';

const styles: Record<Severity, string> = {
  SEV1: 'bg-sev1-bg text-sev1-fg',
  SEV2: 'bg-sev2-bg text-sev2-fg',
  SEV3: 'bg-sev3-bg text-sev3-fg',
  SEV4: 'bg-sev4-bg text-sev4-fg',
};

export function SeverityBadge({ severity, className }: { severity: Severity; className?: string }) {
  return (
    <span
      className={cn(
        'mono inline-flex items-center rounded-[5px] px-[7px] py-0.5 text-[11.5px] leading-4 font-semibold tracking-[.02em] whitespace-nowrap',
        styles[severity],
        className,
      )}
    >
      {severity}
    </span>
  );
}

export const SEVERITY_DESCRIPTIONS: Record<Severity, string> = {
  SEV1: 'Critical, customer-facing outage',
  SEV2: 'Major degradation',
  SEV3: 'Minor, limited impact',
  SEV4: 'Low or informational',
};
