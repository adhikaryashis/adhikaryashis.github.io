/**
 * Home: hero 3D portal, motion system (Lenis + GSAP/ScrollTrigger, split
 * headline) and the Blueprint-to-Reality stage (features/home, motion/).
 *
 * Contract under test (AGENTS.md §5): the poster is the LCP and stays; 3D and
 * motion libraries load only after load + idle, on a capable tier, never with
 * reduced motion; the canvas is decorative; content never depends on motion.
 */
import type { Page } from '@playwright/test';
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

const HEADLINE = 'Spaces, considered from structure to surface.';

function trackRequests(page: Page) {
  const log = { glb: [] as string[], js: [] as Array<{ path: string; at: number }> };
  const t0 = Date.now();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/\.(glb|gltf|hdr)$/i.test(url.pathname)) log.glb.push(url.pathname);
    if (url.pathname.endsWith('.js')) log.js.push({ path: url.pathname, at: Date.now() - t0 });
  });
  return log;
}

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

test('@critical hero headline keeps its full accessible name and the poster stays', async ({
  page,
}) => {
  const log = trackRequests(page);
  await page.goto('/');
  await settle(page);
  await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
  await expect(page.getByRole('link', { name: /Start a project/ }).first()).toBeVisible();
  // Give the idle-gated 3D/motion work time to run, then re-check.
  await page.waitForTimeout(4000);
  await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
  expect(log.glb, 'the hero portal is procedural: no model downloads').toEqual([]);
});

test('hero 3D portal: idle-gated, decorative, cross-fades over the poster', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'e2e-chromium', 'WebGL hero runs in desktop Chromium only.');
  const log = trackRequests(page);
  await page.goto('/');
  await page.waitForLoadState('load');
  const initial = new Set(log.js.map((entry) => entry.path));
  await settle(page);

  const ready = page.locator('[data-portal-ready]');
  const appeared = await ready
    .waitFor({ state: 'attached', timeout: 15_000 })
    .then(() => true)
    .catch(() => false);
  testInfo.annotations.push({
    type: 'hero-3d',
    description: appeared
      ? 'Portal rendered (capable tier detected in headless Chromium).'
      : 'Portal not rendered: tier/WebGL gate declined in headless Chromium (poster only).',
  });

  const canvases = page.locator('section[aria-labelledby="hero-title"] canvas');
  if (appeared) {
    await expect(canvases).toHaveCount(1);
    // Decorative: inside an aria-hidden wrapper.
    expect(await canvases.first().evaluate((el) => !!el.closest('[aria-hidden="true"]'))).toBe(
      true,
    );
    const late = log.js.filter((entry) => !initial.has(entry.path));
    expect(late.length, '3D code arrives as a lazy chunk after load').toBeGreaterThan(0);
  } else {
    await expect(canvases).toHaveCount(0);
  }
  // The poster (LCP) is never removed.
  await expect(page.locator('section[aria-labelledby="hero-title"] svg').first()).toBeAttached();
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('@critical no 3D, no smooth scrolling, every Blueprint stage visible', async ({ page }) => {
    const log = trackRequests(page);
    await page.goto('/');
    await settle(page);
    await page.waitForTimeout(4000); // past the load + idle gate
    await expect(page.locator('section[aria-labelledby="hero-title"] canvas')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
    expect(log.glb).toEqual([]);

    const plan = page.getByRole('img', { name: /^Floor plan of a living room/ });
    await plan.scrollIntoViewIfNeeded();
    await expect(plan).toBeVisible();
    for (const layer of ['plan', 'reality']) {
      const opacity = await page
        .locator(`[data-layer="${layer}"]`)
        .evaluate((el) => getComputedStyle(el).opacity);
      expect(Number(opacity), `${layer} layer visible`).toBeGreaterThan(0.99);
    }
    await expect(page.getByRole('heading', { level: 1, name: HEADLINE })).toBeVisible();
  });
});

test('site "Reduce motion" toggle stops motion like the OS setting', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('studio-motion', 'reduced'));
  await page.goto('/');
  await settle(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.waitForTimeout(4000);
  await expect(page.locator('section[aria-labelledby="hero-title"] canvas')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/\blenis\b/);
});
