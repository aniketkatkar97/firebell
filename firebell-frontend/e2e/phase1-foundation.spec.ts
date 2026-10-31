import { expect, test } from '@playwright/test';
import {
  ACME,
  capture,
  expectNoSeriousA11y,
  login,
  setThemeBeforeLoad,
  THEMES,
  VIEWPORTS,
} from './helpers';

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`gallery ${vp.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setThemeBeforeLoad(page, theme);
      await page.goto('/_dev/ui');
      await expect(page.getByRole('heading', { name: 'UI gallery' })).toBeVisible();
      await expectNoSeriousA11y(page, `gallery ${vp.name} ${theme}`);
      await expect(page.locator('body')).toHaveJSProperty('scrollWidth', vp.width);
      await capture(page, 'gallery', vp.name, theme);
    });
  }
}

test('mobile shell opens the nav drawer', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, undefined, `/orgs/${ACME}/oncall`);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByRole('link', { name: 'Services' }).click();
  await expect(page).toHaveURL(/\/services$/);
  await expect(page.getByRole('link', { name: 'Services' })).toBeHidden();
});

test('shortcuts navigate and open help, but never while typing', async ({ page }) => {
  await login(page, undefined, `/orgs/${ACME}/oncall`);
  await expect(page.getByRole('heading', { name: 'On call now' })).toBeVisible();
  await page.keyboard.press('g');
  await page.keyboard.press('s');
  await expect(page).toHaveURL(/\/schedules$/);
  await expect(page.getByRole('heading', { name: 'Schedules' })).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog', { name: 'Command palette' });
  await expect(palette).toBeVisible();
  await page.keyboard.type('g');
  await expect(page).toHaveURL(/\/schedules$/);
});

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`shell ${vp.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setThemeBeforeLoad(page, theme);
      await login(page, undefined, `/orgs/${ACME}/oncall`);
      await expect(page.getByRole('heading', { name: 'On call now' })).toBeVisible();
      await expectNoSeriousA11y(page, `shell ${vp.name} ${theme}`);
      await capture(page, 'shell', vp.name, theme);
    });
  }
}

test('theme toggle writes data-theme and persists', async ({ page }) => {
  await page.goto('/_dev/ui');
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'System' }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

test('unknown route shows not found', async ({ page }) => {
  await page.goto('/does/not/exist');
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});
