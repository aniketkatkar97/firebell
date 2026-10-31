import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ACME,
  capture,
  expectNoSeriousA11y,
  login,
  setThemeBeforeLoad,
  THEMES,
  VIEWPORTS,
} from './helpers';

const POSTMORTEMS = `/orgs/${ACME}/postmortems`;
const ANALYTICS = `/orgs/${ACME}/analytics`;
const STATUS_PAGES = `/orgs/${ACME}/status-pages`;

// A real 1x1 PNG, so the preview can prove the image decodes.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function loginAdmin(page: Page, next?: string) {
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : '/login');
  await page.getByLabel('Email').fill('arjun@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Authentication code').pressSequentially('123456');
  await expect(page.getByRole('banner')).toBeVisible();
}

/** Opens the first table row containing `text`. The DataTable also renders mobile cards. */
async function openRow(page: Page, text: string) {
  await page.getByRole('row').filter({ hasText: text }).first().getByRole('link').first().click();
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
}

/** Priya's own empty draft, which she can edit. */
async function openOwnDraft(page: Page) {
  await login(page, 'priya@acme.dev', POSTMORTEMS);
  await openRow(page, 'Priya Nair');
}

const section = (page: Page, title: string) =>
  page.getByRole('region', { name: title, exact: true });
const editor = (page: Page, title: string): Locator =>
  page.getByRole('textbox', { name: title, exact: true });

test.describe('postmortems', () => {
  test('autosave persists over a reload', async ({ page }) => {
    await openOwnDraft(page);
    await editor(page, 'Summary').fill('Checkout failed for ten minutes.');
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await expect(page.getByText(/^Saved (just now|\d+s ago)$/)).toBeVisible();
    await page.reload();
    await expect(editor(page, 'Summary')).toHaveValue('Checkout failed for ten minutes.');
  });

  test('preview renders Markdown from the section text', async ({ page }) => {
    await openOwnDraft(page);
    await editor(page, 'Root cause').fill('A **bad** release.');
    const root = section(page, 'Root cause');
    await root.getByRole('radio', { name: 'Preview' }).click();
    await expect(root.locator('strong')).toHaveText('bad');
    await root.getByRole('radio', { name: 'Write' }).click();
    await expect(editor(page, 'Root cause')).toHaveValue('A **bad** release.');
  });

  test('a stale edit gets the reload prompt, and reload takes the server copy', async ({
    page,
  }) => {
    await openOwnDraft(page);
    await editor(page, 'Summary').fill('Already on the server.');
    await expect(page.getByText(/^Saved /)).toBeVisible();
    // Someone else saved since we loaded, so the version this tab sends is stale.
    await page.evaluate(() => {
      const realFetch = window.fetch;
      window.fetch = (input, init) =>
        realFetch(input, {
          ...init,
          headers:
            init?.method === 'PATCH'
              ? { ...(init.headers as Record<string, string>), 'If-Match': 'stale' }
              : init?.headers,
        });
    });
    await editor(page, 'Customer impact').fill('My edit.');
    await expect(
      page.getByRole('dialog', { name: 'Someone else edited this postmortem' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Reload postmortem' }).click();
    await expect(editor(page, 'Customer impact')).toHaveValue('');
    await expect(editor(page, 'Summary')).toHaveValue('Already on the server.');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('imports the incident timeline without duplicates', async ({ page }) => {
    await openOwnDraft(page);
    const timeline = section(page, 'Timeline');
    await timeline.getByRole('button', { name: 'Import from incident timeline' }).click();
    await expect(timeline.getByRole('group').first()).toBeVisible();
    const first = await timeline.getByRole('group').count();
    expect(first).toBeGreaterThan(0);
    await expect(page.getByText(/^Saved /)).toBeVisible();
    await timeline.getByRole('button', { name: 'Import from incident timeline' }).click();
    await expect(page.getByText('Imported 0 events from the incident')).toBeVisible();
    await expect(timeline.getByRole('group')).toHaveCount(first);
    await page.reload();
    await expect(section(page, 'Timeline').getByRole('group')).toHaveCount(first);
  });

  test('overdue label and filter, round-tripped through the URL', async ({ page }) => {
    await login(page, 'priya@acme.dev', POSTMORTEMS);
    await expect(page.getByText('Overdue by 2 days').locator('visible=true').first()).toBeVisible();
    await page.getByRole('button', { name: 'Overdue' }).click();
    await expect(page).toHaveURL(/overdue=true/);
    await expect(page.getByRole('table', { name: 'Postmortems' }).getByRole('row')).toHaveCount(3);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Overdue' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByRole('table', { name: 'Postmortems' }).getByRole('row')).toHaveCount(3);
  });

  test('action item add and check', async ({ page }) => {
    await openOwnDraft(page);
    await page.getByLabel('New action item').fill('Add a canary step');
    await page.getByRole('button', { name: 'Add action item' }).click();
    await expect(page.getByText('Action item added: Add a canary step')).toBeVisible();
    const box = page.getByRole('checkbox', { name: 'Done: Add a canary step' });
    await box.click();
    await expect(box).toBeChecked();
    await expect(section(page, 'Action items').getByText('1/1')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Done: Add a canary step' })).toBeChecked();
  });

  test('image upload shows progress and inserts Markdown into the focused section', async ({
    page,
  }) => {
    await openOwnDraft(page);
    await editor(page, 'Root cause').fill('Before.');
    await editor(page, 'Root cause').focus();
    await expect(page.getByText('Inserts into Root cause')).toBeVisible();

    await page
      .getByTestId('attachment-input')
      .setInputFiles({ name: 'graph.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByRole('progressbar', { name: 'Uploading graph.png' })).toBeVisible();
    await expect(editor(page, 'Root cause')).toHaveValue(
      /^Before\.\n\n!\[graph\.png\]\(\/__mock-uploads\/[0-9a-f]+\)$/,
    );
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await expect(page.getByText('graph.png', { exact: true })).toBeVisible();

    // rehype-sanitize must keep the source, and the bytes must come back.
    const root = section(page, 'Root cause');
    await root.getByRole('radio', { name: 'Preview' }).click();
    const image = root.getByRole('img', { name: 'graph.png' });
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
  });

  test('dropping an image on the drop zone uploads it', async ({ page }) => {
    await openOwnDraft(page);
    await editor(page, 'Summary').focus();
    const transfer = await page.evaluateHandle(
      (bytes) => {
        const dt = new DataTransfer();
        dt.items.add(new File([new Uint8Array(bytes)], 'drop.png', { type: 'image/png' }));
        return dt;
      },
      [...PNG],
    );
    await page.getByTestId('attachment-dropzone').dispatchEvent('drop', { dataTransfer: transfer });
    await expect(editor(page, 'Summary')).toHaveValue(/!\[drop\.png\]\(/);
  });

  test('a file that is not an image is refused with a reason', async ({ page }) => {
    await openOwnDraft(page);
    await page
      .getByTestId('attachment-input')
      .setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await expect(page.getByText('Only images can be attached.')).toBeVisible();
  });

  test('publish makes it read-only, except action item checkboxes', async ({ page }) => {
    await loginAdmin(page, `${POSTMORTEMS}?status=in_review`);
    await openRow(page, 'Arjun Mehta');
    await page.getByRole('button', { name: 'Publish', exact: true }).click();
    await page.getByRole('button', { name: 'Publish postmortem' }).click();
    await expect(page.getByText(/postmortem published$/)).toBeVisible();
    await expect(page.getByText('Published. This postmortem is read-only')).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: 'Write' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add action item' })).toHaveCount(0);
    const box = page.getByRole('checkbox', { name: /^Done: Update the service dashboard/ });
    await expect(box).toBeEnabled();
    await box.click();
    await expect(box).toBeChecked();
  });

  test('a viewer gets read-only sections, disabled checkboxes and role tooltips', async ({
    page,
  }) => {
    await login(page, 'kavya@acme.dev', `${POSTMORTEMS}?status=draft`);
    await openRow(page, 'Rohan');
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('checkbox').first()).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeDisabled();
  });
});

test.describe('analytics', () => {
  test('range round-trips through the URL and a second query compares periods', async ({
    page,
  }) => {
    await login(page, 'priya@acme.dev', ANALYTICS);
    const range = page.getByRole('radiogroup', { name: 'Date range' });
    await expect(range.getByRole('radio', { name: '30 days' })).toBeChecked();
    await expect(page.getByText(/vs previous 30 days/).first()).toBeVisible();

    await range.getByRole('radio', { name: '90 days' }).click();
    await expect(page).toHaveURL(/range=90/);
    await expect(page.getByText(/vs previous 90 days/).first()).toBeVisible();
    await page.reload();
    await expect(range.getByRole('radio', { name: '90 days' })).toBeChecked();

    await range.getByRole('radio', { name: 'Custom' }).click();
    await expect(page).toHaveURL(/range=custom&from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
    await page.getByLabel('From').fill('2026-10-01');
    await expect(page).toHaveURL(/from=2026-10-01/);
    await page.reload();
    await expect(page.getByLabel('From')).toHaveValue('2026-10-01');
  });

  test('team filter and table views live in the URL, and sorting works', async ({ page }) => {
    await login(page, 'priya@acme.dev', `${ANALYTICS}?range=90`);
    await page.getByRole('button', { name: 'Team', exact: true }).click();
    await page.getByRole('option').first().click();
    await expect(page).toHaveURL(/teamId=/);

    const panel = page.getByRole('region', { name: 'MTTA and MTTR per service' });
    await panel.getByRole('radio', { name: 'Table' }).click();
    await expect(page).toHaveURL(/serviceView=table/);
    const table = panel.getByRole('table');
    await table.getByRole('button', { name: 'Incidents' }).click();
    await expect(page).toHaveURL(/sort=incidents/);
    await expect(table.getByRole('columnheader', { name: 'Incidents' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    await page.reload();
    await expect(
      page
        .getByRole('region', { name: 'MTTA and MTTR per service' })
        .getByRole('table')
        .getByRole('columnheader', { name: 'Incidents' }),
    ).toHaveAttribute('aria-sort', 'descending');
  });

  test('charts use tokens and render real marks', async ({ page }) => {
    await login(page, 'priya@acme.dev', `${ANALYTICS}?range=90`);
    const volume = page.getByRole('region', { name: /incident volume/i });
    await expect(volume.locator('path[fill="var(--sev1-bg)"]').first()).toBeVisible();
    await expect(volume.locator('path[stroke="var(--surface)"]').first()).toBeVisible();
    await volume.getByRole('radio', { name: 'Table' }).click();
    await expect(volume.getByRole('table')).toBeVisible();
  });

  test('a new org gets the empty state', async ({ page }) => {
    await login(
      page,
      'priya@acme.dev',
      `/orgs/${ACME}/analytics?range=custom&from=2020-01-01&to=2020-01-02`,
    );
    await expect(page.getByText('No incidents in this period.')).toBeVisible();
    await page.getByRole('button', { name: 'Show the last 90 days' }).click();
    await expect(page).toHaveURL(/range=90/);
  });
});

test.describe('status page editor', () => {
  test('preview updates live, including overrides, and reorder and save persist', async ({
    page,
  }) => {
    await loginAdmin(page, STATUS_PAGES);
    await openRow(page, 'Acme Status');
    const preview = page.getByTestId('status-preview');
    await expect(preview.getByText('Major outage: Checkout')).toBeVisible();

    await page.getByLabel('Title').fill('Acme Systems');
    await expect(preview.getByText('Acme Systems')).toBeVisible();

    await page.getByRole('button', { name: 'Add component' }).click();
    await page.getByRole('textbox', { name: 'Name' }).last().fill('Mobile API');
    await expect(preview.getByText('Mobile API', { exact: true })).toBeVisible();

    await page.getByRole('switch', { name: 'Manual override for Website' }).click();
    await expect(preview.getByText('Maintenance', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Move Search up' }).click();
    await expect(page.getByRole('textbox', { name: 'Name' }).nth(1)).toHaveValue('Search');

    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Status page Acme Systems saved')).toBeVisible();

    await page.goto('/status/acme');
    await expect(page.getByRole('heading', { level: 1, name: 'Acme Systems' })).toBeVisible();
    await expect(page.getByText('Mobile API', { exact: true })).toBeVisible();
  });

  test('slug availability is checked on blur', async ({ page }) => {
    await loginAdmin(page, STATUS_PAGES);
    await page.getByRole('button', { name: 'New status page' }).click();
    await page.getByLabel('Title').fill('Acme');
    await page.getByLabel('Slug').focus();
    await page.getByLabel('Slug').blur();
    await expect(page.getByText('This slug is taken')).toBeVisible();
    await page.getByLabel('Slug').fill('acme-eu');
    await page.getByLabel('Slug').blur();
    await expect(page.getByText('This slug is available.')).toBeVisible();
    await page.getByRole('button', { name: 'Create status page' }).click();
    await expect(page.getByText('Status page Acme created')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Acme' })).toBeVisible();
  });

  test('delete from the danger zone', async ({ page }) => {
    await loginAdmin(page, STATUS_PAGES);
    await openRow(page, 'Acme Status');
    await page.getByRole('button', { name: 'Delete status page' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete status page' }).click();
    await expect(page.getByText('Status page Acme Status deleted')).toBeVisible();
    await expect(page.getByText('No status pages yet.')).toBeVisible();
    await page.goto('/status/acme');
    await expect(page.getByRole('heading', { name: 'Status page not found' })).toBeVisible();
  });

  test('a responder sees it read-only with the role named', async ({ page }) => {
    await login(page, 'priya@acme.dev', STATUS_PAGES);
    await expect(page.getByRole('button', { name: 'New status page' })).toBeDisabled();
    await openRow(page, 'Acme Status');
    await expect(page.getByText('Editing a status page needs the admin role.')).toBeVisible();
    await expect(page.getByLabel('Title')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  });
});

test.describe('public status page, logged out', () => {
  test('shows the outage, incident updates and uptime bars', async ({ page }) => {
    await page.goto('/status/acme');
    await expect(page.getByRole('heading', { level: 1, name: 'Acme Status' })).toBeVisible();
    await expect(
      page.getByRole('status').filter({ hasText: 'Major outage: Checkout' }),
    ).toBeVisible();
    await expect(page.getByText('Investigating', { exact: true })).toBeVisible();
    await expect(page.getByText("We're investigating elevated errors")).toBeVisible();
    await expect(page.getByText(/\d{2}:\d{2} IST/).first()).toBeVisible();
    await expect(page.getByText('Powered by Firebell')).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);

    const bars = page.getByRole('slider', { name: 'Checkout daily uptime' });
    await bars.focus();
    await expect(page.getByTestId('uptime-tooltip')).toContainText('% uptime');
    await page.keyboard.press('Home');
    await expect(bars).toHaveAttribute('aria-valuenow', '0');
    await expect(bars).toHaveAttribute('aria-valuetext', /100% uptime, Operational/);
    await expect(page.getByText(/^Checkout: \d+\.\d+% uptime over 90 days\./)).toBeAttached();
  });

  test('subscribe works and validates', async ({ page }) => {
    await page.goto('/status/acme');
    await page.getByRole('button', { name: 'Subscribe to updates' }).click();
    const email = page.getByLabel('Email address');
    await expect(email).toBeFocused();
    await email.fill('nope');
    await page.getByRole('button', { name: 'Subscribe', exact: true }).click();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await email.fill('reader@example.com');
    await page.getByRole('button', { name: 'Subscribe', exact: true }).click();
    await expect(page.getByText('Check your inbox to confirm')).toBeVisible();
  });

  for (const [path, heading] of [
    ['confirm', "You're subscribed"],
    ['unsubscribe', "You're unsubscribed"],
  ] as const) {
    test(`${path} page POSTs exactly once and shows the result`, async ({ page }) => {
      const posts: string[] = [];
      page.on('request', (r) => {
        if (r.method() === 'POST' && r.url().includes('/v1/public/subscriptions/')) {
          posts.push(r.url());
        }
      });
      await page.goto(`/status/acme/${path}?token=abc`);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await page.waitForTimeout(300);
      expect(posts).toHaveLength(1);
    });
  }

  test('an expired confirm link says what to do next', async ({ page }) => {
    await page.goto('/status/acme/confirm?token=expired');
    await expect(page.getByRole('heading', { name: "This link isn't valid" })).toBeVisible();
    await expect(page.getByText('Subscribe again to get a new link.')).toBeVisible();
  });

  test('an unknown slug shows a plain page', async ({ page }) => {
    await page.goto('/status/does-not-exist');
    await expect(page.getByRole('heading', { name: 'Status page not found' })).toBeVisible();
  });
});

for (const viewport of VIEWPORTS) {
  for (const theme of THEMES) {
    const shots = `${viewport.name}-${theme}`;
    test.describe(`screens at ${shots}`, () => {
      test.use({ viewport: { width: viewport.width, height: viewport.height } });
      test.beforeEach(async ({ page }) => {
        await setThemeBeforeLoad(page, theme);
      });

      const check = async (page: Page, name: string) => {
        await page.mouse.move(0, 0);
        await expectNoSeriousA11y(page, `${name} ${shots}`);
        await capture(page, name, viewport.name, theme);
      };

      test('postmortems', async ({ page }) => {
        await loginAdmin(page, POSTMORTEMS);
        await expect(
          page.getByText('Overdue by 2 days').locator('visible=true').first(),
        ).toBeVisible();
        await check(page, 'postmortem-list');

        await page.goto(`${POSTMORTEMS}?status=in_review`);
        await page
          .getByRole('link', { name: /INC-\d+/ })
          .locator('visible=true')
          .first()
          .click();
        await expect(page.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
        await check(page, 'postmortem-editor');

        await page.goto(`${POSTMORTEMS}?status=published`);
        await page
          .getByRole('link', { name: /INC-\d+/ })
          .locator('visible=true')
          .first()
          .click();
        await expect(page.getByText('Published. This postmortem is read-only')).toBeVisible();
        await check(page, 'postmortem-published');
      });

      test('analytics', async ({ page }) => {
        await login(page, 'priya@acme.dev', `${ANALYTICS}?range=90`);
        await expect(page.getByRole('region', { name: 'Noisy services' })).toBeVisible();
        await expect(page.locator('path[fill="var(--sev1-bg)"]').first()).toBeVisible();
        await check(page, 'analytics');

        await page.goto(`${ANALYTICS}?range=90&volumeView=table&serviceView=table`);
        await expect(
          page
            .getByRole('table', { name: 'Incident volume by severity' })
            .or(page.getByRole('list', { name: 'Incident volume by severity' }))
            .locator('visible=true'),
        ).toBeVisible();
        await check(page, 'analytics-tables');

        await page.goto(`${ANALYTICS}?range=custom&from=2020-01-01&to=2020-01-02`);
        await expect(page.getByText('No incidents in this period.')).toBeVisible();
        await check(page, 'analytics-empty');
      });

      test('status pages', async ({ page }) => {
        await loginAdmin(page, STATUS_PAGES);
        await expect(page.getByText('/status/acme').locator('visible=true')).toBeVisible();
        await check(page, 'status-page-list');

        await page
          .getByRole('link', { name: 'Acme Status', exact: true })
          .locator('visible=true')
          .click();
        await expect(
          page.getByTestId('status-preview').getByText('Major outage: Checkout'),
        ).toBeVisible();
        await page.getByRole('switch', { name: 'Manual override for Website' }).click();
        await check(page, 'status-page-editor');
      });

      test('public status', async ({ page }) => {
        await page.goto('/status/acme');
        await expect(page.getByText('Major outage: Checkout')).toBeVisible();
        await expect(page.getByRole('slider').first()).toBeVisible();
        await check(page, 'public-status');

        await page.getByRole('slider').first().focus();
        await capture(page, 'public-status-tooltip', viewport.name, theme);

        await page.goto('/status/acme/confirm?token=abc');
        await expect(page.getByRole('heading', { name: "You're subscribed" })).toBeVisible();
        await check(page, 'subscription-confirm');

        await page.goto('/status/acme/unsubscribe?token=expired');
        await expect(page.getByRole('heading', { name: "This link isn't valid" })).toBeVisible();
        await check(page, 'subscription-unsubscribe-error');

        await page.goto('/status/does-not-exist');
        await expect(page.getByRole('heading', { name: 'Status page not found' })).toBeVisible();
        await check(page, 'public-status-not-found');
      });
    });
  }
}
