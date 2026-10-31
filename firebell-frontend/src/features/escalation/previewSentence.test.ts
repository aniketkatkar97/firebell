import { describe, expect, it } from 'vitest';
import { previewSentence, type PreviewLevel } from './previewSentence';

const primary = { type: 'schedule', name: 'Payments primary' } as const;
const secondary = { type: 'schedule', name: 'Payments secondary' } as const;
const rohan = { type: 'user', name: 'Rohan Iyer' } as const;
const payments = { type: 'team', name: 'Payments' } as const;

const levels: PreviewLevel[] = [
  { delayMinutes: 5, targets: [primary] },
  { delayMinutes: 10, targets: [secondary, rohan] },
  { delayMinutes: 15, targets: [payments] },
];

describe('previewSentence', () => {
  it('matches the sentence in the spec', () => {
    expect(previewSentence({ repeat: 1, levels })).toBe(
      'Page Payments primary immediately. If no one acknowledges within 5 min, page Payments secondary and Rohan. After 10 min, page the Payments team. Repeat once.',
    );
  });

  it('follows the order of the levels', () => {
    expect(previewSentence({ repeat: 0, levels: [levels[2]!, levels[0]!] })).toBe(
      "Page the Payments team immediately. If no one acknowledges within 15 min, page Payments primary. Don't repeat.",
    );
  });

  it('says how often it repeats', () => {
    const one = [levels[0]!];
    expect(previewSentence({ repeat: 0, levels: one })).toMatch(/Don't repeat\.$/);
    expect(previewSentence({ repeat: 1, levels: one })).toMatch(/Repeat once\.$/);
    expect(previewSentence({ repeat: 2, levels: one })).toMatch(/Repeat twice\.$/);
    expect(previewSentence({ repeat: 3, levels: one })).toMatch(/Repeat 3 times\.$/);
  });

  it('joins three targets and keeps a team name that already says team', () => {
    const sentence = previewSentence({
      repeat: 0,
      levels: [
        {
          delayMinutes: 5,
          targets: [primary, rohan, { type: 'team', name: 'Platform team' }],
        },
      ],
    });
    expect(sentence).toContain('Page Payments primary, Rohan and the Platform team immediately.');
  });

  it('stays readable while the form is incomplete', () => {
    expect(previewSentence({ repeat: 0, levels: [] })).toBe('Add a level to page someone.');
    expect(
      previewSentence({
        repeat: 0,
        levels: [
          { delayMinutes: Number.NaN, targets: [] },
          { delayMinutes: 5, targets: [rohan] },
        ],
      }),
    ).toBe(
      "Page no one yet immediately. If no one acknowledges within a while, page Rohan. Don't repeat.",
    );
  });
});
