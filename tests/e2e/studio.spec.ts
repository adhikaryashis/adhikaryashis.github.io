/**
 * Custom Studio (/studio/). The 3D-dependent journey runs in desktop Chromium
 * only; the WebGL-unavailable fallback runs in every browser.
 */
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

const PLAN_ITEM = '[role="button"][aria-label*="m from the left"]';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
  // Start from an empty, deterministic design (autosave is per browser).
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-studio-reset')) {
      for (const key of Object.keys(localStorage))
        if (key.startsWith('studio-') && key !== 'studio-theme') localStorage.removeItem(key);
      sessionStorage.setItem('e2e-studio-reset', '1');
    }
  });
});

test('@critical add, plan view, keyboard nudge, undo, send with enquiry', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'e2e-chromium', '3D journey runs in desktop Chromium only.');
  await page.goto('/studio/');
  await settle(page);
  const toolbar = page.getByRole('toolbar', { name: 'Studio tools' });
  await expect(toolbar).toBeVisible({ timeout: 20_000 });

  // Plan view toggle.
  const planToggle = toolbar
    .getByRole('group', { name: 'View' })
    .getByRole('button', { name: 'Plan' });
  await planToggle.click();
  await expect(planToggle).toHaveAttribute('aria-pressed', 'true');
  const items = page.locator(PLAN_ITEM);
  const before = await items.count();

  // Add a piece from the catalogue.
  const catalogue = page.getByRole('complementary', { name: 'Add furniture' });
  const addButton = catalogue.getByRole('button').first();
  const pieceLabel = ((await addButton.locator('span span').first().textContent()) ?? '').trim();
  expect(pieceLabel.length).toBeGreaterThan(0);
  await addButton.click();
  await expect(items).toHaveCount(before + 1);

  // Keyboard: focus the new piece, ArrowRight moves it (its label changes).
  const added = page.locator(`${PLAN_ITEM}[aria-label^="${pieceLabel},"]`).last();
  await added.focus();
  const focused = page.locator(':focus');
  const original = (await focused.getAttribute('aria-label')) ?? '';
  expect(original.startsWith(`${pieceLabel},`)).toBe(true);
  await page.keyboard.press('ArrowRight');
  await expect(focused).not.toHaveAttribute('aria-label', original);
  const moved = (await focused.getAttribute('aria-label')) ?? '';
  expect(moved).toMatch(/m from the left/);

  // Ctrl+Z undoes the nudge.
  await page.keyboard.press('Control+z');
  await expect(page.locator(`${PLAN_ITEM}[aria-label="${original}"]`)).toHaveCount(1);

  // Share → send with an enquiry → contact page with the design attached.
  await page.getByRole('tab', { name: 'Share' }).click();
  await page.getByRole('link', { name: 'Send this design with an enquiry' }).click();
  await expect(page).toHaveURL(/\/contact\/\?from=studio$/);
  await expect(page.getByText(/Your Custom Studio design is attached/)).toBeVisible();
  const description = page.getByLabel('Tell us about the space and what you hope to change');
  await expect(description).not.toHaveValue('');
  expect(await description.inputValue()).toContain(pieceLabel);
});

test('@critical on a phone the studio opens on the plan until 3D is asked for', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'e2e-mobile-chrome', 'Phone behaviour.');
  await page.goto('/studio/');
  await settle(page);
  const view = page.getByRole('group', { name: 'View' });
  await expect(view.getByRole('button', { name: 'Plan' })).toHaveAttribute('aria-pressed', 'true', {
    timeout: 20_000,
  });
  const offer = page.getByRole('button', { name: 'View in 3D' });
  await expect(page.locator('canvas')).toHaveCount(0);
  await offer.click();
  await expect(view.getByRole('button', { name: '3D' })).toHaveAttribute('aria-pressed', 'true');
  await expect(offer).toHaveCount(0);
});

test('@critical without WebGL the studio falls back to the plan view', async ({ page }) => {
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
  await page.goto('/studio/');
  await settle(page);
  await expect(
    page.getByText(/3D isn.t available in this browser, so you.re editing the floor plan/),
  ).toBeVisible({
    timeout: 20_000,
  });
  const view = page.getByRole('group', { name: 'View' });
  await expect(view.getByRole('button', { name: '3D' })).toBeDisabled();
  await expect(view.getByRole('button', { name: 'Plan' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: /^Floor plan with/ })).toBeVisible();
});
