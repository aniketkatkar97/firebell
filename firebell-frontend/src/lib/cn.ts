import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['2xs', 'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl'],
      color: [
        'bg',
        'surface',
        'surface-2',
        'sunken',
        'ink',
        'ink-2',
        'ink-3',
        'line',
        'line-2',
        'brand',
        'brand-ink',
        'brand-soft',
        'on-brand',
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
