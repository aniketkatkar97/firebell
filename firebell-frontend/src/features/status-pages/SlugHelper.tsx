import type { SlugState } from './useSlugCheck';

export function SlugHelper({ state, warnOnChange }: { state: SlugState; warnOnChange?: boolean }) {
  // The live region only speaks when a check finishes.
  return (
    <span role="status">
      {state === 'checking' && 'Checking availability…'}
      {state === 'available' && (
        <span className="font-medium text-ok">This slug is available.</span>
      )}
      {state === 'taken' && (
        <span className="font-medium text-brand-ink">
          This slug is taken. Choose a different one.
        </span>
      )}
      {state === 'idle' &&
        (warnOnChange
          ? 'Part of the public URL. Changing it breaks existing links.'
          : 'Part of the public URL.')}
    </span>
  );
}
