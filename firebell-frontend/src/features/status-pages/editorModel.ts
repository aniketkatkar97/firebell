import { z } from 'zod';
import type { ComponentStatus, StatusPage } from '@/api/types';
import { isoToLocalInput, localInputToIso } from '@/lib/time';

const STATUS = [
  'operational',
  'degraded',
  'partial_outage',
  'major_outage',
  'maintenance',
] as const;

export const SLUG_PATTERN = /^[a-z0-9-]{2,40}$/;
export const SLUG_MESSAGE = 'Use 2-40 lowercase letters, numbers and dashes.';

export const editorSchema = z.object({
  title: z.string().trim().min(1, 'Enter a title.'),
  slug: z.string().regex(SLUG_PATTERN, SLUG_MESSAGE),
  components: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Name this component.'),
        serviceIds: z.array(z.string()),
        overrideOn: z.boolean(),
        overrideStatus: z.enum(STATUS),
        overrideUntil: z.string(),
      }),
    )
    .superRefine((components, ctx) => {
      // The API matches uptime history and overrides by component name.
      const seen = new Set<string>();
      components.forEach((c, i) => {
        const name = c.name.trim().toLowerCase();
        if (name && seen.has(name)) {
          ctx.addIssue({
            code: 'custom',
            path: [i, 'name'],
            message: 'Use a different name for each component.',
          });
        }
        seen.add(name);
      });
    }),
});

export type EditorValues = z.infer<typeof editorSchema>;
export type ComponentValues = EditorValues['components'][number];

export const blankComponent = (): ComponentValues => ({
  name: '',
  serviceIds: [],
  overrideOn: false,
  overrideStatus: 'maintenance',
  overrideUntil: '',
});

export function toFormValues(page: StatusPage, zone: string): EditorValues {
  return {
    title: page.title,
    slug: page.slug,
    components: page.components.map((c) => ({
      name: c.name,
      serviceIds: c.serviceIds,
      overrideOn: Boolean(c.override),
      overrideStatus: c.override?.status ?? 'maintenance',
      overrideUntil: c.override?.until ? isoToLocalInput(c.override.until, zone) : '',
    })),
  };
}

export function toPatch(values: EditorValues, zone: string) {
  return {
    title: values.title,
    slug: values.slug,
    components: values.components.map((c) => ({ name: c.name, serviceIds: c.serviceIds })),
    componentOverrides: values.components
      .filter((c) => c.overrideOn)
      .map((c) => ({
        name: c.name,
        status: c.overrideStatus,
        until: c.overrideUntil ? localInputToIso(c.overrideUntil, zone) : null,
      })),
  };
}

/**
 * What a component would show with the unsaved values. An active override wins. Otherwise the saved
 * status stands, unless that status came from an override now being removed: the API doesn't expose
 * the status underneath, so the preview assumes operational until saved.
 */
export function previewStatus(
  values: ComponentValues,
  saved: StatusPage['components'][number] | undefined,
  zone: string,
  nowIso: string,
): ComponentStatus {
  const until = values.overrideUntil ? localInputToIso(values.overrideUntil, zone) : null;
  if (values.overrideOn && (!until || until > nowIso)) return values.overrideStatus;
  if (!saved || saved.override) return 'operational';
  return saved.status;
}
