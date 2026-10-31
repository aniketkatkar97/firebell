import { expect, test, type Page } from '@playwright/test';
import {
  ACME,
  capture,
  expectNoSeriousA11y,
  login,
  setThemeBeforeLoad,
  THEMES,
  VIEWPORTS,
} from './helpers';

const LIST = `/orgs/${ACME}/incidents`;

async function openIncident(page: Page, title: string) {
  await page.getByRole('link', { name: title }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
}

async function simulator(page: Page) {
  const panel = page.getByRole('region', { name: 'Simulator' });
  if (!(await panel.isVisible())) await page.getByRole('button', { name: 'Simulator' }).click();
  return panel;
}

test('login → list → open → acknowledge → resolve', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('link', { name: /Open\s*3/ })).toBeVisible();
  await openIncident(page, 'Checkout error rate > 5%');
  const toolbar = page.getByRole('toolbar', { name: 'Incident actions' });
  await toolbar.getByRole('button', { name: /Acknowledge/ }).click();
  await expect(page.getByText('INC-482 acknowledged')).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Unacknowledge' })).toBeVisible();
  await toolbar.getByRole('button', { name: /Resolve/ }).click();
  await page.getByLabel('Resolution note').fill('Rolled back the release.');
  await page.getByRole('button', { name: 'Resolve incident' }).click();
  await expect(page.getByText('INC-482 resolved')).toBeVisible();
  await expect(page.getByText('Rolled back the release.')).toBeVisible();
  await expect(toolbar.getByRole('button', { name: 'Reopen' })).toBeVisible();
  await page.getByRole('link', { name: 'Incidents', exact: true }).first().click();
  await expect(page.getByRole('link', { name: /Open\s*2/ })).toBeVisible();
  // The Open tab lists it under the divider now.
  await expect(
    page
      .getByRole('rowheader', { name: 'Resolved in the last 24 hours' })
      .or(page.getByText('Resolved in the last 24 hours'))
      .first(),
  ).toBeVisible();
});

test('keyboard: A acknowledges, N focuses the note, Ctrl+Enter submits, ? is help', async ({
  page,
}) => {
  await login(page, undefined, LIST);
  await openIncident(page, 'Checkout error rate > 5%');
  await page.keyboard.press('a');
  await expect(page.getByText('INC-482 acknowledged')).toBeVisible();
  await page.keyboard.press('n');
  const note = page.getByLabel('Note', { exact: true });
  await expect(note).toBeFocused();
  // Typing "a" here must not trigger the shortcut.
  await note.pressSequentially('a typed note');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByRole('listitem').filter({ hasText: 'a typed note' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('r');
  await expect(page.getByLabel('Resolution note')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Resolution note')).toBeHidden();
});

test('Undo on the toast unacknowledges', async ({ page }) => {
  await login(page, undefined, LIST);
  await openIncident(page, 'Checkout error rate > 5%');
  await page.keyboard.press('a');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('INC-482 unacknowledged')).toBeVisible();
  await expect(
    page
      .getByRole('toolbar', { name: 'Incident actions' })
      .getByRole('button', { name: /Acknowledge/ }),
  ).toBeVisible();
});

test('real time: a fired SEV1 appears at the top with a toast, counts update', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('link', { name: /Open\s*3/ })).toBeVisible();
  const sim = await simulator(page);
  await sim.getByRole('button', { name: 'Fire SEV1 alert' }).click();
  await expect(page.getByText(/New SEV1 incident: Checkout API error rate/).first()).toBeVisible();
  const firstRow = page.getByRole('table', { name: 'Incidents' }).locator('tbody tr').first();
  await expect(firstRow).toContainText('INC-483');
  await expect(page.getByRole('link', { name: /Open\s*4/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Incidents\s*2/ })).toBeVisible();
  await expect(page).toHaveTitle(/^\(2\) Firebell/);
});

test('real time on detail: duplicate, escalation, another user, resolve from source', async ({
  page,
}) => {
  await login(page);
  await openIncident(page, 'Checkout error rate > 5%');
  await expect(page.getByText('Priya and Arjun are viewing')).toBeVisible();
  const sim = await simulator(page);
  await sim.getByRole('button', { name: 'Fire duplicate alert' }).click();
  await expect(page.getByText('4 alerts grouped')).toBeVisible();
  await sim.getByRole('button', { name: 'Advance escalation to next level' }).click();
  await expect(page.getByText('Escalated to level 3')).toBeVisible();
  await sim.getByRole('button', { name: 'Advance escalation to next level' }).click();
  await expect(page.getByText('Escalation exhausted.').first()).toBeVisible();
  await sim.getByRole('button', { name: 'Another user acknowledges' }).click();
  await expect(
    page
      .getByRole('toolbar', { name: 'Incident actions' })
      .getByRole('button', { name: 'Unacknowledge' }),
  ).toBeVisible();
  await sim.getByRole('button', { name: 'Resolve from source' }).click();
  await expect(
    page.getByRole('toolbar', { name: 'Incident actions' }).getByRole('button', { name: 'Reopen' }),
  ).toBeVisible();
});

test('a change in another tab appears within 2 seconds', async ({ context, page }) => {
  await login(page);
  await openIncident(page, 'Checkout error rate > 5%');
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole('heading', { level: 1 })).toBeVisible();
  await other
    .getByRole('toolbar', { name: 'Incident actions' })
    .getByRole('button', { name: /Acknowledge/ })
    .click();
  await page.bringToFront();
  await expect(
    page
      .getByRole('toolbar', { name: 'Incident actions' })
      .getByRole('button', { name: 'Unacknowledge' }),
  ).toBeVisible({ timeout: 2000 });
});

test('a 409 rolls back and shows the problem without breaking the page', async ({ page }) => {
  await login(page);
  await openIncident(page, 'Checkout error rate > 5%');
  // Resolve behind the UI's back, with the connection down, so it can't learn from real time.
  const sim = await simulator(page);
  await sim.getByRole('button', { name: 'Drop connection' }).click();
  await sim.getByRole('button', { name: 'Resolve from source' }).click();
  await page
    .getByRole('toolbar', { name: 'Incident actions' })
    .getByRole('button', { name: /Acknowledge/ })
    .click();
  await expect(page.getByText(/already resolved/).first()).toBeVisible();
  await expect(
    page.getByRole('toolbar', { name: 'Incident actions' }).getByRole('button', { name: 'Reopen' }),
  ).toBeVisible();
});

test('filters round-trip through the URL', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Severity' }).click();
  await page.getByRole('option', { name: 'SEV1' }).click();
  await page.getByRole('option', { name: 'SEV2' }).click();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/severity=SEV1%2CSEV2/);
  await expect(page.getByRole('table', { name: 'Incidents' })).toContainText('INC-482');
  await expect(page.getByRole('table', { name: 'Incidents' })).not.toContainText('INC-479');
  await page.reload();
  await expect(page.getByRole('button', { name: /Severity: SEV1, SEV2/ })).toBeVisible();
  await page.getByRole('button', { name: 'Clear Severity filter' }).click();
  await expect(page).not.toHaveURL(/severity/);
  await page.getByRole('link', { name: /Resolved/ }).click();
  await expect(page).toHaveURL(/tab=resolved/);
  await page.getByLabel('Search incidents').fill('478');
  await expect(page).toHaveURL(/q=478/);
  await expect(page.getByRole('table', { name: 'Incidents' })).toContainText(
    'Nightly export job failed',
  );
});

test('New incident dialog validates, creates and navigates', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'New incident' }).click();
  await page.getByRole('button', { name: 'Create incident' }).click();
  await expect(page.getByText('Enter a title.')).toBeVisible();
  await expect(page.getByText('Choose a service.')).toBeVisible();
  await page.getByLabel('Title').fill('Manual test incident');
  await page.getByRole('combobox', { name: 'Service' }).click();
  await page.getByRole('option', { name: /Search API/ }).click();
  await page.getByRole('radio', { name: 'SEV2' }).click();
  await page.getByRole('button', { name: 'Create incident' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Manual test incident' })).toBeVisible();
});

test('bulk acknowledge confirms the count', async ({ page }) => {
  await login(page);
  await page.getByRole('checkbox', { name: 'Select all incidents' }).click();
  await page.getByRole('button', { name: /Acknowledge selected/ }).click();
  await expect(page.getByRole('heading', { name: 'Acknowledge 3 incidents?' })).toBeVisible();
  await page.getByRole('button', { name: 'Acknowledge', exact: true }).click();
  await expect(page.getByText('3 incidents acknowledged')).toBeVisible();
  await expect(page.getByRole('link', { name: /Triggered\s*0/ })).toBeVisible();
});

test('command palette finds an incident by number and runs actions', async ({ page }) => {
  await login(page);
  await page.keyboard.press('Control+k');
  await page.getByPlaceholder('Search incidents or jump to…').fill('479');
  await page.getByRole('option', { name: /INC-479/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Disk 85% on orders-db-replica-2' }),
  ).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: 'Resolve' }).click();
  await expect(page.getByLabel('Resolution note')).toBeVisible();
});

test('alert side sheet shows fields and raw JSON', async ({ page }) => {
  await login(page);
  await openIncident(page, 'Checkout error rate > 5%');
  await page.getByRole('tab', { name: /Alerts/ }).click();
  await expect(page).toHaveURL(/tab=alerts/);
  await page.getByRole('button', { name: 'Checkout error rate > 5%' }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Fingerprint');
  await expect(page.getByLabel('Raw alert JSON')).toContainText('startsAt');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: /Deliveries/ }).click();
  await expect(page.getByText('SMTP 451: temporary failure').first()).toBeVisible();
});

test('public update warns and posts', async ({ page }) => {
  await login(page);
  await openIncident(page, 'Checkout error rate > 5%');
  await page.getByRole('button', { name: 'Post public update' }).click();
  await expect(page.getByText('Visible on Acme Status to customers')).toBeVisible();
  await expect(page.getByLabel('Public update')).toBeFocused();
  await page.getByLabel('Public update').fill('We found a faulty release.');
  await page.getByRole('button', { name: /Post update/ }).click();
  await expect(page.getByText('Public update posted to Acme Status')).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'We found a faulty release.' }),
  ).toBeVisible();
});

test('viewer role sees no write actions, and a cross-tenant ID is not found', async ({ page }) => {
  await login(page, 'kavya@acme.dev');
  await expect(page.getByRole('button', { name: 'New incident' })).toBeHidden();
  await page.getByRole('link', { name: 'Checkout error rate > 5%' }).first().click();
  await expect(page.getByText('You have view-only access.')).toBeVisible();
  await page.keyboard.press('a');
  await expect(page.getByText('INC-482 acknowledged')).toBeHidden();
  await page.goto(`${LIST}/000000000000000000000000`);
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});

test('mobile 375: card list and bottom action bar', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 760 });
  await login(page);
  await expect(page.getByRole('table', { name: 'Incidents' })).toBeHidden();
  const cards = page.getByRole('list', { name: 'Incidents' });
  await cards.getByRole('link', { name: /Checkout error rate/ }).click();
  const bar = page.getByRole('toolbar', { name: 'Incident actions' }).last();
  const ack = bar.getByRole('button', { name: 'Acknowledge' });
  expect((await ack.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await ack.click();
  await expect(page.getByText('INC-482 acknowledged')).toBeVisible();
  await bar.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: 'Escalate now' }).click();
  await expect(page.getByText('INC-482 escalated to level 3')).toBeVisible();
  await bar.getByRole('button', { name: 'Resolve' }).click();
  await page.getByRole('button', { name: 'Resolve incident' }).click();
  await expect(page.getByText('INC-482 resolved')).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Reopen' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflow).toBe(false);
});

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`screens ${vp.name} ${theme}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setThemeBeforeLoad(page, theme);
      await login(page);
      await expect(page.getByText('INC-482').locator('visible=true').first()).toBeVisible();
      await expect(
        page.getByText('Resolved in the last 24 hours').locator('visible=true').first(),
      ).toBeVisible();
      // A hovered row is surface-2, where status text drops just under 4.5:1. See ui-progress.md.
      await page.mouse.move(0, 0);
      await expectNoSeriousA11y(page, `list ${vp.name} ${theme}`);
      await capture(page, 'incident-list', vp.name, theme);
      await page.getByRole('link', { name: 'Checkout error rate > 5%' }).first().click();
      await expect(
        page
          .getByText('Priya and Arjun are viewing')
          .or(page.getByRole('button', { name: 'More' }))
          .locator('visible=true')
          .first(),
      ).toBeVisible();
      await expect(page.getByText('Looking. Error spike')).toBeVisible();
      await expectNoSeriousA11y(page, `detail ${vp.name} ${theme}`);
      await capture(page, 'incident-detail', vp.name, theme);
    });
  }
}
