import { firstName, joinNames } from '@/lib/format';

export type PreviewTarget = { type: 'user' | 'schedule' | 'team'; name: string };
export type PreviewLevel = { delayMinutes: number; targets: PreviewTarget[] };

function targetName(target: PreviewTarget): string {
  if (target.type === 'user') return firstName(target.name);
  if (target.type === 'team') {
    return /\bteam$/i.test(target.name) ? `the ${target.name}` : `the ${target.name} team`;
  }
  return target.name;
}

function targets(level: PreviewLevel): string {
  return level.targets.length ? joinNames(level.targets.map(targetName)) : 'no one yet';
}

function minutes(value: number): string {
  return Number.isFinite(value) ? `${value} min` : 'a while';
}

const REPEAT = ["Don't repeat.", 'Repeat once.', 'Repeat twice.', 'Repeat 3 times.'];

/**
 * "Page Payments primary immediately. If no one acknowledges within 5 min, page Payments secondary
 * and Rohan. After 10 min, page the Payments team. Repeat once."
 */
export function previewSentence(policy: { repeat: number; levels: PreviewLevel[] }): string {
  const parts = policy.levels.map((level, i) => {
    if (i === 0) return `Page ${targets(level)} immediately.`;
    const wait = minutes(policy.levels[i - 1]!.delayMinutes);
    if (i === 1) return `If no one acknowledges within ${wait}, page ${targets(level)}.`;
    return `After ${wait}, page ${targets(level)}.`;
  });
  if (parts.length === 0) return 'Add a level to page someone.';
  return [...parts, REPEAT[policy.repeat] ?? REPEAT[0]].join(' ');
}
