import { expect, test } from '@playwright/test';
import {
  ACME,
  capture,
  expectNoSeriousA11y,
  GLOBEX,
  login,
  setThemeBeforeLoad,
  THEMES,
  VIEWPORTS,
} from './helpers';

test('anonymous users go to login with ?next, and return after logging in', async ({ page }) => {
  await page.goto(`/orgs/${ACME}/services`);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill('priya@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/orgs/${ACME}/services$`));
});

test('wrong password shows the generic error, then 429 after too many tries', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('rohan@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect');
  }
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Too many attempts, try again in 5 minutes.');
});

test('TOTP step auto-submits on the sixth digit', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('arjun@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Authentication code').pressSequentially('123456');
  await expect(page).toHaveURL(/\/incidents$/);
});

test('session restores on reload through refresh', async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/incidents$/);
  await page.reload();
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page).toHaveURL(/\/incidents$/);
});

test('the access token is never in web storage', async ({ page }) => {
  await login(page);
  const stored = await page.evaluate(() =>
    JSON.stringify({
      ...sessionStorage,
      ...Object.fromEntries(
        Object.entries(localStorage).filter(([k]) => !k.startsWith('firebell-mock')),
      ),
    }),
  );
  expect(stored).not.toContain('mock.');
});

test('logging out in one tab logs out the other', async ({ context, page }) => {
  await login(page);
  const other = await context.newPage();
  await other.goto(`/orgs/${ACME}/services`);
  await expect(other.getByRole('banner')).toBeVisible();
  await page.bringToFront();
  await page.getByRole('button', { name: /Priya Nair/ }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(other).toHaveURL(/\/login/);
});

test("another tenant's org is a plain Not found", async ({ page }) => {
  await login(page, 'rohan@acme.dev');
  await page.goto(`/orgs/${GLOBEX}/incidents`);
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});

test('org switcher moves between tenants', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: /Acme/ }).first().click();
  await page.getByRole('menuitem', { name: /Globex/ }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${GLOBEX}/incidents$`));
});

test('signup flow reaches check-your-email and verifies', async ({ page }) => {
  await page.goto('/signup');
  await page.getByLabel('Name').fill('New Person');
  await page.getByLabel('Email').fill('new@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('short');
  await page.getByLabel('Confirm password').fill('different');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Use at least 12 characters.')).toBeVisible();
  await expect(page.getByText("Passwords don't match.")).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill('a-long-enough-password');
  await page.getByLabel('Confirm password').fill('a-long-enough-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.getByRole('link', { name: 'Open the demo link' }).click();
  await expect(page.getByRole('heading', { name: 'Email verified' })).toBeVisible();
});

test('forgot password always shows the same message', async ({ page }) => {
  await page.goto('/forgot-password');
  await page.getByLabel('Email').fill('nobody@nowhere.dev');
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByText("If an account exists, we've sent a link")).toBeVisible();
});

test('invitation: mismatch offers logout, match accepts', async ({ page }) => {
  await login(page, 'rohan@acme.dev');
  await page.goto('/invite/demo-invite-meera');
  await expect(
    page.getByRole('heading', { name: 'This invitation is for a different email' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel('Email').fill('meera@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByRole('button', { name: 'Accept invitation' }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${GLOBEX}/incidents$`));
});

test('new org: slug autogenerates, a taken slug errors, then it creates', async ({ page }) => {
  await login(page);
  await page.goto('/orgs/new');
  await page.getByLabel('Name').fill('Acme');
  await expect(page.getByLabel('Slug')).toHaveValue('acme');
  await page.getByLabel('Slug').focus();
  await page.getByLabel('Slug').blur();
  await expect(page.getByText('That slug is taken.')).toBeVisible();
  await page.getByLabel('Slug').fill('initech');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page).toHaveURL(/\/incidents$/);
  await expect(page.getByRole('button', { name: /initech|Acme · |Acme/ }).first()).toBeVisible();
});

test('Simulator is reachable and drop connection shows the banner', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Simulator' }).click();
  await page.getByRole('button', { name: 'Drop connection' }).click();
  await expect(page.getByText('Live updates paused. Reconnecting…')).toBeVisible();
  await page.getByRole('button', { name: 'Restore connection' }).click();
  await expect(page.getByText('Live updates paused. Reconnecting…')).toBeHidden();
});

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`login ${vp.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setThemeBeforeLoad(page, theme);
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
      await expectNoSeriousA11y(page, `login ${vp.name} ${theme}`);
      await capture(page, 'login', vp.name, theme);
    });
  }
}
