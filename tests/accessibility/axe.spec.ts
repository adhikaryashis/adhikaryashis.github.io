/**
 * axe-core (WCAG 2.2 A/AA) on every route in light AND dark theme, plus the
 * interactive states that only exist after interaction. Runs on the E2E build.
 * Reduced motion is emulated so contrast is measured on final, settled styles.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { test, expect, settle, skipLoader, presetTheme } from '../support/site-test.ts';

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const THEMES = ['light', 'dark'] as const;

const sitemap = path.resolve(import.meta.dirname, '../../apps/web/out-e2e/sitemap.xml');
const ROUTES = existsSync(sitemap)
  ? [...readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (m) => new URL(m[1] ?? '').pathname,
    )
  : [];

test.use({ reducedMotion: 'reduce' });

async function audit(page: Page, label: string, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const summary = violations.map(
    (v) =>
      `${v.id} (${v.impact}) ×${v.nodes.length}: ${v.help}\n${v.nodes
        .slice(0, 4)
        .map((n) => `    ${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`)
        .join('\n')}`,
  );
  expect(summary, `axe violations: ${label}`).toEqual([]);
}

async function open(page: Page, theme: (typeof THEMES)[number], url: string) {
  await skipLoader(page);
  await presetTheme(page, theme);
  await page.goto(url);
  await settle(page);
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    theme === 'light' ? 'stone' : 'graphite',
  );
}

test('route list is available (run npm run build:e2e first)', () => {
  expect(ROUTES.length).toBeGreaterThan(10);
});

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    for (const route of [...ROUTES, '/this-page-does-not-exist/']) {
      test(`page ${route}`, async ({ page }) => {
        await open(page, theme, route);
        await audit(page, `${route} (${theme})`);
      });
    }

    test('state: mobile menu open', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, theme, '/');
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Site menu' })).toBeVisible();
      await audit(page, `mobile menu (${theme})`);
    });

    test('state: contact form with errors', async ({ page }) => {
      await open(page, theme, '/contact/');
      await page.getByRole('button', { name: 'Prepare enquiry' }).click();
      await expect(page.getByRole('alert').filter({ hasText: /to fix/ })).toBeVisible();
      await audit(page, `contact errors (${theme})`);
    });

    test('state: contact enquiry ready', async ({ page }) => {
      await open(page, theme, '/contact/');
      await page.getByLabel('Name', { exact: true }).fill('Test Visitor');
      await page.getByLabel('Email', { exact: true }).fill('visitor@example.test');
      await page.getByLabel('Property type').selectOption('Apartment');
      await page.getByLabel('Project type').selectOption('Renovation');
      await page
        .getByLabel('Tell us about the space and what you hope to change')
        .fill('A two-bedroom apartment that needs better storage and warmer lighting.');
      await page.getByRole('button', { name: 'Prepare enquiry' }).click();
      await expect(page.getByRole('heading', { name: 'Your enquiry is ready' })).toBeVisible();
      await audit(page, `contact ready (${theme})`);
    });

    for (const tab of ['Room', 'Share'] as const) {
      test(`state: studio ${tab} tab`, async ({ page }) => {
        await open(page, theme, '/studio/');
        await expect(page.getByRole('toolbar', { name: 'Studio tools' })).toBeVisible({
          timeout: 20_000,
        });
        await page.getByRole('tab', { name: tab }).click();
        await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
        await audit(page, `studio ${tab} tab (${theme})`);
      });
    }

    test('state: studio plan view with a selected piece', async ({ page }) => {
      await open(page, theme, '/studio/');
      const toolbar = page.getByRole('toolbar', { name: 'Studio tools' });
      await expect(toolbar).toBeVisible({ timeout: 20_000 });
      await toolbar.getByRole('button', { name: 'Plan' }).click();
      await page
        .getByRole('complementary', { name: 'Add furniture' })
        .getByRole('button')
        .first()
        .click();
      await audit(page, `studio plan + selected (${theme})`);
    });

    test('state: gallery 3D viewer ready', async ({ page }) => {
      // E2E builds publish living-pavilion via tests/support/published.e2e.json; the GLB is
      // fulfilled from the fixture (it is never copied into the export).
      await page.route('**/environments/living-pavilion/1.0.0/*.glb', (route) =>
        route.fulfill({
          path: path.resolve(import.meta.dirname, '../support/fixtures/glb/valid-room.glb'),
          contentType: 'model/gltf-binary',
        }),
      );
      await open(page, theme, '/gallery/living-pavilion/');
      await page.getByRole('button', { name: 'Load 3D' }).click();
      await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible({ timeout: 30_000 });
      await audit(page, `gallery viewer ready (${theme})`);
    });

    test.describe('with motion', () => {
      test.use({ reducedMotion: 'no-preference' });

      test('state: home after hero 3D, split headline and Blueprint stage settle', async ({
        page,
      }) => {
        await open(page, theme, '/');
        await page.waitForTimeout(5000); // load + idle gate for 3D, Lenis and SplitText
        await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(
          'Spaces, considered from structure to surface.',
        );
        await page
          .getByRole('img', { name: /^Floor plan of a living room/ })
          .scrollIntoViewIfNeeded();
        await page.waitForTimeout(1000);
        await audit(page, `home with motion (${theme})`);
      });
    });

    test('state: project lightbox open', async ({ page }) => {
      await open(page, theme, '/projects/courtyard-residence/');
      const trigger = page.getByRole('button', { name: /^View larger:/ }).first();
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      await expect(page.getByRole('dialog', { name: 'Image viewer' })).toBeVisible();
      await audit(page, `project lightbox (${theme})`);
    });
  });
}
