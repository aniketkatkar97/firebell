import { cn } from '@/lib/cn';

type Person = { id?: string; name: string; avatarColor?: string };

const PERSON_COLOURS = 8;

function hash(value: string): number {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
  return h;
}

/** Stable per-user colour token, shared by avatars and schedule shifts. */
export function personColour(person: Person): string {
  if (person.avatarColor) return person.avatarColor;
  return `var(--person-${(hash(person.id ?? person.name) % PERSON_COLOURS) + 1})`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] : '';
  return `${first}${last}`.toUpperCase();
}

const sizes = { sm: 'size-5 text-[9px]', md: 'size-[26px] text-2xs', lg: 'size-10 text-sm' };

export function Avatar({
  user,
  size = 'md',
  className,
  decorative,
}: {
  user: Person;
  size?: keyof typeof sizes;
  className?: string;
  /** Set when the name is already written next to the avatar. */
  decorative?: boolean;
}) {
  return (
    <span
      data-initials={initials(user.name)}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : user.name}
      aria-hidden={decorative || undefined}
      style={{ backgroundColor: personColour(user) }}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-semibold text-on-person select-none before:content-[attr(data-initials)]',
        sizes[size],
        className,
      )}
    />
  );
}

export function AvatarStack({
  users,
  max = 4,
  size = 'md',
}: {
  users: Person[];
  max?: number;
  size?: keyof typeof sizes;
}) {
  const shown = users.slice(0, max);
  const extra = users.length - shown.length;
  return (
    <span className="inline-flex" role="list">
      {shown.map((u, i) => (
        <span key={u.id ?? u.name} role="listitem" className={cn(i > 0 && '-ml-1.5')}>
          <Avatar user={u} size={size} className="box-content border-2 border-surface" />
        </span>
      ))}
      {extra > 0 && (
        <span
          role="listitem"
          className="mono -ml-1.5 inline-grid size-[26px] box-content place-items-center rounded-full border-2 border-surface bg-surface-2 text-2xs text-ink-2"
        >
          +{extra}
        </span>
      )}
    </span>
  );
}

/** Avatar with the name beside it, or "Unassigned". */
export function PersonLabel({
  user,
  fallback = 'Unassigned',
  className,
}: {
  user: Person | null | undefined;
  fallback?: string;
  className?: string;
}) {
  if (!user) return <span className={cn('text-ink-3', className)}>{fallback}</span>;
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      <Avatar user={user} decorative />
      <span className="truncate">{user.name}</span>
    </span>
  );
}
