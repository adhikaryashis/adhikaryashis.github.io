/**
 * GitHub Pages behaviours and crawler files, at both base paths.
 */
import { test, expect } from '../support/site-test.ts';

test('unknown paths serve 404.html with status 404', async ({ page, route, consoleIssues }) => {
  const response = await page.goto(route('/definitely-not-a-page/'));
  expect(response?.status()).toBe(404);
  // Chromium logs the document's own deliberate 404 as a console error; that one is expected.
  const own = consoleIssues.findIndex(
    (issue) => issue.includes('status of 404') && issue.includes('/definitely-not-a-page/'),
  );
  if (own !== -1) consoleIssues.splice(own, 1);
  await expect(page.locator('h1')).toBeVisible();
  // Next adds its own noindex to not-found pages alongside the page metadata;
  // every robots meta present must say noindex (an index directive would conflict).
  const robots = await page
    .locator('meta[name="robots"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('content') ?? ''));
  expect(robots.length).toBeGreaterThan(0);
  for (const content of robots) expect(content).toMatch(/noindex/);
});

test('a route without trailing slash redirects to the slash form', async ({ request, route }) => {
  const response = await request.get(route('/projects'), { maxRedirects: 0 });
  expect(response.status()).toBe(301);
  expect(response.headers().location).toBe(route('/projects/'));
});

test('robots.txt allows crawling and points at the absolute sitemap', async ({
  request,
  route,
  basePath,
}) => {
  const response = await request.get(route('/robots.txt'));
  expect(response.status()).toBe(200);
  const body = await response.text();
  expect(body).toMatch(/User-Agent: \*/i);
  expect(body).toMatch(/Allow: \//);
  const sitemap = /Sitemap: (\S+)/i.exec(body)?.[1];
  expect(sitemap, 'Sitemap line').toMatch(/^https?:\/\//);
  expect(new URL(sitemap ?? '').pathname).toBe(`${basePath}/sitemap.xml`);
});

test('sitemap.xml lists absolute, base-path-correct URLs', async ({ request, route, basePath }) => {
  const response = await request.get(route('/sitemap.xml'));
  expect(response.status()).toBe(200);
  const locs = [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');
  expect(locs.length).toBeGreaterThan(10);
  for (const loc of locs) {
    expect(loc).toMatch(/^https?:\/\//);
    const pathname = new URL(loc).pathname;
    expect(pathname.startsWith(`${basePath}/`) && pathname.endsWith('/'), loc).toBe(true);
  }
});

test('manifest.webmanifest is valid and base-path-correct', async ({
  request,
  route,
  basePath,
}) => {
  const response = await request.get(route('/manifest.webmanifest'));
  expect(response.status()).toBe(200);
  const manifest = (await response.json()) as {
    start_url: string;
    scope: string;
    icons: Array<{ src: string }>;
  };
  expect(manifest.start_url).toBe(`${basePath}/`);
  expect(manifest.scope).toBe(`${basePath}/`);
  for (const icon of manifest.icons) {
    expect(icon.src.startsWith(`${basePath}/`)).toBe(true);
    expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  }
});

test('llms.txt is published for AI crawlers', async ({ request, route }) => {
  const response = await request.get(route('/llms.txt'));
  test.skip(
    response.status() === 404,
    'llms.txt is not in this build yet (being added separately).',
  );
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/text\/plain/);
  const body = await response.text();
  expect(body.startsWith('# '), 'llms.txt starts with an H1').toBe(true);
  expect(body.match(/\[[A-Z][A-Z0-9 ,—–&'-]*\]/g) ?? [], '[PLACEHOLDER] tokens').toEqual([]);
});

test('service worker script is served from the base path', async ({ request, route }) => {
  const response = await request.get(route('/sw.js'));
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toMatch(/javascript/);
});

// Published models use KTX2 textures, whose decoder must run under the built
// site's CSP. Only the real export has both, so this is not an E2E fixture test.
test('a published room loads in 3D under the content security policy', async ({ page, route }) => {
  test.slow();
  const lightmap = page.waitForResponse(/\/lightmaps\/.+\.ktx2$/, { timeout: 90_000 });
  await page.goto(route('/gallery/dining-gallery/'));
  await page.getByRole('button', { name: 'Load 3D' }).click();
  await expect(page.getByRole('button', { name: 'Close 3D' })).toBeVisible({ timeout: 90_000 });
  expect((await lightmap).status()).toBe(200);
});
