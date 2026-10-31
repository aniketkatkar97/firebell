import { Check, Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export function useCopy(value: string) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return {
    copied,
    copy: async () => {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    },
  };
}

export function CopyButton({
  value,
  label = 'Copy',
  showLabel,
}: {
  value: string;
  /** Accessible name, and visible text with `showLabel`. */
  label?: string;
  showLabel?: boolean;
}) {
  const { copied, copy } = useCopy(value);
  const icon = copied ? <Check className="text-ok" /> : <Copy />;
  return (
    <>
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
      {showLabel ? (
        <Button size="compact" icon={icon} onClick={copy}>
          {copied ? 'Copied' : label}
        </Button>
      ) : (
        <Button variant="ghost" size="icon-compact" aria-label={label} onClick={copy}>
          {icon}
        </Button>
      )}
    </>
  );
}
