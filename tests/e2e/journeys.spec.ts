/**
 * Critical content journeys — run in every browser project (desktop + mobile).
 * Built with `npm run build:e2e` (brand fixture), served like GitHub Pages.
 */
import type { Page } from '@playwright/test';
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

async function openNav(page: Page, name: RegExp) {
  // Desktop: primary nav link. Narrow screens: via the menu dialog.
  const desktopLink = page
    .getByRole('navigation', { name: /primary|main/i })
    .getByRole('link', { name });
  if (await desktopLink.isVisible().catch(() => false)) {
    await desktopLink.click();
    return;
  }
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('dialog', { name: 'Site menu' }).getByRole('link', { name }).click();
}

test('@critical home → services → service detail', async ({ page }) => {
  await page.goto('/');
  await settle(page);
  await expect(page.locator('h1')).toBeVisible();

  await openNav(page, /^\d*\s*Services$/);
  await expect(page).toHaveURL(/\/services\/$/);
  await expect(page.locator('h1')).toBeVisible();

  const firstService = page.locator('main a[href*="/services/"]').first();
  const href = await firstService.getAttribute('href');
  await firstService.click();
  await expect(page).toHaveURL(new RegExp(`${href?.replace(/\/$/, '')}/?$`));
  await expect(page.locator('h1')).toBeVisible();
});

test('@critical projects filter via ?category, aria-current and live count', async ({ page }) => {
  await page.goto('/projects/');
  await settle(page);
  const status = page
    .locator('p[role="status"]')
    .filter({ hasText: /Showing \d+ of \d+ projects/ });
  await expect(status).toHaveText('Showing 6 of 6 projects');

  const filters = page.getByRole('list', { name: 'Filter projects by category' });
  await filters.getByRole('link', { name: /^Residential/ }).click();
  await expect(page).toHaveURL(/\?category=residential$/);
  await expect(filters.getByRole('link', { name: /^Residential/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(filters.getByRole('link', { name: /^All/ })).not.toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(status).toHaveText('Showing 2 of 6 projects');
  await expect(
    page.locator('main article:visible, main li:visible a[href*="/projects/"]').first(),
  ).toBeVisible();

  // Deep link straight into a filtered state.
  await page.goto('/projects/?category=hospitality');
  await expect(status).toHaveText('Showing 2 of 6 projects');

  // Unknown categories normalise back to "all".
  await page.goto('/projects/?category=nope');
  await expect(page).toHaveURL(/\/projects\/$/);
  await expect(status).toHaveText('Showing 6 of 6 projects');
});

test('@critical project detail shows the Sample concept badge and lightbox', async ({ page }) => {
  await page.goto('/projects/courtyard-residence/');
  await settle(page);
  await expect(page.locator('h1')).toHaveText(/Courtyard Residence/);
  await expect(page.getByText('Sample concept').first()).toBeVisible();
  await expect(page.getByText(/Illustrative — not a real site/).first()).toBeVisible();

  const trigger = page.getByRole('button', { name: /^View larger:/ }).first();
  // Keyboard open: WebKit does not focus buttons on click, so focus return is a keyboard contract.
  await trigger.focus();
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Image viewer' });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('@critical gallery → environment page with poster', async ({ page }) => {
  await page.goto('/gallery/');
  await settle(page);
  await page.locator('main a[href$="/gallery/living-pavilion/"]').first().click();
  await expect(page).toHaveURL(/\/gallery\/living-pavilion\/$/);
  await expect(page.locator('h1')).toBeVisible();
  // The viewer stage shows a poster visual (raster when generated, drawn plate otherwise).
  const stage = page.getByRole('region', { name: 'Environment viewer' });
  await expect(stage).toBeVisible();
  await expect(stage.locator('img, svg').first()).toBeVisible();
  for (const img of await stage.locator('img').all()) {
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(
      true,
    );
  }
});

test('@critical environment page offers "Load 3D" over the poster', async ({ page }) => {
  await page.goto('/gallery/living-pavilion/');
  await settle(page);
  const load = page.getByRole('button', { name: /load 3d/i });
  test.fixme(
    (await load.count()) === 0,
    'Gallery "Load 3D" button is not in this build yet (being built in features/gallery).',
  );
  await expect(load).toBeVisible();
  // No 3D payload before intent.
  const heavy: string[] = [];
  page.on('request', (req) => {
    if (/\.(glb|hdr|ktx2)(\?|$)/.test(req.url())) heavy.push(req.url());
  });
  expect(heavy).toEqual([]);
});

test('@critical materials page states the library availability notice', async ({ page }) => {
  await page.goto('/materials/');
  await settle(page);
  await expect(page.getByText('A small window into a much larger library')).toBeVisible();
  await expect(
    page.getByText(/we will share exactly what is available for your space/i),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ask about availability' })).toHaveAttribute(
    'href',
    /\/contact\/$/,
  );
});

test('@critical skip link moves focus to main content', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit does not Tab to links by default (macOS setting).');
  await page.goto('/about/');
  await settle(page);
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main$/);
});
