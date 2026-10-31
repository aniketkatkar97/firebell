import { useCallback, useRef, useState } from 'react';
import { checkStatusPageSlug, useOrgId } from '@/api/hooks';
import { SLUG_PATTERN } from './editorModel';

export type SlugState = 'idle' | 'checking' | 'available' | 'taken';

/** Availability on blur. `current` is the page's own slug, which is never "taken" by itself. */
export function useSlugCheck(current?: string) {
  const orgId = useOrgId();
  const [state, setState] = useState<SlugState>('idle');
  const latest = useRef(0);

  const check = useCallback(
    (slug: string) => {
      const ticket = ++latest.current;
      if (slug === current || !SLUG_PATTERN.test(slug)) {
        setState('idle');
        return;
      }
      setState('checking');
      checkStatusPageSlug(orgId, slug)
        .then(({ available }) => {
          if (ticket === latest.current) setState(available ? 'available' : 'taken');
        })
        // The server still rejects a taken slug on save, so a failed check doesn't block anything.
        .catch(() => {
          if (ticket === latest.current) setState('idle');
        });
    },
    [orgId, current],
  );

  const reset = useCallback(() => {
    latest.current += 1;
    setState('idle');
  }, []);

  return { state, check, reset };
}
