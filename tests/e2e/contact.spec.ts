/**
 * Enquiry composer with the E2E brand fixture (studio@example.test).
 * Nothing is sent: the composer prepares a mailto: link and copyable text.
 */
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
  await page.goto('/contact/');
  await settle(page);
});

test('@critical invalid submit focuses the error summary and links to fields', async ({ page }) => {
  await page.getByRole('button', { name: 'Prepare enquiry' }).click();
  const summary = page.getByRole('alert').filter({ hasText: /things? to fix/ });
  await expect(summary).toBeVisible();
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('heading')).toHaveText('There are 5 things to fix');
  await expect(page.getByLabel('Name', { exact: true })).toHaveAttribute('aria-invalid', 'true');

  await summary.getByRole('link', { name: 'Enter your name.' }).click();
  await expect(page).toHaveURL(/#.+-name$/);
});

test('@critical valid enquiry produces a mailto link and copyable text', async ({
  page,
  context,
  browserName,
}) => {
  await page.getByLabel('Name', { exact: true }).fill('Test Visitor');
  await page.getByLabel('Email', { exact: true }).fill('visitor@example.test');
  await page.getByLabel('Property type').selectOption('Apartment');
  await page.getByLabel('Project type').selectOption('Renovation');
  await page
    .getByLabel('Tell us about the space and what you hope to change')
    .fill('A two-bedroom apartment that needs better storage and warmer lighting throughout.');
  await page.getByRole('button', { name: 'Prepare enquiry' }).click();

  const ready = page.getByRole('heading', { name: 'Your enquiry is ready' });
  await expect(ready).toBeVisible();
  await expect(ready).toBeFocused();
  await expect(page.getByText('Nothing has been sent yet')).toBeVisible();

  const mailto = page.getByRole('link', { name: 'Open in email app' });
  const href = (await mailto.getAttribute('href')) ?? '';
  expect(href.startsWith('mailto:studio@example.test?')).toBe(true);
  const params = new URLSearchParams(href.split('?')[1]);
  expect(params.get('subject')).toBeTruthy();
  expect(params.get('body')).toContain('Test Visitor');
  expect(params.get('body')).toContain('warmer lighting');
  expect(href.length).toBeLessThanOrEqual(1800);

  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: 'Copy enquiry' }).click();
    await expect(page.getByRole('button', { name: 'Enquiry copied' })).toBeVisible();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toContain('To: studio@example.test');
    expect(copied).toContain('warmer lighting');
  }
});
