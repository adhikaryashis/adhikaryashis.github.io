/**
 * Shared Playwright fixtures for every browser suite.
 *
 * - `basePath`: deployment base path of the build under test ('' or '/repo'),
 *   set per project in playwright.config.ts. Use `route()` to build URLs.
 * - `consoleIssues` (auto): records every console `error` / `warning` and every
 *   uncaught page error. The test fails at teardown if any were recorded: the
 *   owner's requirement is "no errors nor warnings". A test that deliberately
 *   provokes one may remove it from the array, with a comment saying why.
 */
import { test as base, expect, type Page } from '@playwright/test';

export interface SiteOptions {
  basePath: string;
  /** Fail tests on console errors/warnings (default). The a11y and visual
   *  projects turn it off: console cleanliness is asserted by system + E2E. */
  strictConsole: boolean;
}

/**
 * Console messages that come from the TEST ENVIRONMENT, not the site. Keep this
 * list minimal; every entry needs a reason.
 *  - Chromium's GPU driver performance notices: headless browsers render WebGL
 *    with SwiftShader (software), which reports pixel read-backs as "GPU stall".
 *    They are informational driver messages, not page console output.
 *  - Firefox on a machine without a GPU (the CI runner) warns when it cannot
 *    create a WebGL context; the site then shows its poster, which tests assert.
 *  - Firefox's notice about depth-texture filtering in the software/driver path.
 *  - "WebGL context was lost": three.js deliberately releases its context when a
 *    3D view unmounts on navigation, and Firefox reports that as a warning.
 */
const ENVIRONMENT_NOISE: RegExp[] = [
  /^\[\.WebGL-[0-9a-fx]+\]GL Driver Message \(OpenGL, Performance,/,
  /^\[JavaScript Warning: "Failed to create WebGL context/,
  /^\[JavaScript Warning: "WebGL context was lost\./,
  /^\[JavaScript Warning: "WebGL warning: drawArraysInstanced: Depth texture comparison/,
];

interface SiteFixtures {
  consoleIssues: string[];
  route: (pathname: string) => string;
}

export const test = base.extend<SiteFixtures & SiteOptions>({
  basePath: ['', { option: true }],
  strictConsole: [true, { option: true }],

  route: async ({ basePath }, use) => {
    await use((pathname: string) => `${basePath}${pathname.startsWith('/') ? '' : '/'}${pathname}`);
  },

  consoleIssues: [
    async ({ page, strictConsole }, use, testInfo) => {
      const issues: string[] = [];
      page.on('console', (message) => {
        const type = message.type();
        if (type !== 'error' && type !== 'warning') return;
        if (ENVIRONMENT_NOISE.some((re) => re.test(message.text()))) return;
        const where = message.location().url;
        issues.push(`[${type}] ${message.text()}${where ? ` (${where})` : ''}`);
      });
      page.on('pageerror', (error) => issues.push(`[pageerror] ${error.message}`));
      await use(issues);
      if (
        strictConsole &&
        testInfo.status === testInfo.expectedStatus &&
        testInfo.expectedStatus === 'passed'
      ) {
        expect(issues, 'console errors / warnings / page errors').toEqual([]);
      }
    },
    { auto: true },
  ],
});

export { expect };

/** Waits until the first-visit loader (if shown) has finished and the page is idle. */
export async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('load');
  await page.waitForFunction(
    () => !document.documentElement.classList.contains('is-loading'),
    null,
    {
      timeout: 10_000,
    },
  );
  await page.waitForLoadState('networkidle').catch(() => undefined);
}

/**
 * Chromium reports unused preloads ~3 s after the load event. Pages must stay
 * clean past that point, so console-strict crawls dwell this long after load.
 */
export const LATE_WARNING_DWELL_MS = 4_500;

/** Skips the first-visit loader for tests that are not about it. */
export async function skipLoader(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      window.sessionStorage.setItem('studio-loaded', '1');
    } catch {
      /* storage unavailable */
    }
  });
}

/** Persists a theme before the first script runs ('light' | 'dark'). */
export async function presetTheme(page: Page, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript((value) => {
    try {
      window.localStorage.setItem('studio-theme', value);
    } catch {
      /* storage unavailable */
    }
  }, theme);
}

/** URL path pattern of heavy 3D payloads that must not load on content pages. */
export const HEAVY_3D_RE = /\.(?:glb|gltf|hdr|exr|ktx2)(?:[?#]|$)/i;

/** Routes that are allowed to load 3D payloads (on intent / capable tier). */
export function is3DRoute(route: string): boolean {
  return route === '/' || route === '/studio/' || /^\/gallery\/[^/]+\/$/.test(route);
}
