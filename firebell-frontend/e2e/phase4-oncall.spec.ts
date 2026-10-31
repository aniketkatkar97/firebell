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

const ORG = `/orgs/${ACME}`;

async function loginAdmin(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill('arjun@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Authentication code').pressSequentially('123456');
  await expect(page.getByRole('banner')).toBeVisible();
}

async function openSchedule(page: Page, name: string) {
  await page.getByRole('main').getByRole('link', { name }).locator('visible=true').first().click();
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

const finalRow = (page: Page) => page.getByTestId('final-row');

/** dnd-kit attaches its key listeners on the next tick, so each key needs a beat. */
async function reorderDown(page: Page) {
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
}

test('on call: a responder takes a shift and the card updates', async ({ page }) => {
  await login(page, 'rohan@acme.dev', `${ORG}/oncall`);
  const card = page.getByRole('listitem').filter({ hasText: 'Payments secondary' });
  await expect(card.getByText('Arjun Mehta')).toBeVisible();
  await expect(card.getByText("You're on call")).toBeHidden();
  await card.getByRole('button', { name: /Take a shift/ }).click();

  const dialog = page.getByRole('dialog', { name: 'Add override' });
  await expect(dialog.getByRole('combobox', { name: 'Person' })).toBeDisabled();
  await expect(dialog.getByText('Responders can only choose themselves.')).toBeVisible();
  await expect(dialog.getByText(/schedule time/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Add override' }).click();

  await expect(page.getByText(/Rohan .* is on call for Payments secondary/)).toBeVisible();
  await expect(card.getByText("You're on call")).toBeVisible();
  await expect(card.getByText('Override')).toBeVisible();
});

test('on call: your own card is highlighted', async ({ page }) => {
  await login(page, 'priya@acme.dev', `${ORG}/oncall`);
  const mine = page.getByRole('listitem').filter({ hasText: 'Payments primary' });
  await expect(mine.getByText("You're on call")).toBeVisible();
  await expect(mine.getByText(/until .*\(your time\) · .*schedule time/)).toBeVisible();
});

test('services: the secret panel blocks closing until "I\'ve saved these"', async ({ page }) => {
  await loginAdmin(page, `${ORG}/services`);
  await page.getByRole('button', { name: 'New service' }).click();
  await page.getByLabel('Name').fill('Payments webhooks');
  await page.getByRole('button', { name: 'Create service' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payments webhooks' })).toBeVisible();
  await expect(page).toHaveURL(/tab=integrations/);

  await page.getByRole('button', { name: 'Add integration' }).click();
  const add = page.getByRole('dialog', { name: 'Add integration' });
  await add.getByLabel('Name').fill('Prod Alertmanager');
  await add.getByRole('radio', { name: 'Prometheus Alertmanager' }).click();
  await add.getByRole('button', { name: 'Create integration' }).click();

  const secret = page.getByRole('dialog', { name: 'Prod Alertmanager is ready' });
  await expect(secret.getByRole('textbox', { name: 'Ingest URL' })).toHaveValue(/\/v1\/ingest\//);
  await expect(secret.getByRole('textbox', { name: 'Signing secret' })).toHaveValue(/^whsec_/);
  await expect(secret.getByText('webhook_configs:')).toBeVisible();
  await expect(secret.getByRole('button', { name: 'Close' })).toHaveCount(0);
  await page.setViewportSize({ width: 1400, height: 900 });
  await capture(page, 'integration-secret', '1400', 'system');
  await page.setViewportSize({ width: 390, height: 844 });
  await capture(page, 'integration-secret', '390', 'system');
  await page.setViewportSize({ width: 1400, height: 900 });

  const done = secret.getByRole('button', { name: 'Done' });
  await expect(done).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(secret).toBeVisible();

  await secret.getByRole('checkbox', { name: "I've saved these" }).click();
  await done.click();
  await expect(secret).toBeHidden();
  await expect(page.getByRole('cell', { name: 'Prod Alertmanager', exact: true })).toBeVisible();
});

test('services: rotate shows a new secret once, revoke confirms', async ({ page }) => {
  await loginAdmin(page, `${ORG}/services`);
  await page.getByRole('link', { name: 'Checkout API' }).locator('visible=true').first().click();
  await page.getByRole('tab', { name: 'Integrations' }).click();
  await expect(page).toHaveURL(/tab=integrations/);
  const rotate = page
    .getByRole('button', { name: /Rotate secret for/ })
    .locator('visible=true')
    .first();
  await rotate.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rotate secret' }).click();
  const secret = page.getByRole('dialog', { name: /New secret for/ });
  await expect(secret.getByRole('textbox', { name: 'Signing secret' })).toHaveValue(/^whsec_/);
  await secret.getByRole('checkbox', { name: "I've saved these" }).click();
  await secret.getByRole('button', { name: 'Done' }).click();

  const revoke = page
    .getByRole('button', { name: /^Revoke / })
    .locator('visible=true')
    .first();
  await revoke.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke integration' }).click();
  await expect(page.getByText(/ revoked$/)).toBeVisible();
});

test('services: settings saves grouping labels, delete shows the 409 explanation', async ({
  page,
}) => {
  await loginAdmin(page, `${ORG}/services`);
  await page.getByRole('link', { name: 'Checkout API' }).locator('visible=true').first().click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/tab=settings/);
  const labels = page.getByLabel('Grouping labels');
  await labels.fill('region');
  await labels.press('Enter');
  await expect(page.getByRole('button', { name: 'Remove region' })).toBeVisible();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Checkout API saved')).toBeVisible();

  await page.getByRole('button', { name: 'Delete service' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete service' }).click();
  const blocked = page.getByRole('dialog', { name: "This service can't be deleted yet" });
  await expect(blocked.getByText(/Resolve its \d+ open incident/)).toBeVisible();
  await expect(blocked.getByRole('link', { name: 'View open incidents' })).toBeVisible();
});

test('policy: reorder by keyboard, the preview follows, and it saves', async ({ page }) => {
  await loginAdmin(page, `${ORG}/escalation-policies`);
  await page
    .getByRole('link', { name: 'Payments standard' })
    .locator('visible=true')
    .first()
    .click();
  const preview = page.getByTestId('policy-preview');
  await expect(preview).toHaveText(
    'Page Payments primary immediately. If no one acknowledges within 5 min, page Payments secondary. After 10 min, page the Payments team. Repeat once.',
  );
  await expect(page.getByText('Used by')).toBeVisible();

  const handle = page.getByRole('button', { name: 'Reorder level 1' });
  await handle.focus();
  await reorderDown(page);
  await expect(preview).toHaveText(
    'Page Payments secondary immediately. If no one acknowledges within 10 min, page Payments primary. After 5 min, page the Payments team. Repeat once.',
  );

  await page.getByRole('button', { name: 'Save policy' }).click();
  await expect(page.getByText('Payments standard saved')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('policy-preview')).toHaveText(
    /^Page Payments secondary immediately/,
  );
});

test('policy: validates delay and levels, and a new one can be created', async ({ page }) => {
  await loginAdmin(page, `${ORG}/escalation-policies`);
  await page.getByRole('link', { name: 'New policy' }).click();
  await expect(page.getByRole('heading', { name: 'New escalation policy' })).toBeVisible();
  await page.getByLabel('Policy name').fill('Night shift');

  await page.getByRole('button', { name: 'Create policy' }).click();
  await expect(page.getByText('Add at least one target.')).toBeVisible();

  await page.getByRole('combobox', { name: 'Add target to level 1' }).click();
  await expect(page.getByRole('listbox').getByText('Schedules', { exact: true })).toBeVisible();
  await expect(page.getByRole('listbox').getByText('Users', { exact: true })).toBeVisible();
  await expect(page.getByRole('listbox').getByText('Teams', { exact: true })).toBeVisible();
  await page.getByRole('option', { name: 'Payments primary' }).click();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Add level' }).click();
  await page.getByLabel('Minutes to wait after level 1').fill('2000');
  await page.getByRole('combobox', { name: 'Add target to level 2' }).click();
  await page.getByRole('option', { name: 'Rohan' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Create policy' }).click();
  await expect(page.getByText('Use 1 to 1440 minutes.')).toBeVisible();

  await page.getByLabel('Minutes to wait after level 1').fill('7');
  await expect(page.getByTestId('policy-preview')).toHaveText(
    "Page Payments primary immediately. If no one acknowledges within 7 min, page Rohan. Don't repeat.",
  );
  await page.getByRole('button', { name: 'Create policy' }).click();
  await expect(page.getByText('Night shift created')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Night shift' })).toBeVisible();
});

test('schedule: add an override by form as a responder', async ({ page }) => {
  await login(page, 'priya@acme.dev', `${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  await expect(page.getByText('No overrides. An override')).toBeVisible();
  await page.getByRole('button', { name: 'Add override' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add override' });
  await expect(dialog.getByRole('combobox', { name: 'Person' })).toBeDisabled();
  await expect(dialog.getByRole('combobox', { name: 'Person' })).toContainText('Priya');

  await dialog.getByLabel('Start').fill('2030-01-10T09:00');
  await dialog.getByLabel('End').fill('2030-01-10T08:00');
  await dialog.getByRole('button', { name: 'Add override' }).click();
  await expect(dialog.getByText('End must be after start.')).toBeVisible();
  await dialog.getByLabel('End').fill('2030-01-10T17:00');
  await dialog.getByRole('button', { name: 'Add override' }).click();
  await expect(page.getByText(/Priya Nair is on call for Payments primary/)).toBeVisible();

  const overrides = page.getByRole('region', { name: 'Overrides' });
  await expect(overrides.getByText('Jan 10, 09:00 IST').locator('visible=true')).toBeVisible();
  await overrides
    .getByRole('button', { name: 'Delete override for Priya Nair' })
    .locator('visible=true')
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete override' }).click();
  await expect(page.getByText('Override for Priya Nair deleted')).toBeVisible();
});

test('schedule: dragging on the Final row opens the dialog with those times', async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await login(page, 'priya@acme.dev', `${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  const box = (await finalRow(page).boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width * 0.4, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
  await expect(page.getByTestId('drag-selection')).toBeVisible();
  await page.mouse.up();
  const dialog = page.getByRole('dialog', { name: 'Add override' });
  await expect(dialog).toBeVisible();
  const start = await dialog.getByLabel('Start').inputValue();
  const end = await dialog.getByLabel('End').inputValue();
  expect(end > start).toBe(true);
  // Snapped to a half hour on the wall clock.
  expect(start).toMatch(/:(00|30)$/);
});

test('schedule: the zone toggle lives in the URL and redraws the 25 h day', async ({ page }) => {
  await login(page, 'priya@acme.dev', `${ORG}/schedules`);
  await openSchedule(page, 'Payments secondary');
  const day = page.locator('[data-day="2026-11-01"]');
  await expect(day).toHaveAttribute('data-hours', '24');
  await expect(page.getByText(/^Oct 31 – Nov 13, 2026$/)).toBeVisible();

  await page.getByRole('radio', { name: /Schedule time zone/ }).click();
  await expect(page).toHaveURL(/zone=schedule/);
  await expect(day).toHaveAttribute('data-hours', '25');
  await expect(day.getByText('25 h')).toBeVisible();
  const wide = (await day.boundingBox())!;
  const normal = (await page.locator('[data-day="2026-11-02"]').boundingBox())!;
  expect(wide.width / normal.width).toBeCloseTo(25 / 24, 1);

  await page.reload();
  await expect(page.getByRole('radio', { name: /Schedule time zone/ })).toBeChecked();

  await page.getByRole('radio', { name: /My time zone/ }).click();
  await expect(page).not.toHaveURL(/zone=schedule/);
  await expect(day).toHaveAttribute('data-hours', '24');
});

test('schedule: zoom and paging stay in the URL, shifts work by keyboard', async ({ page }) => {
  await login(page, 'priya@acme.dev', `${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  await page.getByRole('radio', { name: '7 days' }).click();
  await expect(page).toHaveURL(/zoom=7/);
  await expect(page.locator('[data-day]')).toHaveCount(7);
  await page.getByRole('button', { name: 'Next 7 days' }).click();
  await expect(page).toHaveURL(/from=/);
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page).not.toHaveURL(/from=/);
  await page.getByRole('radio', { name: '1 day' }).click();
  await expect(page.locator('[data-day]')).toHaveCount(1);
  await page.getByRole('radio', { name: '14 days' }).click();

  const bar = page.locator('[data-shift-key]').first();
  await bar.focus();
  await page.keyboard.press('ArrowRight');
  const focused = page.locator('[data-shift-key]:focus');
  await expect(focused).toHaveCount(1);
  const name = (await focused.getAttribute('aria-label'))!;
  expect(name).toMatch(/ to /);
  await expect(page.getByRole('tooltip').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-shift-key]:focus')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByText('Your time').first()).toBeVisible();
});

test('schedule: at 375 px only the timeline scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await login(page, 'priya@acme.dev', `${ORG}/schedules`);
  await openSchedule(page, 'Payments secondary');
  await expect(page.locator('[data-shift-key]').first()).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  const scroller = page.getByTestId('timeline-rows').locator('..');
  const widths = await scroller.evaluate((el) => ({
    scroll: el.scrollWidth,
    client: el.clientWidth,
  }));
  expect(widths.scroll).toBeGreaterThan(widths.client);
});

test('schedule: an admin edits layers with sortable participants', async ({ page }) => {
  await loginAdmin(page, `${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  const layers = page.getByRole('region', { name: 'Layers' });
  const list = layers.getByRole('list', { name: 'Participants' });
  await expect(list.getByRole('listitem').first()).toContainText('Priya');

  const handle = layers.getByRole('button', { name: 'Reorder Priya Nair' });
  await handle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await handle.focus();
  await reorderDown(page);
  await expect(list.getByRole('listitem').first()).toContainText('Rohan');

  await layers.getByRole('button', { name: 'Add restriction' }).click();
  await expect(layers.getByRole('button', { name: 'sat' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await layers.getByRole('button', { name: 'Save schedule' }).click();
  await expect(page.getByText('Payments primary saved')).toBeVisible();
  await expect(layers.getByRole('button', { name: 'Save schedule' })).toBeDisabled();
});

test('roles: viewer sees everything read only', async ({ page }) => {
  await login(page, 'kavya@acme.dev', `${ORG}/oncall`);
  await expect(page.getByRole('button', { name: /Take a shift/ }).first()).toBeDisabled();

  await page.getByRole('link', { name: 'Services' }).first().click();
  await expect(page.getByRole('button', { name: 'New service' })).toBeDisabled();
  await page.getByRole('link', { name: 'Checkout API' }).locator('visible=true').first().click();
  await expect(page.getByRole('tab', { name: 'Integrations' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByLabel('Name')).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Delete service' })).toHaveCount(0);

  await page.goto(`${ORG}/escalation-policies`);
  await expect(page.getByRole('button', { name: 'New policy' })).toBeDisabled();
  await page
    .getByRole('link', { name: 'Payments standard' })
    .locator('visible=true')
    .first()
    .click();
  await expect(page.getByText('Read only. Editing a policy needs the admin role.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Reorder/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Save policy' })).toHaveCount(0);
  await expect(page.getByTestId('policy-preview')).toBeVisible();

  await page.goto(`${ORG}/schedules`);
  await expect(page.getByRole('button', { name: 'New schedule' })).toBeDisabled();
  await openSchedule(page, 'Payments primary');
  await expect(page.getByRole('button', { name: 'Add override' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Save schedule' })).toHaveCount(0);
});

test('roles: responder can override but not edit; owner can edit', async ({ page, context }) => {
  await login(page, 'priya@acme.dev', `${ORG}/services`);
  await expect(page.getByRole('button', { name: 'New service' })).toBeDisabled();
  await page.goto(`${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  await expect(page.getByRole('button', { name: 'Add override' }).first()).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Save schedule' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Danger zone' })).toHaveCount(0);

  await context.clearCookies();
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await login(page, 'meera@acme.dev', `${ORG}/services`);
  await expect(page.getByRole('button', { name: 'New service' })).toBeEnabled();
  await page.goto(`${ORG}/escalation-policies`);
  await expect(page.getByRole('link', { name: 'New policy' })).toBeVisible();
});

test('admin: an admin can override for someone else', async ({ page }) => {
  await loginAdmin(page, `${ORG}/schedules`);
  await openSchedule(page, 'Payments primary');
  await page.getByRole('button', { name: 'Add override' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add override' });
  const person = dialog.getByRole('combobox', { name: 'Person' });
  await expect(person).toBeEnabled();
  await person.click();
  await page.getByRole('option', { name: 'Rohan' }).click();
  await dialog.getByRole('radio', { name: /Schedule/ }).click();
  await expect(dialog.getByText(/your time/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Add override' }).click();
  await expect(page.getByText(/Rohan .* is on call for Payments primary/)).toBeVisible();
});

type Screen = {
  name: string;
  open: (page: Page) => Promise<void>;
};

const SCREENS: Screen[] = [
  {
    name: 'schedule-day',
    open: async (page) => {
      await page.goto(`${ORG}/schedules`);
      await openSchedule(page, 'Payments secondary');
      await page.getByRole('radio', { name: /Schedule time zone/ }).click();
      await page.getByRole('radio', { name: '1 day' }).click();
      await page.getByRole('button', { name: 'Next day' }).click();
      await expect(page.locator('[data-day="2026-11-01"]')).toHaveAttribute('data-hours', '25');
      await expect(page.locator('[data-shift-key]').first()).toBeVisible();
    },
  },
  {
    name: 'oncall',
    open: async (page) => {
      await page.goto(`${ORG}/oncall`);
      await expect(page.getByText('Payments primary').first()).toBeVisible();
    },
  },
  {
    name: 'services',
    open: async (page) => {
      await page.goto(`${ORG}/services`);
      await expect(page.getByText('Checkout API').locator('visible=true').first()).toBeVisible();
    },
  },
  {
    name: 'service-overview',
    open: async (page) => {
      await page.goto(`${ORG}/services`);
      await page
        .getByRole('link', { name: 'Checkout API' })
        .locator('visible=true')
        .first()
        .click();
      await expect(page.getByRole('heading', { name: 'Recent alerts' })).toBeVisible();
      await expect(page.getByText('Loading').first()).toBeHidden();
    },
  },
  {
    name: 'service-integrations',
    open: async (page) => {
      await page.goto(`${ORG}/services`);
      await page
        .getByRole('link', { name: 'Checkout API' })
        .locator('visible=true')
        .first()
        .click();
      await page.getByRole('tab', { name: 'Integrations' }).click();
      await expect(
        page
          .getByRole('button', { name: /Rotate secret for/ })
          .locator('visible=true')
          .first(),
      ).toBeVisible();
    },
  },
  {
    name: 'service-settings',
    open: async (page) => {
      await page.goto(`${ORG}/services`);
      await page
        .getByRole('link', { name: 'Checkout API' })
        .locator('visible=true')
        .first()
        .click();
      await page.getByRole('tab', { name: 'Settings' }).click();
      await expect(page.getByLabel('Grouping labels')).toBeVisible();
    },
  },
  {
    name: 'policies',
    open: async (page) => {
      await page.goto(`${ORG}/escalation-policies`);
      await expect(
        page.getByText('Payments standard').locator('visible=true').first(),
      ).toBeVisible();
    },
  },
  {
    name: 'policy-editor',
    open: async (page) => {
      await page.goto(`${ORG}/escalation-policies`);
      await page
        .getByRole('link', { name: 'Payments standard' })
        .locator('visible=true')
        .first()
        .click();
      await expect(page.getByTestId('policy-preview')).toHaveText(/^Page/);
    },
  },
  {
    name: 'schedules',
    open: async (page) => {
      await page.goto(`${ORG}/schedules`);
      await expect(
        page.getByText('Payments primary').locator('visible=true').first(),
      ).toBeVisible();
    },
  },
  {
    name: 'schedule-detail',
    open: async (page) => {
      await page.goto(`${ORG}/schedules`);
      await openSchedule(page, 'Payments secondary');
      await page.getByRole('radio', { name: /Schedule time zone/ }).click();
      await expect(page.locator('[data-shift-key]').first()).toBeVisible();
      await expect(page.locator('[data-day="2026-11-01"]')).toHaveAttribute('data-hours', '25');
    },
  },
];

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`phase 4 screens ${vp.name} ${theme}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize(vp);
      await setThemeBeforeLoad(page, theme);
      await loginAdmin(page, `${ORG}/oncall`);
      for (const screen of SCREENS) {
        await screen.open(page);
        await page.mouse.move(0, 0);
        await expectNoSeriousA11y(page, `${screen.name} ${vp.name} ${theme}`);
        await capture(page, screen.name, vp.name, theme);
      }
    });
  }
}
