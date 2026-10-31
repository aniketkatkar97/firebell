import { describe, expect, it } from 'vitest';
import {
  formatAge,
  formatCountdown,
  formatDuration,
  joinNames,
  slugify,
  truncateMiddle,
} from './format';

describe('formatDuration', () => {
  it.each([
    [42, '42s'],
    [312, '5m 12s'],
    [7800, '2h 10m'],
    [273600, '3d 4h'],
  ])('%d seconds is %s', (s, out) => expect(formatDuration(s)).toBe(out));
});

describe('formatAge', () => {
  it.each([
    [300, '5m'],
    [7800, '2h 10m'],
    [21600, '6h'],
    [273600, '3d 4h'],
  ])('%d seconds is %s', (s, out) => expect(formatAge(s)).toBe(out));
});

describe('formatCountdown', () => {
  it('pads seconds and never goes negative', () => {
    expect(formatCountdown(588)).toBe('9:48');
    expect(formatCountdown(3723)).toBe('1:02:03');
    expect(formatCountdown(-5)).toBe('0:00');
  });
});

it('joins names like a sentence', () => {
  expect(joinNames(['Priya'])).toBe('Priya');
  expect(joinNames(['Priya', 'Arjun'])).toBe('Priya and Arjun');
  expect(joinNames(['Priya', 'Arjun', 'Rohan'])).toBe('Priya, Arjun and Rohan');
});

it('slugifies and truncates', () => {
  expect(slugify(' Acme Status! ')).toBe('acme-status');
  expect(truncateMiddle('https://example.com/a/very/long/webhook/path', 20)).toBe(
    'https://e…hook/path',
  );
});
