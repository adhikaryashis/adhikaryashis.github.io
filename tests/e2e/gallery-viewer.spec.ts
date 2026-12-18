/**
 * Gallery 3D viewer on /gallery/<id>/ (features/gallery/viewer).
 *
 * The E2E build resolves `@published-environments` to tests/support/published.e2e.json,
 * which publishes living-pavilion only, at <base>/environments/living-pavilion/1.0.0/*.glb.
 * Those files are NOT in out-e2e: the tests fulfil them from the fixture GLBs,
 * so nothing is ever copied into public/.
 *
 * WebGL journeys run in desktop Chromium; the no-WebGL path runs everywhere.
 */
import path from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

const GLB_DIR = path.resolve(import.meta.dirname, '../support/fixtures/glb');
const PUBLISHED_GLB = '**/environments/living-pavilion/1.0.0/*.glb';

async function serveGlb(page: Page, fixture: 'valid-room.glb' | 'corrupt.glb'): Promise<string[]> {
  const served: string[] = [];
  await page.route(PUBLISHED_GLB, async (route) => {
    served.push(route.request().url());
    await route.fulfill({ path: path.join(GLB_DIR, fixture), contentType: 'model/gltf-binary' });
  });
  return served;
}

/** Records every .glb request and every JS chunk requested, with a phase marker. */
function watch(page: Page) {
  const log = {
    phase: 'before' as 'before' | 'after',
    glb: [] as string[],
    js: { before: new Set<string>(), after: new Set<string>() },
  };
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/\.glb$/i.test(url.pathname)) log.glb.push(url.pathname);
    if (/\.js$/i.test(url.pathname)) log.js[log.phase].add(url.pathname);
  });
  return log;
}

function chromiumOnly(projectName: string) {
  test.skip(projectName !== 'e2e-chromium', 'WebGL viewer journeys run in desktop Chromium only.');
}

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

test('@critical living-pavilion: Load 3D fetches the published model on intent only', async ({
  page,
}, testInfo) => {
  chromiumOnly(testInfo.project.name);
  const served = await serveGlb(page, 'valid-room.glb');
  const log = watch(page);
  await page.goto('/gallery/living-pavilion/');
  await settle(page);

  const load = page.getByRole('button', { name: 'Load 3D' });
  await expect(load).toBeVisible();
  expect(log.glb, 'no GLB before intent').toEqual([]);

  log.phase = 'after';
  await load.click();
  await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible({ timeout: 30_000 });

  expect(served.length, 'published GLB requested').toBeGreaterThan(0);
  expect(log.glb.every((p) => p.startsWith('/environments/living-pavilion/1.0.0/'))).toBe(true);
  const lazy = [...log.js.after].filter((chunk) => !log.js.before.has(chunk));
  expect(lazy.length, 'the 3D chunk loads only after "Load 3D"').toBeGreaterThan(0);

  await expect(page.getByText(/Published 3D model/).first()).toBeVisible();
  // R3F applies role/aria-label to the Canvas wrapper element.
  await expect(
    page.getByRole('img', { name: /^Interactive 3D view of the Living Pavilion/ }),
  ).toBeVisible();
  for (const name of ['Reset view', 'Full screen', 'Close 3D']) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }
  await expect(page.getByRole('slider', { name: 'Separate the layers' })).toBeVisible();
});

test('@critical living-pavilion: panel controls respond and are announced', async ({
  page,
}, testInfo) => {
  chromiumOnly(testInfo.project.name);
  await serveGlb(page, 'valid-room.glb');
  await page.goto('/gallery/living-pavilion/');
  await settle(page);
  await page.getByRole('button', { name: 'Load 3D' }).click();
  await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible({ timeout: 30_000 });

  // Light presets: radios in the "Time of day" group.
  const light = page.getByRole('radiogroup', { name: 'Time of day' }).getByRole('radio');
  expect(await light.count()).toBeGreaterThan(1);
  await light.nth(1).click();
  await expect(light.nth(1)).toHaveAttribute('aria-checked', 'true');

  // Views: pressed state moves.
  const views = page
    .locator('fieldset')
    .filter({ has: page.getByText('Views', { exact: true }) })
    .getByRole('button');
  if ((await views.count()) > 1) {
    await views.nth(1).click();
    await expect(views.nth(1)).toHaveAttribute('aria-pressed', 'true');
  }

  // Anatomy slider is keyboard operable.
  const slider = page.getByRole('slider', { name: 'Separate the layers' });
  const before = await slider.inputValue();
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).not.toHaveValue(before);

  // Announcements go to the polite live region.
  const live = page.locator('[aria-live="polite"]');
  const poi = page
    .locator('fieldset')
    .filter({ has: page.getByText('Points of interest', { exact: true }) })
    .getByRole('button');
  if ((await poi.count()) > 0) {
    await poi.first().click();
    await expect(live.filter({ hasText: /\S/ }).first()).toBeAttached();
  }
});

test('@critical dining-gallery: real-time preview, no GLB at all', async ({ page }, testInfo) => {
  chromiumOnly(testInfo.project.name);
  const log = watch(page);
  await page.goto('/gallery/dining-gallery/');
  await settle(page);
  log.phase = 'after';
  await page.getByRole('button', { name: 'Load 3D' }).click();
  await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Real-time preview/).first()).toBeVisible();
  expect(log.glb).toEqual([]);
});

test('@critical a corrupt model shows an alert with Try again', async ({
  page,
  consoleIssues,
}, testInfo) => {
  chromiumOnly(testInfo.project.name);
  await serveGlb(page, 'corrupt.glb');
  await page.goto('/gallery/living-pavilion/');
  await settle(page);
  await page.getByRole('button', { name: 'Load 3D' }).click();
  const alert = page
    .getByRole('alert')
    .filter({ has: page.getByRole('button', { name: 'Try again' }) });
  await expect(alert).toBeVisible({ timeout: 30_000 });
  // The loader's own parse failure may be logged as an error; that is the scenario under test.
  for (let i = consoleIssues.length - 1; i >= 0; i--) {
    if (/glb|gltf|parse|loader|json|unexpected/i.test(consoleIssues[i] ?? ''))
      consoleIssues.splice(i, 1);
  }
});

test('@critical without WebGL the viewer says WebGL 2 is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...rest: unknown[]
    ) {
      if (/webgl/i.test(type)) return null;
      return (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  const log = watch(page);
  await page.goto('/gallery/living-pavilion/');
  await settle(page);
  const load = page.getByRole('button', { name: 'Load 3D' });
  if (await load.isVisible()) await load.click();
  await expect(page.getByRole('alert').filter({ hasText: /WebGL 2 is unavailable/ })).toBeVisible({
    timeout: 15_000,
  });
  expect(log.glb).toEqual([]);
});

test('@critical Close 3D returns to the poster and the Load 3D button', async ({
  page,
}, testInfo) => {
  chromiumOnly(testInfo.project.name);
  await serveGlb(page, 'valid-room.glb');
  await page.goto('/gallery/living-pavilion/');
  await settle(page);
  await page.getByRole('button', { name: 'Load 3D' }).click();
  await page.getByRole('button', { name: 'Close 3D' }).click({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Load 3D' })).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);
});
