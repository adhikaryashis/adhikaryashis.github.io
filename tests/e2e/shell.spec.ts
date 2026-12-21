/**
 * Site shell behaviour: mobile menu, theme, reduced motion, first-visit loader.
 * Runs in every browser project.
 */
import { test, expect, settle, skipLoader } from '../support/site-test.ts';

test.describe('mobile menu', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('@critical opens as a modal, traps focus, closes with Escape and returns focus', async ({
    page,
    browserName,
  }) => {
    await skipLoader(page);
    await page.goto('/services/');
    await settle(page);
    const trigger = page.getByRole('button', { name: 'Menu', exact: true });
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await trigger.click();

    const dialog = page.getByRole('dialog', { name: 'Site menu' });
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByRole('link', { name: /Services/ })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // Focus stays inside the modal while tabbing (native <dialog> top layer + inert page).
    if (browserName !== 'webkit') {
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('Tab');
        const inside = await page.evaluate(
          () =>
            document.activeElement === document.body ||
            !!document.activeElement?.closest('#site-menu'),
        );
        expect(inside, `focus escaped the menu after ${i + 1} Tab presses`).toBe(true);
      }
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toBeFocused();

    // Close button and navigation also close it.
    await trigger.click();
    await dialog.getByRole('button', { name: 'Close menu' }).click();
    await expect(dialog).toBeHidden();
    await trigger.click();
    await dialog.getByRole('link', { name: /Projects/ }).click();
    await expect(page).toHaveURL(/\/projects\/$/);
    await expect(dialog).toBeHidden();
  });
});

test('@critical theme choice applies and persists across reloads', async ({ page }) => {
  await skipLoader(page);
  await page.goto('/');
  await settle(page);
  const html = page.locator('html');
  const group = page.getByRole('group', { name: 'Colour theme' }).filter({ visible: true }).first();
  test.skip(
    !(await group.isVisible()),
    'Header theme switch is hidden at this viewport (it lives in the menu).',
  );

  await group.getByRole('radio', { name: 'Dark' }).check({ force: true });
  await expect(html).toHaveAttribute('data-theme', 'graphite');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'graphite');
  await expect(
    page
      .getByRole('group', { name: 'Colour theme' })
      .filter({ visible: true })
      .first()
      .getByRole('radio', { name: 'Dark' }),
  ).toBeChecked();

  await page
    .getByRole('group', { name: 'Colour theme' })
    .filter({ visible: true })
    .first()
    .getByRole('radio', { name: 'Light' })
    .check({ force: true });
  await expect(html).toHaveAttribute('data-theme', 'stone');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'stone');
  // Before hydration the server-rendered switch still shows System as chosen.
  await expect(
    page
      .getByRole('group', { name: 'Colour theme' })
      .filter({ visible: true })
      .first()
      .getByRole('radio', { name: 'Light' }),
  ).toBeChecked();

  await page
    .getByRole('group', { name: 'Colour theme' })
    .filter({ visible: true })
    .first()
    .getByRole('radio', { name: 'System' })
    .check({ force: true });
  await expect(html).not.toHaveAttribute('data-theme', /.+/);
  expect(await page.evaluate(() => localStorage.getItem('studio-theme'))).toBeNull();
});

test.describe('first-visit loader', () => {
  test('@critical shows once per session: is-loading → is-loaded, then never again', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      // Init scripts can run before <html> exists: observe the whole document.
      const seen: string[] = [];
      (window as unknown as { __loader: string[] }).__loader = seen;
      const record = () => {
        const root = document.documentElement;
        if (!root) return;
        for (const name of ['is-loading', 'is-loaded']) {
          if (root.classList.contains(name) && seen.at(-1) !== name) seen.push(name);
        }
      };
      record();
      new MutationObserver(record).observe(document, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true,
        subtree: true,
      });
    });

    await page.goto('/');
    await page.waitForFunction(
      () => document.documentElement.classList.contains('is-loaded'),
      null,
      {
        timeout: 8000,
      },
    );
    const first = await page.evaluate(() => (window as unknown as { __loader: string[] }).__loader);
    expect(first).toEqual(['is-loading', 'is-loaded']);
    expect(await page.evaluate(() => sessionStorage.getItem('studio-loaded'))).toBe('1');
    await expect(page.locator('[data-site-loader]')).toBeHidden();

    // A full page load in the same session: no loader.
    await page.goto('/about/');
    await page.waitForLoadState('load');
    const second = await page.evaluate(
      () => (window as unknown as { __loader: string[] }).__loader,
    );
    expect(second).toEqual([]);
    await expect(page.locator('html')).not.toHaveClass(/is-loading/);
  });

  test('loader is skipped entirely without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.locator('html')).not.toHaveClass(/is-loading/);
    await expect(page.locator('[data-site-loader]')).toBeHidden();
    await expect(page.locator('h1')).toBeVisible();
    await context.close();
  });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('@critical content is visible and the loader does not animate', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(
      () =>
        document.documentElement.classList.contains('is-loading') ||
        document.documentElement.classList.contains('is-loaded'),
    );
    const animations = await page
      .locator('[data-site-loader] rect, [data-site-loader] path')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
    expect(animations.length).toBeGreaterThan(0);
    for (const name of animations) expect(name).toBe('none');

    await settle(page);
    await expect(page.locator('h1')).toBeVisible();
    const hidden = await page
      .locator('[data-reveal]')
      .evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity !== '1').length);
    expect(hidden, 'reveal elements hidden under reduced motion').toBe(0);
  });
});
