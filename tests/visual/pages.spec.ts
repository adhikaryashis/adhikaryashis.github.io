/**
 * Visual regression. Baselines are produced ONLY inside the pinned Playwright
 * Docker image (npm run test:visual:docker / test:visual:update) so fonts and
 * rasterisation match CI. Review every diff before updating; never auto-accept.
 *
 * Determinism: loader skipped, reduced motion (no reveal transitions), CSS
 * animations disabled by the config, WebGL canvases masked.
 */
import type { Page } from '@playwright/test';
import { test, expect, settle, skipLoader, presetTheme } from '../support/site-test.ts';

const THEMES = ['light', 'dark'] as const;

const PAGES: Array<{ name: string; path: string }> = [
  { name: 'home', path: '/' },
  { name: 'services', path: '/services/' },
  { name: 'project-detail', path: '/projects/courtyard-residence/' },
  { name: 'gallery', path: '/gallery/' },
  { name: 'environment', path: '/gallery/living-pavilion/' },
  { name: 'contact', path: '/contact/' },
  { name: 'materials', path: '/materials/' },
];

test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  test.skip(
    !process.env.PLAYWRIGHT_VISUAL_DOCKER,
    'Visual tests run only in the pinned Docker image: npm run test:visual:docker',
  );
  await skipLoader(page);
});

async function prepare(page: Page, theme: (typeof THEMES)[number], path: string) {
  await presetTheme(page, theme);
  await page.goto(path);
  await settle(page);
  await page.evaluate(() => document.fonts.ready);
  // Lazy images: bring every image in, then return to the top.
  await page.evaluate(async () => {
    for (const img of Array.from(document.images)) img.loading = 'eager';
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete
          ? null
          : new Promise((resolve) => img.addEventListener('load', resolve, { once: true })),
      ),
    );
    window.scrollTo(0, 0);
  });
}

for (const theme of THEMES) {
  test.describe(`${theme}`, () => {
    for (const { name, path } of PAGES) {
      test(`${name} — desktop`, async ({ page }) => {
        await prepare(page, theme, path);
        await expect(page).toHaveScreenshot(`${name}-desktop-${theme}.png`, {
          fullPage: true,
          mask: [page.locator('canvas')],
        });
      });
    }

    test('header navigation', async ({ page }) => {
      await prepare(page, theme, '/about/');
      await expect(page.locator('header').first()).toHaveScreenshot(`header-${theme}.png`);
    });

    test('studio with canvas masked', async ({ page }) => {
      await prepare(page, theme, '/studio/');
      await expect(page.getByRole('toolbar', { name: 'Studio tools' })).toBeVisible({
        timeout: 20_000,
      });
      await expect(page.getByText('Building your room in 3D…')).toBeHidden({ timeout: 20_000 });
      await expect(page).toHaveScreenshot(`studio-desktop-${theme}.png`, {
        fullPage: true,
        mask: [page.locator('canvas')],
      });
    });

    test.describe('mobile 390px', () => {
      test.use({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      });

      for (const { name, path } of [
        { name: 'home', path: '/' },
        { name: 'project-detail', path: '/projects/courtyard-residence/' },
        { name: 'contact', path: '/contact/' },
        { name: 'materials', path: '/materials/' },
      ]) {
        test(`${name} — mobile`, async ({ page }) => {
          await prepare(page, theme, path);
          await expect(page).toHaveScreenshot(`${name}-mobile-${theme}.png`, {
            fullPage: true,
            mask: [page.locator('canvas')],
          });
        });
      }

      test('menu open — mobile', async ({ page }) => {
        await prepare(page, theme, '/');
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Site menu' })).toBeVisible();
        await expect(page).toHaveScreenshot(`menu-mobile-${theme}.png`);
      });

      test('studio — mobile', async ({ page }) => {
        await prepare(page, theme, '/studio/');
        await expect(page.getByRole('toolbar', { name: 'Studio tools' })).toBeVisible({
          timeout: 20_000,
        });
        await expect(page.getByText('Building your room in 3D…')).toBeHidden({ timeout: 20_000 });
        await expect(page).toHaveScreenshot(`studio-mobile-${theme}.png`, {
          fullPage: true,
          mask: [page.locator('canvas')],
        });
      });
    });
  });
}
