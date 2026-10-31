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

const MEMBERS = `/orgs/${ACME}/members`;
const TEAMS = `/orgs/${ACME}/teams`;
const WEBHOOKS = `/orgs/${ACME}/webhooks`;
const AUDIT = `/orgs/${ACME}/audit-log`;
const SETTINGS = `/orgs/${ACME}/settings`;

async function loginArjun(page: Page, next: string) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill('arjun@acme.dev');
  await page.getByLabel('Password', { exact: true }).fill('firebell-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.getByLabel('Authentication code').pressSequentially('123456');
  await expect(page.getByRole('banner')).toBeVisible();
}

async function pickRole(page: Page, name: string, role: string) {
  await page
    .getByRole('combobox', { name: `Role of ${name}` })
    .locator('visible=true')
    .click();
  await page.getByRole('option', { name: role }).click();
}

test('the last owner cannot be demoted, and the server error is shown', async ({ page }) => {
  await login(page, 'meera@acme.dev', MEMBERS);
  await pickRole(page, 'Meera Iyer', 'Admin');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Meera Iyer is still owner');
  await expect(alert).toContainText('This is the last owner');
  await expect(alert).toContainText('Make someone else an owner first.');
  await expect(
    page.getByRole('combobox', { name: 'Role of Meera Iyer' }).locator('visible=true'),
  ).toHaveText('Owner');
});

test('an admin cannot assign a role above their own', async ({ page }) => {
  await loginArjun(page, MEMBERS);
  await page.getByRole('combobox', { name: 'Role of Priya Nair' }).locator('visible=true').click();
  await expect(page.getByRole('option', { name: 'Owner' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('combobox', { name: 'Role of Meera Iyer' }).locator('visible=true'),
  ).toBeDisabled();
});

test('changing a role saves it and says so', async ({ page }) => {
  await login(page, 'meera@acme.dev', MEMBERS);
  await pickRole(page, 'Rohan Kulkarni', 'Admin');
  await expect(page.getByText('Rohan Kulkarni is now admin')).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'Role of Rohan Kulkarni' }).locator('visible=true'),
  ).toHaveText('Admin');
});

test('invite creates pending rows, resend keeps one, cancel removes it', async ({ page }) => {
  await login(page, 'meera@acme.dev', MEMBERS);
  await page.getByRole('button', { name: 'Invite people' }).click();
  const dialog = page.getByRole('dialog');
  const emails = dialog.getByLabel('Emails');
  await emails.fill('not-an-email');
  await emails.press('Enter');
  await dialog.getByRole('button', { name: 'Send invitations' }).click();
  await expect(dialog.getByText('Fix or remove the flagged addresses.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Remove not-an-email' }).click();
  await emails.pressSequentially('nia@acme.dev,');
  await emails.fill('dev@acme.dev');
  await dialog.getByRole('button', { name: 'Send invitations' }).click();
  await expect(page.getByText('Invited 2 people as responder')).toBeVisible();
  await expect(dialog).toBeHidden();

  const table = page.getByRole('table', { name: 'Pending invitations' });
  await expect(table.getByRole('row', { name: /nia@acme\.dev/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /dev@acme\.dev/ })).toBeVisible();

  await table.getByRole('button', { name: 'Resend invitation to nia@acme.dev' }).click();
  await expect(page.getByText('Invitation resent to nia@acme.dev')).toBeVisible();
  await expect(table.getByRole('row', { name: /nia@acme\.dev/ })).toHaveCount(1);

  await table.getByRole('button', { name: 'Cancel invitation to nia@acme.dev' }).click();
  await expect(page.getByText('Invitation to nia@acme.dev cancelled')).toBeVisible();
  await expect(table.getByRole('row', { name: /nia@acme\.dev/ })).toHaveCount(0);
});

test('someone with access or an invitation is not invited twice', async ({ page }) => {
  await login(page, 'meera@acme.dev', MEMBERS);
  await page.getByRole('button', { name: 'Invite people' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Emails').fill('sana@acme.dev');
  await dialog.getByRole('button', { name: 'Send invitations' }).click();
  await expect(
    dialog.getByText('sana@acme.dev already has access or an invitation.'),
  ).toBeVisible();
});

test('teams: create, edit, and the in-use delete is explained', async ({ page }) => {
  await login(page, 'meera@acme.dev', TEAMS);
  await page.getByRole('button', { name: 'New team' }).first().click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Night shift');
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: /Kavya Shah/ }).click();
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Create team' }).click();
  await expect(page.getByText('Night shift created')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Night shift' })).toBeVisible();

  await page.getByRole('button', { name: 'Edit Night shift' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Night crew');
  await dialog.getByRole('button', { name: 'Save team' }).click();
  await expect(page.getByRole('heading', { name: 'Night crew' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete Payments' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Delete team' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Payments is still used');
  await expect(dialog.getByRole('alert')).toContainText('Move its services to another team first.');
  await dialog.getByRole('button', { name: 'Cancel' }).click();

  await page.getByRole('button', { name: 'Delete Night crew' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete team' }).click();
  await expect(page.getByRole('heading', { name: 'Night crew' })).toBeHidden();
});

test('webhook create: field error for a private URL, secret shown once', async ({ page }) => {
  await login(page, 'meera@acme.dev', WEBHOOKS);
  await page.getByRole('button', { name: 'New webhook' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('URL').fill('https://localhost/x');
  await dialog.getByRole('button', { name: 'Create webhook' }).click();
  await expect(dialog.getByText('Private and local addresses are not allowed.')).toBeVisible();
  await expect(dialog.getByLabel('URL')).toHaveAttribute('aria-invalid', 'true');

  await dialog.getByLabel('URL').fill('https://hooks.example.com/firebell');
  await dialog.getByLabel('Description').fill('Ops bot');
  await dialog.getByRole('checkbox', { name: /incident\.resolved/ }).click();
  await dialog.getByRole('button', { name: 'Create webhook' }).click();

  const secret = dialog.getByLabel('Signing secret', { exact: true });
  await expect(secret).toHaveValue(/^whsec_/);
  const value = await secret.inputValue();
  await expect(dialog.getByText('webhook-signature').first()).toBeVisible();

  // The secret can't be dismissed by accident.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Done' })).toBeDisabled();
  await dialog.getByLabel("I've saved these").click();
  await dialog.getByRole('button', { name: 'Done' }).click();

  await expect(page).toHaveURL(/\/webhooks\/[0-9a-f]{24}$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Ops bot' })).toBeVisible();
  expect(await page.locator('body').innerText()).not.toContain(value);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Ops bot' })).toBeVisible();
  expect(await page.locator('body').innerText()).not.toContain('whsec_');
});

test('webhook detail: redeliver flips a failed delivery, attempts expand', async ({ page }) => {
  await login(page, 'meera@acme.dev', WEBHOOKS);
  await page
    .getByRole('link', { name: /hooks\.acme\.dev/ })
    .locator('visible=true')
    .click();
  const log = page.getByRole('table', { name: 'Deliveries' });
  const failed = log.getByRole('row').filter({ hasText: 'incident.resolved' });
  await expect(failed).toContainText('Failed');
  await expect(failed).toContainText('503');

  await failed.getByRole('button', { name: '2 attempts for incident.resolved' }).click();
  await expect(log.getByRole('list', { name: 'Attempts for incident.resolved' })).toContainText(
    'HTTP 503',
  );

  await failed.getByRole('button', { name: 'Redeliver incident.resolved' }).click();
  await expect(page.getByText('incident.resolved redelivered')).toBeVisible();
  await expect(failed).toContainText('Succeeded');

  await page.getByRole('button', { name: 'Send test', exact: true }).click();
  await expect(log.getByRole('row').filter({ hasText: 'webhook.test' })).toContainText('200');
});

test('webhook rotate shows the new secret once', async ({ page }) => {
  await login(page, 'meera@acme.dev', WEBHOOKS);
  await page
    .getByRole('link', { name: /hooks\.acme\.dev/ })
    .locator('visible=true')
    .click();
  await page.getByRole('button', { name: 'Rotate secret' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rotate secret' }).click();
  const dialog = page.getByRole('dialog', { name: 'Save your new signing secret' });
  await expect(dialog.getByLabel('Signing secret', { exact: true })).toHaveValue(/^whsec_/);
  await dialog.getByLabel("I've saved these").click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Signing secret rotated')).toBeVisible();
  await expect(dialog).toBeHidden();
});

test('disabled webhook shows why, and can be turned back on', async ({ page }) => {
  await login(page, 'meera@acme.dev', WEBHOOKS);
  const row = page.getByRole('table', { name: 'Webhooks' }).getByRole('row', { name: /legacy/ });
  await expect(row).toContainText('Disabled');
  await expect(row).toContainText('Turned off after 25 failed deliveries in a row');
  await row.getByRole('link').click();
  await page.getByRole('switch').click();
  await expect(page.getByText('Webhook enabled')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Nothing is delivered' })).toBeHidden();
});

test('audit filters round-trip through the URL, and a diff expands', async ({ page }) => {
  await loginArjun(page, AUDIT);
  const table = page.getByRole('table', { name: 'Audit log' });
  await expect(table.getByRole('row').nth(1)).toBeVisible();

  await page.getByRole('button', { name: 'Action', exact: true }).click();
  await page.getByRole('option', { name: 'Role changed' }).click();
  await expect(page).toHaveURL(/action=member\.role_changed/);
  await page.getByRole('button', { name: 'Actor', exact: true }).click();
  await page.getByRole('option', { name: 'Meera Iyer' }).click();
  await expect(page).toHaveURL(/actorId=/);

  const sentence = "changed Arjun's role from responder to admin";
  await expect(table.getByText(sentence).first()).toBeVisible();
  await expect(table.getByText('rotated the key')).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('button', { name: /Action: Role changed/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Actor: Meera Iyer/ })).toBeVisible();
  await expect(table.getByText(sentence).first()).toBeVisible();

  const row = table.getByRole('row').filter({ hasText: sentence }).first();
  await row.getByRole('button', { name: 'Show' }).click();
  const diff = table.getByRole('definition').first();
  await expect(diff).toHaveText(/responder.*admin/);
  await expect(table.getByRole('term').first()).toHaveText('role');

  await page.getByRole('button', { name: 'Clear Action filter' }).click();
  await expect(page).not.toHaveURL(/action=/);
  await expect(page).toHaveURL(/actorId=/);
});

test('audit date range goes in the URL and can empty the list', async ({ page }) => {
  await loginArjun(page, `${AUDIT}?to=2020-01-01T00:00:00.000Z`);
  await expect(page.getByText('No entries match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/to=/);
  await expect(
    page.getByRole('table', { name: 'Audit log' }).getByRole('row').nth(1),
  ).toBeVisible();
});

test('a responder gets the no-permission state on audit and webhooks', async ({ page }) => {
  await login(page, 'priya@acme.dev', AUDIT);
  await expect(page.getByText("You don't have permission to view this")).toBeVisible();
  await expect(page.getByText('The audit log needs the admin role.')).toBeVisible();
  await page.goto(WEBHOOKS);
  await expect(page.getByText('Webhooks need the admin role.')).toBeVisible();
});

test('a viewer sees settings without touching admin-only endpoints', async ({ page }) => {
  const adminCalls: string[] = [];
  page.on('request', (r) => {
    if (/\/(slack|report-settings|invitations)\b/.test(r.url())) adminCalls.push(r.url());
  });
  await login(page, 'kavya@acme.dev', SETTINGS);
  await expect(page.getByRole('heading', { level: 2, name: 'Slack' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Connect Slack' })).toBeDisabled();
  await expect(page.getByLabel('Name')).toBeDisabled();
  await expect(page.getByText('Danger zone')).toHaveCount(0);
  await page.goto(MEMBERS);
  await expect(page.getByRole('table', { name: 'Members' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite people' })).toHaveCount(0);
  expect(adminCalls).toEqual([]);
});

test('settings: rename, connect and disconnect Slack, weekly report', async ({ page }) => {
  await login(page, 'meera@acme.dev', SETTINGS);
  await page.getByLabel('Name').fill('Acme Corp');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Organization settings saved')).toBeVisible();

  const slack = page.locator('section').filter({ hasText: 'Slack' }).first();
  if (await slack.getByRole('button', { name: 'Disconnect' }).isVisible()) {
    await slack.getByRole('button', { name: 'Disconnect' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Disconnect Slack' }).click();
  }
  await slack.getByRole('button', { name: 'Connect Slack' }).click();
  await expect(page.getByText('Slack connected')).toBeVisible();
  await expect(slack.getByText(/Connected to/)).toContainText('Workspace');
  await expect(page).toHaveURL(new RegExp(`${SETTINGS}$`));
  await slack.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Disconnect Slack' }).click();
  await expect(slack.getByRole('button', { name: 'Connect Slack' })).toBeVisible();

  await page.getByRole('switch', { name: 'Send the weekly report' }).click();
  await expect(page.getByText('Weekly report turned off')).toBeVisible();
  await page.getByRole('switch', { name: 'Send the weekly report' }).click();
  await expect(page.getByText('Weekly report turned on')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Admins' }).click();
  await expect(page.getByText('Weekly report goes to owners')).toBeVisible();
});

test('delete org needs the typed slug, then shows the saga to the end', async ({ page }) => {
  await login(page, 'meera@acme.dev');
  await page.goto('/orgs/new');
  await page.getByLabel('Name').fill('Throwaway Co');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page).toHaveURL(/\/orgs\/[0-9a-f]{24}\/incidents$/);
  const orgPath = new URL(page.url()).pathname.replace('/incidents', '');
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await expect(page).toHaveURL(new RegExp(`${orgPath}/settings$`));

  await page.getByRole('button', { name: 'Delete organization' }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: 'Delete organization' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/to confirm/).fill('wrong-slug');
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/to confirm/).fill('throwaway-co');
  await confirm.click();

  const steps = dialog.getByRole('list', { name: 'Deletion steps' });
  await expect(steps.getByRole('listitem')).toHaveCount(5);
  await expect(steps).toContainText('Stop escalations and pages');
  await expect(steps).toContainText('In progress');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();

  await expect(dialog.getByText('Throwaway Co is deleted.')).toBeVisible({ timeout: 15_000 });
  await dialog.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${ACME}/incidents$`));
});

test('reloading during deletion lands on the blocking page, with the saga still going', async ({
  page,
}) => {
  await login(page, 'meera@acme.dev');
  await page.goto('/orgs/new');
  await page.getByLabel('Name').fill('Reload Co');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page).toHaveURL(/\/incidents$/);
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await page.getByRole('button', { name: 'Delete organization' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/to confirm/).fill('reload-co');
  await dialog.getByRole('button', { name: 'Delete organization' }).click();
  await expect(dialog.getByRole('list', { name: 'Deletion steps' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Organization is being deleted' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Deletion steps' })).toBeVisible();
  await expect(page.getByText('Reload Co is deleted.')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`/orgs/${ACME}/incidents$`));
});

test('a non-owner has no Danger zone', async ({ page }) => {
  await loginArjun(page, SETTINGS);
  await expect(page.getByRole('heading', { level: 2, name: 'General' })).toBeVisible();
  await expect(page.getByText('Danger zone')).toHaveCount(0);
});

test('profile: tabs live in the URL, name edit saves', async ({ page }) => {
  await login(page, 'meera@acme.dev', '/me');
  await page.getByLabel('Name').fill('Meera Rao');
  await page.getByRole('button', { name: 'Save profile' }).click();
  await expect(page.getByText('Profile saved')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Profile: Meera Rao' })).toBeVisible();
  await page.getByRole('link', { name: 'Sessions' }).click();
  await expect(page).toHaveURL(/\/me\?tab=sessions$/);
  await page.reload();
  await expect(page.getByRole('table', { name: 'Sessions' })).toBeVisible();
  await page.getByRole('link', { name: 'Profile', exact: true }).last().click();
  await expect(page.getByLabel('Name')).toHaveValue('Meera Rao');
});

test('2FA enable shows recovery codes once, and disable turns it off', async ({ page }) => {
  await login(page, 'meera@acme.dev', '/me?tab=security');
  await page.getByRole('button', { name: 'Set up two-factor' }).click();
  let dialog = page.getByRole('dialog');
  const qr = dialog.getByRole('img', { name: 'QR code for your authenticator app' });
  await expect(qr).toHaveAttribute('src', /^data:image\/svg\+xml/);
  await expect(dialog.getByLabel(/Enter this key/)).toHaveValue('DEMOSECRET');

  await dialog.getByLabel('Authentication code').fill('000000');
  await dialog.getByRole('button', { name: 'Turn on' }).click();
  await expect(dialog.getByText(/That code is not correct/)).toBeVisible();
  await dialog.getByLabel('Authentication code').fill('123456');
  await dialog.getByRole('button', { name: 'Turn on' }).click();

  await expect(
    dialog.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem'),
  ).toHaveCount(10);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download as text' }).click();
  expect((await download).suggestedFilename()).toBe('firebell-recovery-codes.txt');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("I've saved these").click();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText(/On\. Logging in asks for a code/)).toBeVisible();

  await page.getByRole('button', { name: 'Turn off' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByLabel('Authentication code').fill('123456');
  await dialog.getByRole('button', { name: 'Turn off' }).click();
  await expect(page.getByRole('button', { name: 'Set up two-factor' })).toBeVisible();
});

test('session revoke removes the row, and the current device has no revoke', async ({ page }) => {
  await login(page, 'meera@acme.dev', '/me?tab=sessions');
  const table = page.getByRole('table', { name: 'Sessions' });
  await expect(table.getByRole('row').filter({ hasText: 'This device' })).toBeVisible();
  await expect(
    table.getByRole('row').filter({ hasText: 'This device' }).getByRole('button'),
  ).toHaveCount(0);
  await table.getByRole('button', { name: 'Revoke Firebell on iPhone' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revoke session' }).click();
  await expect(page.getByText('Revoked Firebell on iPhone')).toBeVisible();
  await expect(table.getByRole('row').filter({ hasText: 'Firebell on iPhone' })).toHaveCount(0);
});

test('notification rules: add a step, save, remove, reset', async ({ page }) => {
  await login(page, 'meera@acme.dev', '/me?tab=rules');
  await page.getByRole('button', { name: 'Add step to SEV4' }).click();
  await page.getByLabel('SEV4 step 2 delay in minutes').fill('15');
  await page.getByRole('combobox', { name: 'SEV4 step 2 channel' }).click();
  await page.getByRole('option', { name: 'Push' }).click();
  await page.getByRole('button', { name: 'Save rules' }).click();
  await expect(page.getByText('Notification rules saved')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('SEV4 step 2 delay in minutes')).toHaveValue('15');
  await expect(page.getByRole('combobox', { name: 'SEV4 step 2 channel' })).toHaveText('Push');

  await page.getByLabel('SEV4 step 2 delay in minutes').fill('-3');
  await page.getByRole('button', { name: 'Save rules' }).click();
  await expect(page.getByText('Use 0 or more minutes.')).toBeVisible();

  await page.getByRole('button', { name: 'Remove SEV1 step 3' }).click();
  await expect(page.getByLabel('SEV1 step 3 delay in minutes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset to defaults' }).click();
  await expect(page.getByLabel('SEV1 step 3 delay in minutes')).toHaveValue('2');
  await expect(page.getByLabel('SEV4 step 2 delay in minutes')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save rules' }).click();
  await expect(page.getByText('Notification rules saved')).toBeVisible();
});

test('contact methods: add email, send test, remove', async ({ page }) => {
  await login(page, 'meera@acme.dev', '/me?tab=contact');
  await page.getByLabel('Add an email').fill('meera.personal@example.com');
  await page.getByRole('button', { name: 'Add email' }).click();
  await expect(page.getByText('Not verified: check your inbox')).toBeVisible();

  await page.getByRole('button', { name: 'Send test to meera.personal@example.com' }).click();
  await expect(
    page.getByText('Test notification sent to meera.personal@example.com'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Remove meera.personal@example.com' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Not verified: check your inbox')).toBeHidden();
});

test('push: enabling adds a device without replacing the MSW worker', async ({ page }) => {
  // Headless Chromium reports notifications as denied, even with the permission granted.
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default' });
    Notification.requestPermission = () => Promise.resolve('granted');
  });
  await login(page, 'meera@acme.dev', '/me?tab=contact');
  await page.getByRole('button', { name: 'Enable notifications on this device' }).click();
  await expect(page.getByText(/Notifications enabled on/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Devices' }).getByRole('listitem')).toHaveCount(1);
  const scripts = await page.evaluate(async () =>
    (await navigator.serviceWorker.getRegistrations()).map((r) => r.active?.scriptURL ?? ''),
  );
  expect(scripts.every((s) => s.endsWith('/mockServiceWorker.js'))).toBe(true);
});

test('push: a blocked permission explains what to do', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'denied' });
  });
  await login(page, 'meera@acme.dev', '/me?tab=contact');
  await expect(
    page.getByRole('button', { name: 'Enable notifications on this device' }),
  ).toBeDisabled();
  await expect(page.getByText(/Notifications are blocked for this site/)).toBeVisible();
});

const SCREENS: { name: string; path: string; ready: (page: Page) => Promise<unknown> }[] = [
  {
    name: 'members',
    path: MEMBERS,
    ready: (p) => expect(p.getByText('sana@acme.dev').locator('visible=true')).toBeVisible(),
  },
  {
    name: 'teams',
    path: TEAMS,
    ready: (p) => expect(p.getByRole('heading', { name: 'Payments' })).toBeVisible(),
  },
  {
    name: 'webhooks',
    path: WEBHOOKS,
    ready: (p) =>
      expect(
        p.getByRole('link', { name: /hooks\.acme\.dev/ }).locator('visible=true'),
      ).toBeVisible(),
  },
  {
    name: 'audit-log',
    path: AUDIT,
    ready: async (p) => {
      await expect(
        p.getByRole('button', { name: 'Show' }).locator('visible=true').first(),
      ).toBeVisible();
      await p.getByRole('button', { name: 'Show' }).locator('visible=true').first().click();
    },
  },
  {
    name: 'settings',
    path: SETTINGS,
    ready: (p) => expect(p.getByText('Danger zone')).toBeVisible(),
  },
  {
    name: 'profile',
    path: '/me?tab=profile',
    ready: (p) => expect(p.getByLabel('Name')).toHaveValue('Meera Iyer'),
  },
  {
    name: 'profile-contact',
    path: '/me?tab=contact',
    ready: (p) => expect(p.getByRole('list', { name: 'Email addresses' })).toBeVisible(),
  },
  {
    name: 'profile-rules',
    path: '/me?tab=rules',
    ready: (p) => expect(p.getByLabel('SEV1 step 1 delay in minutes')).toBeVisible(),
  },
  {
    name: 'profile-security',
    path: '/me?tab=security',
    ready: (p) => expect(p.getByRole('button', { name: 'Set up two-factor' })).toBeVisible(),
  },
  {
    name: 'profile-sessions',
    path: '/me?tab=sessions',
    ready: (p) => expect(p.getByText('Firebell on iPhone').locator('visible=true')).toBeVisible(),
  },
];

async function check(page: Page, name: string, width: string, theme: string) {
  await page.mouse.move(0, 0);
  // Axe measures contrast as painted, so wait out fades. Spinners never finish.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
  );
  await expectNoSeriousA11y(page, `${name} ${width} ${theme}`);
  // The full-page capture paints the sticky top bar wherever the page is scrolled to.
  await page.evaluate(() => window.scrollTo(0, 0));
  await capture(page, name, width, theme);
}

for (const vp of VIEWPORTS) {
  for (const theme of THEMES) {
    test(`phase 6 screens at ${vp.name} ${theme} pass axe`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await setThemeBeforeLoad(page, theme);
      await login(page, 'meera@acme.dev', MEMBERS);
      for (const screen of SCREENS) {
        await page.goto(screen.path);
        await screen.ready(page);
        await check(page, screen.name, vp.name, theme);
      }

      // Webhook detail, with an expanded attempt list.
      await page.goto(WEBHOOKS);
      await page
        .getByRole('link', { name: /hooks\.acme\.dev/ })
        .locator('visible=true')
        .click();
      await page
        .getByRole('button', { name: '2 attempts for incident.resolved' })
        .locator('visible=true')
        .click();
      await expect(
        page.getByRole('list', { name: 'Attempts for incident.resolved' }).locator('visible=true'),
      ).toBeVisible();
      await check(page, 'webhook-detail', vp.name, theme);

      // Dialogs.
      await page.goto(MEMBERS);
      await page.getByRole('button', { name: 'Invite people' }).click();
      await page.getByRole('dialog').getByLabel('Emails').fill('a@acme.dev');
      await page.getByRole('dialog').getByLabel('Emails').press('Enter');
      await check(page, 'invite-dialog', vp.name, theme);

      await page.goto(WEBHOOKS);
      await page.getByRole('button', { name: 'New webhook' }).click();
      await check(page, 'webhook-create-dialog', vp.name, theme);
      await page.getByRole('dialog').getByLabel('URL').fill('https://hooks.example.com/x');
      await page.getByRole('dialog').getByRole('button', { name: 'Create webhook' }).click();
      await expect(
        page.getByRole('dialog').getByLabel('Signing secret', { exact: true }),
      ).toBeVisible();
      await check(page, 'webhook-secret-dialog', vp.name, theme);

      await page.goto('/me?tab=security');
      await page.getByRole('button', { name: 'Set up two-factor' }).click();
      await expect(page.getByRole('dialog').getByLabel('Authentication code')).toBeVisible();
      await check(page, 'two-factor-dialog', vp.name, theme);
      await page.getByRole('dialog').getByLabel('Authentication code').fill('123456');
      await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click();
      await expect(page.getByRole('list', { name: 'Recovery codes' })).toBeVisible();
      await check(page, 'recovery-codes-dialog', vp.name, theme);
    });
  }
}

test('delete dialog and saga pass axe', async ({ page }) => {
  test.setTimeout(120_000);
  await setThemeBeforeLoad(page, 'dark');
  await login(page, 'meera@acme.dev');
  await page.goto('/orgs/new');
  await page.getByLabel('Name').fill('Axe Co');
  await page.getByRole('button', { name: 'Create organization' }).click();
  await expect(page).toHaveURL(/\/incidents$/);
  await page.getByRole('link', { name: 'Settings' }).first().click();
  await page.getByRole('button', { name: 'Delete organization' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/to confirm/).fill('axe-co');
  await check(page, 'delete-org-dialog', '1400', 'dark');
  await dialog.getByRole('button', { name: 'Delete organization' }).click();
  await expect(dialog.getByRole('list', { name: 'Deletion steps' })).toBeVisible();
  await check(page, 'delete-org-saga', '1400', 'dark');
});
