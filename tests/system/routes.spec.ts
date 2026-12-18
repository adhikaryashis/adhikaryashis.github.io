/**
 * System crawl of every pre-rendered route, against the static export served
 * like GitHub Pages, at both base paths (projects system-root / system-subpath).
 *
 * The route list is read from the built sitemap.xml, which is generated from
 * `allRoutes()` (apps/web/src/lib/site-map.ts); tests/system/output verifies that
 * the sitemap and allRoutes() agree and that every route has an index.html.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import {
  test,
  expect,
  settle,
  skipLoader,
  HEAVY_3D_RE,
  is3DRoute,
  LATE_WARNING_DWELL_MS,
} from '../support/site-test.ts';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');
const SUBPATH = '/interior-design-website';

function routesFromSitemap(): string[] {
  const candidates = ['apps/web/out/sitemap.xml', 'apps/web/out-subpath/sitemap.xml'];
  const file = candidates.map((c) => path.join(repoRoot, c)).find((c) => existsSync(c));
  if (!file)
    throw new Error('No built sitemap.xml found — run `npm run build` (and build:subpath) first.');
  const xml = readFileSync(file, 'utf8');
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => {
    const pathname = new URL(match[1] ?? '').pathname;
    return pathname.startsWith(`${SUBPATH}/`) ? pathname.slice(SUBPATH.length) : pathname;
  });
}

const ROUTES = routesFromSitemap();

test('sitemap lists the core routes', () => {
  for (const required of ['/', '/projects/', '/materials/', '/gallery/', '/studio/', '/contact/']) {
    expect(ROUTES, `sitemap should contain ${required}`).toContain(required);
  }
  expect(ROUTES.some((route) => /^\/gallery\/[^/]+\/$/.test(route))).toBe(true);
});

/** Resolved-URL cache shared by the tests of one worker. */
const checked = new Map<string, number>();

for (const routePath of ROUTES) {
  test(`route ${routePath}`, async ({ page, route, basePath, baseURL, request, consoleIssues }) => {
    await skipLoader(page);
    await page.addInitScript(() => {
      const store: string[] = [];
      (window as unknown as { __cspViolations: string[] }).__cspViolations = store;
      document.addEventListener('securitypolicyviolation', (event) => {
        store.push(`${event.violatedDirective} blocked ${event.blockedURI || '(inline)'}`);
      });
    });

    const origin = new URL(baseURL ?? '').origin;
    const thirdParty: string[] = [];
    const heavy: string[] = [];
    const failed: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (/^(data|blob):/.test(url)) return;
      if (new URL(url).origin !== origin) thirdParty.push(url);
      if (HEAVY_3D_RE.test(new URL(url).pathname)) heavy.push(url);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) failed.push(`${res.status()} ${res.url()}`);
    });

    const response = await page.goto(route(routePath));
    expect(response?.status(), 'HTTP status').toBe(200);
    await settle(page);

    // ── Metadata ──────────────────────────────────────────────────────────
    const title = await page.title();
    const meta = await page.evaluate(() => {
      const attr = (selector: string, name: string) =>
        document.querySelector(selector)?.getAttribute(name) ?? null;
      return {
        canonical: attr('link[rel="canonical"]', 'href'),
        ogUrl: attr('meta[property="og:url"]', 'content'),
        ogTitle: attr('meta[property="og:title"]', 'content'),
        ogImage: attr('meta[property="og:image"]', 'content'),
        description: attr('meta[name="description"]', 'content'),
        h1: document.querySelectorAll('h1').length,
        lang: document.documentElement.lang,
      };
    });
    expect.soft(title.trim().length, 'document title').toBeGreaterThan(5);
    expect.soft(title).not.toMatch(/undefined|null/);
    expect.soft(meta.description?.length ?? 0, 'meta description').toBeGreaterThan(30);
    expect.soft(meta.h1, 'exactly one <h1>').toBe(1);
    expect.soft(meta.lang).toBe('en');

    expect.soft(meta.canonical, 'canonical').toMatch(/^https?:\/\//);
    expect
      .soft(new URL(meta.canonical ?? '').pathname, 'canonical path is base-path-correct')
      .toBe(`${basePath}${routePath}`);
    expect.soft(meta.ogUrl, 'og:url equals canonical').toBe(meta.canonical);
    expect.soft(meta.ogTitle, 'og:title').toBeTruthy();
    expect
      .soft(
        title.startsWith(meta.ogTitle ?? '\u0000') || routePath === '/',
        'title starts with og:title',
      )
      .toBe(true);
    expect.soft(meta.ogImage, 'og:image absolute').toMatch(/^https?:\/\//);
    const ogImagePath = new URL(meta.ogImage ?? '').pathname;
    expect.soft(ogImagePath.startsWith(`${basePath}/`), 'og:image under base path').toBe(true);

    // ── Every emitted same-origin URL resolves and carries the base path ───
    const urls = await page.evaluate(() => {
      const out = new Set<string>();
      const add = (value: string | null | undefined) => {
        if (value) out.add(new URL(value, document.baseURI).href);
      };
      const addSrcset = (value: string | null) =>
        value?.split(',').forEach((part) => add(part.trim().split(/\s+/)[0]));
      document.querySelectorAll('img').forEach((el) => {
        add(el.getAttribute('src'));
        addSrcset(el.getAttribute('srcset'));
      });
      document.querySelectorAll('source').forEach((el) => {
        add(el.getAttribute('src'));
        addSrcset(el.getAttribute('srcset'));
      });
      document.querySelectorAll('script[src]').forEach((el) => add(el.getAttribute('src')));
      document.querySelectorAll('link[href]').forEach((el) => {
        const rel = el.getAttribute('rel') ?? '';
        if (/canonical|alternate|dns-prefetch|preconnect/.test(rel)) return;
        add(el.getAttribute('href'));
      });
      document.querySelectorAll('a[href]').forEach((el) => {
        const href = el.getAttribute('href') ?? '';
        if (/^(mailto|tel|javascript):|^#/.test(href)) return;
        add(href);
      });
      return [...out];
    });
    urls.push(new URL(ogImagePath, origin).href);

    const broken: string[] = [];
    const offBase: string[] = [];
    for (const href of urls) {
      const url = new URL(href);
      if (url.origin !== origin) {
        // Outbound links are fine (e.g. the site credit); only <a> can be off-origin.
        continue;
      }
      if (basePath && !url.pathname.startsWith(`${basePath}/`)) offBase.push(url.pathname);
      url.hash = '';
      const key = url.href;
      let status = checked.get(key);
      if (status === undefined) {
        status = (await request.get(key, { maxRedirects: 0 })).status();
        checked.set(key, status);
      }
      if (status >= 400) broken.push(`${status} ${url.pathname}${url.search}`);
    }
    expect.soft(offBase, 'same-origin URLs missing the base path').toEqual([]);
    expect.soft(broken, 'unresolvable same-origin URLs').toEqual([]);

    // ── Security, privacy and weight ──────────────────────────────────────
    const csp = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect.soft(csp, 'securitypolicyviolation events').toEqual([]);
    expect.soft(thirdParty, 'third-party requests').toEqual([]);
    expect.soft(failed, 'failed responses during page load').toEqual([]);
    if (!is3DRoute(routePath)) expect.soft(heavy, '3D payloads on a non-3D route').toEqual([]);
    expect.soft(await page.locator('meta[http-equiv="Content-Security-Policy"]').count()).toBe(1);

    // Stay on the page long enough for late console warnings (unused preloads, idle work).
    await page.waitForTimeout(LATE_WARNING_DWELL_MS);

    // Independent checks are soft so one failure does not hide the others;
    // consoleIssues is asserted by the auto fixture at teardown.
    void consoleIssues;
  });
}
