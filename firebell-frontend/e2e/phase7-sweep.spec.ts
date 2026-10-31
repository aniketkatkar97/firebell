import { expect, test, type Page } from '@playwright/test';
import { ACME, capture, expectNoSeriousA11y, login } from './helpers';

type MockDb = {
  orgs: Record<
    string,
    {
      incidents: { id: string }[];
      services: { id: string }[];
      policies: { id: string }[];
      schedules: { id: string }[];
      postmortems: { id: string }[];
      statusPages: { id: string }[];
      webhooks: { id: string }[];
    }
  >;
};

const OWNER = 'meera@acme.dev';

async function appRoutes(page: Page) {
  const db = await page.evaluate(
    () => JSON.parse(localStorage.getItem('firebell-mock-db-v1')!) as MockDb,
  );
  const o = db.orgs[ACME]!;
  const base = `/orgs/${ACME}`;
  return [
    `${base}/incidents`,
    `${base}/incidents?tab=resolved`,
    `${base}/incidents/${o.incidents[0]!.id}`,
    `${base}/incidents/${o.incidents[0]!.id}?tab=alerts`,
    `${base}/incidents/${o.incidents[0]!.id}?tab=deliveries`,
    `${base}/oncall`,
    `${base}/services`,
    `${base}/services/${o.services[0]!.id}`,
    `${base}/services/${o.services[0]!.id}?tab=integrations`,
    `${base}/services/${o.services[0]!.id}?tab=settings`,
    `${base}/escalation-policies`,
    `${base}/escalation-policies/${o.policies[0]!.id}`,
    `${base}/schedules`,
    `${base}/schedules/${o.schedules[0]!.id}`,
    `${base}/postmortems`,
    `${base}/postmortems/${o.postmortems[0]!.id}`,
    `${base}/analytics`,
    `${base}/status-pages`,
    `${base}/status-pages/${o.statusPages[0]!.id}`,
    `${base}/members`,
    `${base}/teams`,
    `${base}/webhooks`,
    `${base}/webhooks/${o.webhooks[0]!.id}`,
    `${base}/audit-log`,
    `${base}/settings`,
    '/me',
    '/me?tab=contact',
    '/me?tab=rules',
    '/me?tab=security',
    '/me?tab=sessions',
    '/orgs/new',
  ];
}

const PUBLIC_ROUTES = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password?token=demo',
  '/verify-email?token=expired',
  '/invite/demo-invite',
  '/status/acme',
  '/status/acme/confirm?token=demo',
  '/status/acme/unsubscribe?token=demo',
  '/status/nope',
  '/404',
];

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  // Skeletons announce themselves as "Loading…": never assert against placeholders.
  await expect(page.locator('[role="status"][aria-label^="Loading"]')).toHaveCount(0);
  await page.mouse.move(0, 0);
}

function overflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
}

for (const theme of ['light', 'dark'] as const) {
  test(`axe on every route, ${theme}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.emulateMedia({ colorScheme: theme });
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      await settle(page);
      await expectNoSeriousA11y(page, `${route} (${theme})`);
    }
    await login(page, OWNER);
    for (const route of await appRoutes(page)) {
      await page.goto(route);
      await settle(page);
      await expectNoSeriousA11y(page, `${route} (${theme})`);
    }
  });
}

for (const width of [375, 768, 1024, 1400]) {
  test(`no horizontal page scroll at ${width}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height: 800 });
    const problems: string[] = [];
    for (const route of PUBLIC_ROUTES) {
      await page.goto(route);
      await settle(page);
      if ((await overflow(page)) > 0) problems.push(route);
    }
    await login(page, OWNER);
    for (const route of await appRoutes(page)) {
      await page.goto(route);
      await settle(page);
      if ((await overflow(page)) > 0) problems.push(route);
    }
    expect(problems).toEqual([]);
    if (width === 768 || width === 1024) {
      await page.goto(`/orgs/${ACME}/incidents`);
      await settle(page);
      await capture(page, 'incident-list', String(width), 'light');
      await page.getByRole('link', { name: 'Checkout error rate > 5%' }).first().click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Checkout error rate > 5%');
      await settle(page);
      await capture(page, 'incident-detail', String(width), 'light');
    }
  });
}

test('every data screen shows an error panel with a request ID when the API fails', async ({
  page,
}) => {
  test.setTimeout(300_000);
  await login(page, OWNER);
  const routes = await appRoutes(page);
  await page.evaluate(() => localStorage.setItem('firebell-mock-fail', '^/v1/orgs/:orgId/.+'));
  const missing: string[] = [];
  for (const route of routes.filter((r) => r.startsWith('/orgs/') && r !== '/orgs/new')) {
    await page.goto(route);
    const panel = page.getByRole('alert').filter({ hasText: 'Something went wrong on our side' });
    await panel
      .first()
      .waitFor({ timeout: 15_000 })
      .catch(() => missing.push(route));
  }
  expect(missing).toEqual([]);
  await expect(page.getByText(/Request ID/).first()).toBeVisible();
});

test('a brand-new org shows an empty state on every list, with no crash', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, OWNER);
  await page.goto('/orgs/new');
  await page.getByLabel('Name').fill('Emptyco');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(
    page.getByText('No open incidents. Alerts from your integrations will appear here.'),
  ).toBeVisible();
  const base = new URL(page.url()).pathname.replace(/\/incidents$/, '');
  const expected: [string, RegExp][] = [
    ['oncall', /schedule/i],
    ['services', /service/i],
    ['escalation-policies', /polic/i],
    ['schedules', /schedule/i],
    ['postmortems', /postmortem/i],
    ['analytics', /incident/i],
    ['status-pages', /status page/i],
    ['webhooks', /webhook/i],
    ['audit-log', /./],
  ];
  for (const [path, text] of expected) {
    await page.goto(`${base}/${path}`);
    await settle(page);
    await expect(page.getByRole('main'), path).toContainText(text);
    await expect(page.getByRole('alert'), path).toHaveCount(0);
    await expectNoSeriousA11y(page, `empty ${path}`);
  }
});

test('reduced motion stops the pulse and transitions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await login(page);
  const marker = page.locator('table i.animate-pulse-ring').first();
  await expect(marker).toBeVisible();
  expect(await marker.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  const duration = await page
    .getByRole('button', { name: 'New incident' })
    .evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(duration).toBe('0s');
});

test('full motion keeps the pulse', async ({ page }) => {
  await login(page);
  const marker = page.locator('table i.animate-pulse-ring').first();
  await expect(marker).toBeVisible();
  expect(await marker.evaluate((el) => getComputedStyle(el).animationName)).toBe('pulse-ring');
});
