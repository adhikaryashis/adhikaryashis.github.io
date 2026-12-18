/**
 * Measured gzip weights for every route of a static export (AGENTS.md §5).
 *
 *   node tests/performance/route-weights.ts [--dir apps/web/out]
 *
 * Method (same as docs/testing/performance-results.md): gzip (Node zlib,
 * default level) of the files on disk.
 *   - Initial JS / CSS: every <script src> (excluding `noModule`) and stylesheet
 *     the page's HTML references — what loads before any idle or intent work.
 *   - Home deferred: JS the browser fetches after load + idle (hero 3D portal,
 *     GSAP/ScrollTrigger, Lenis), observed in Chromium for 10 s.
 *   - Gallery lazy: JS fetched after pressing "Load 3D" (GalleryScene + deps).
 * Lazy chunks are tagged by content: three (WebGLRenderer), gsap (ScrollTrigger),
 * lenis, gltf (GLTFLoader/KTX2Loader).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { chromium, type Page } from '@playwright/test';
import { startServer } from '../support/gh-pages-server.ts';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');
const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: 'apps/web/out' },
    port: { type: 'string', default: '4190' },
  },
});
const root = path.resolve(repoRoot, values.dir ?? 'apps/web/out');
const port = Number(values.port);
const origin = `http://127.0.0.1:${port}`;

const fileFor = (pathname: string) =>
  path.join(root, decodeURIComponent(pathname), pathname.endsWith('/') ? 'index.html' : '');
const gz = (pathname: string) => gzipSync(readFileSync(fileFor(pathname))).length;
const kb = (bytes: number) => (bytes / 1024).toFixed(1);
const sum = (paths: Iterable<string>) => [...paths].reduce((total, p) => total + gz(p), 0);

function tags(pathname: string): string {
  const text = readFileSync(fileFor(pathname), 'utf8');
  const found = [
    /WebGLRenderer|WebGLRenderTarget/.test(text) ? 'three' : null,
    /ScrollTrigger/.test(text) ? 'gsap' : null,
    /lenis/i.test(text) && /lerp/.test(text) ? 'lenis' : null,
    /GLTFLoader|KTX2Loader/.test(text) ? 'gltf' : null,
  ].filter(Boolean);
  return found.length ? found.join('+') : 'app';
}

function initialAssets(route: string) {
  const html = readFileSync(fileFor(route), 'utf8');
  const js = new Set<string>();
  const css = new Set<string>();
  for (const match of html.matchAll(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)>/g)) {
    const attrs = `${match[1] ?? ''} ${match[3] ?? ''}`;
    if (/\bnomodule\b/i.test(attrs)) continue;
    js.add(new URL(match[2] ?? '', origin).pathname);
  }
  for (const match of html.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) {
    css.add(new URL(match[1] ?? '', origin).pathname);
  }
  return { js, css, html: gz(route) };
}

async function lazyJs(page: Page, route: string, act: () => Promise<void>, initial: Set<string>) {
  const seen = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === origin && url.pathname.endsWith('.js')) seen.add(url.pathname);
  });
  await page.goto(`${origin}${route}`);
  await page.waitForLoadState('networkidle');
  await act();
  await page.waitForLoadState('networkidle');
  return [...seen].filter((p) => !initial.has(p));
}

const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
  (m) => new URL(m[1] ?? '').pathname,
);

const server = startServer({ dir: root, port, base: '' });
const browser = await chromium.launch();
try {
  console.log(`Static export: ${path.relative(repoRoot, root)} (gzip KB)\n`);
  console.log('| Route | HTML | Initial JS | CSS |\n|---|---|---|---|');
  const initialByRoute = new Map<string, Set<string>>();
  for (const route of routes) {
    const { js, css, html } = initialAssets(route);
    initialByRoute.set(route, js);
    console.log(`| ${route} | ${kb(html)} | ${kb(sum(js))} | ${kb(sum(css))} |`);
  }

  const context = await browser.newContext();
  await context.addInitScript(() => sessionStorage.setItem('studio-loaded', '1'));
  await context.route('**/*.glb', (route) => route.abort());

  const homePage = await context.newPage();
  const home = await lazyJs(
    homePage,
    '/',
    () => homePage.waitForTimeout(10_000),
    initialByRoute.get('/') ?? new Set(),
  );
  console.log(`\nHome deferred JS after load + idle (${home.length} files): ${kb(sum(home))} KB`);
  for (const p of home) console.log(`  ${p}  ${kb(gz(p))} KB  [${tags(p)}]`);
  await homePage.close();

  const galleryRoute = routes.find((r) => /^\/gallery\/[^/]+\/$/.test(r));
  if (galleryRoute) {
    const page = await context.newPage();
    const lazy = await lazyJs(
      page,
      galleryRoute,
      async () => {
        await page.getByRole('button', { name: 'Load 3D' }).click();
        await page.waitForTimeout(3000);
      },
      initialByRoute.get(galleryRoute) ?? new Set(),
    );
    const initial = sum(initialByRoute.get(galleryRoute) ?? []);
    console.log(
      `\nGallery ${galleryRoute}: lazy JS after "Load 3D" (${lazy.length} files): ${kb(sum(lazy))} KB`,
    );
    for (const p of lazy) console.log(`  ${p}  ${kb(gz(p))} KB  [${tags(p)}]`);
    console.log(`Gallery route total (initial + lazy): ${kb(initial + sum(lazy))} KB`);
    await page.close();
  }
  await context.close();
} finally {
  await browser.close();
  server.close();
}
