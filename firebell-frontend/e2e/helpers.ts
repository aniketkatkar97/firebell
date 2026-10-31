import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const VIEWPORTS = [
  { name: '1400', width: 1400, height: 900 },
  { name: '390', width: 390, height: 844 },
] as const;
export const THEMES = ['light', 'dark'] as const;

/** Fails on serious or critical violations. */
export async function expectNoSeriousA11y(page: Page, label = page.url()) {
  const results = await new AxeBuilder({ page }).analyze();
  const bad = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  const summary = bad.map(
    (v) =>
      `${v.id}: ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 5)
        .join(' | ')}`,
  );
  expect(summary, `axe violations on ${label}`).toEqual([]);
}

export async function setThemeBeforeLoad(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('firebell-theme', t), theme);
}

/** Full-page screenshot under e2e/__screenshots__/, named `<name>-<width>-<theme>.png`. */
export async function capture(page: Page, name: string, width: string, theme: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `e2e/__screenshots__/${name}-${width}-${theme}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

export const ACME = '65a000000000000000000001';
export const GLOBEX = '65a000000000000000000002';

export async function login(page: Page, email = 'priya@acme.dev', next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('banner')).toBeVisible();
}
