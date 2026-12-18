/**
 * Static-export audit rules: per-route transfer budgets (gzip, AGENTS.md §5) and
 * third-party request detection. Pure: callers read files and gzip them.
 */

export const KIB = 1024;
export const MIB = 1024 * KIB;

export type RouteKind = 'home' | 'gallery' | 'studio' | 'content';

export interface RouteBudget {
  /** JS referenced by the HTML (module-capable browsers; noModule excluded). */
  js: number;
  html: number;
  css: number;
  label: string;
}

const HTML_BUDGET = 60 * KIB;
const CSS_BUDGET = 40 * KIB;

/** AGENTS.md §5. Content pages use the owner-approved 150 KB framework exception. */
export const ROUTE_BUDGETS: Record<RouteKind, RouteBudget> = {
  home: { js: 180 * KIB, html: HTML_BUDGET, css: CSS_BUDGET, label: 'home, before the 3D chunk' },
  gallery: { js: 450 * KIB, html: HTML_BUDGET, css: CSS_BUDGET, label: 'gallery route' },
  // The Studio is a 3D route with no budget of its own: it is held to the gallery's.
  studio: { js: 450 * KIB, html: HTML_BUDGET, css: CSS_BUDGET, label: '3D route (gallery budget)' },
  content: { js: 150 * KIB, html: HTML_BUDGET, css: CSS_BUDGET, label: 'content page' },
};

/** Any single lazily-loaded chunk that bundles three.js. */
export const THREE_CHUNK_BUDGET = 320 * KIB;
/** Whole `out/` directory, raw bytes. */
export const SITE_BUDGET = 300 * MIB;

/** `about/index.html` → `/about/`, `index.html` → `/`, `404.html` → `/404.html`. */
export function routeFromHtmlPath(relative: string): string {
  const posix = relative.split('\\').join('/');
  if (posix === 'index.html') return '/';
  if (posix.endsWith('/index.html')) return `/${posix.slice(0, -'index.html'.length)}`;
  return `/${posix}`;
}

export function classifyRoute(route: string): RouteKind {
  if (route === '/') return 'home';
  if (route === '/gallery/' || route.startsWith('/gallery/')) return 'gallery';
  if (route === '/studio/' || route.startsWith('/studio/')) return 'studio';
  return 'content';
}

// ── HTML parsing (good enough for Next's static output) ───────────────────────

const TAG_RE = /<(script|link|img|source|iframe|video|audio|embed|object|track|input)\b([^>]*)>/gi;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

export type Attributes = Map<string, string>;

export function parseAttributes(source: string): Attributes {
  const attributes: Attributes = new Map();
  for (const match of source.matchAll(ATTR_RE)) {
    const name = (match[1] ?? '').toLowerCase();
    if (!name) continue;
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attributes.set(name, decodeEntities(value));
  }
  return attributes;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

interface Tag {
  name: string;
  attributes: Attributes;
}

function* tags(html: string): Generator<Tag> {
  for (const match of html.matchAll(TAG_RE)) {
    yield { name: (match[1] ?? '').toLowerCase(), attributes: parseAttributes(match[2] ?? '') };
  }
}

const relList = (attributes: Attributes) =>
  (attributes.get('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean);

export interface PageAssets {
  /** URLs of JS a module-capable browser downloads for the page (deduplicated). */
  scripts: string[];
  /** URLs of stylesheets the page loads (deduplicated). */
  styles: string[];
}

/** Scripts and stylesheets referenced by a page, as written in the HTML. */
export function extractPageAssets(html: string): PageAssets {
  const scripts = new Set<string>();
  const styles = new Set<string>();
  for (const { name, attributes } of tags(html)) {
    if (name === 'script') {
      const src = attributes.get('src');
      if (src && !attributes.has('nomodule')) scripts.add(src);
    } else if (name === 'link') {
      const href = attributes.get('href');
      if (!href) continue;
      const rel = relList(attributes);
      const as = (attributes.get('as') ?? '').toLowerCase();
      if (rel.includes('stylesheet') || (rel.includes('preload') && as === 'style'))
        styles.add(href);
      if (rel.includes('modulepreload') || (rel.includes('preload') && as === 'script')) {
        scripts.add(href);
      }
    }
  }
  return { scripts: [...scripts], styles: [...styles] };
}

/** <link rel> values that never make the browser fetch anything. */
const NON_FETCHING_RELS = new Set([
  'canonical',
  'alternate',
  'author',
  'me',
  'license',
  'help',
  'next',
  'prev',
  'external',
  'bookmark',
  'tag',
  'privacy-policy',
  'terms-of-service',
  'nofollow',
  'noopener',
  'noreferrer',
]);

const isAbsolute = (url: string) => /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url);

function originOf(url: string): string | null {
  try {
    return new URL(url.startsWith('//') ? `https:${url}` : url).origin;
  } catch {
    return null;
  }
}

export interface ThirdPartyRequest {
  tag: string;
  url: string;
}

const srcsetUrls = (srcset: string) =>
  srcset
    .split(',')
    .map((candidate) => candidate.trim().split(/\s+/)[0] ?? '')
    .filter(Boolean);

const CSS_URL_RE = /url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/gi;

/** Absolute URLs in CSS `url()` / `@import` whose origin is not allowed. */
export function findThirdPartyInCss(css: string, allowedOrigins: ReadonlySet<string>): string[] {
  const found: string[] = [];
  for (const match of css.matchAll(CSS_URL_RE)) {
    const url = (match[2] ?? match[4] ?? '').trim();
    if (!isAbsolute(url)) continue;
    const origin = originOf(url);
    if (!origin || !allowedOrigins.has(origin)) found.push(url);
  }
  return found;
}

/**
 * Every resource the page would request from a third-party origin: scripts,
 * stylesheets, preloads, icons, images, media, frames, and CSS url() in <style>
 * and style="". Outbound <a href> links and metadata links (canonical, author…)
 * are not requests and are ignored. `allowedOrigins` is the site's own origin(s).
 */
export function findThirdPartyRequests(
  html: string,
  allowedOrigins: ReadonlySet<string>,
): ThirdPartyRequest[] {
  const found: ThirdPartyRequest[] = [];
  const check = (tag: string, url: string | undefined) => {
    if (!url || !isAbsolute(url)) return;
    const origin = originOf(url);
    if (!origin || !allowedOrigins.has(origin)) found.push({ tag, url });
  };

  for (const { name, attributes } of tags(html)) {
    if (name === 'link') {
      const rel = relList(attributes);
      if (rel.length > 0 && rel.every((r) => NON_FETCHING_RELS.has(r))) continue;
      check(`link[rel=${rel.join(' ')}]`, attributes.get('href'));
      for (const url of srcsetUrls(attributes.get('imagesrcset') ?? ''))
        check('link[imagesrcset]', url);
      continue;
    }
    if (name === 'input' && (attributes.get('type') ?? '').toLowerCase() !== 'image') continue;
    for (const attribute of ['src', 'poster', 'data']) check(name, attributes.get(attribute));
    for (const url of srcsetUrls(attributes.get('srcset') ?? '')) check(`${name}[srcset]`, url);
  }

  const styleBlocks = [
    ...[...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1] ?? ''),
    ...[...html.matchAll(/\sstyle\s*=\s*"([^"]*)"/gi)].map((m) => decodeEntities(m[1] ?? '')),
  ];
  for (const css of styleBlocks) {
    for (const url of findThirdPartyInCss(css, allowedOrigins)) found.push({ tag: 'style', url });
  }
  return found;
}

// ── Budgets ───────────────────────────────────────────────────────────────────

/** Base path inferred from the first `…/_next/…` asset URL (`/repo/_next/x.js` → `/repo`). */
export function detectBasePath(urls: Iterable<string>): string {
  for (const url of urls) {
    const index = url.indexOf('/_next/');
    if (url.startsWith('/') && index >= 0) return url.slice(0, index);
  }
  return '';
}

/** Site-relative URL → path inside `out/` (query and hash dropped), or null if external. */
export function toOutputPath(url: string, basePath: string, pageRoute: string): string | null {
  if (isAbsolute(url) || /^[a-z]+:/i.test(url)) return null;
  const resolved = new URL(url, `https://site.invalid${basePath}${pageRoute}`).pathname;
  const withoutBase =
    basePath && resolved.startsWith(`${basePath}/`) ? resolved.slice(basePath.length) : resolved;
  return decodeURIComponent(withoutBase).replace(/^\/+/, '');
}

export interface RouteSizes {
  route: string;
  html: number;
  js: number;
  css: number;
}

export interface BudgetViolation {
  route: string;
  metric: 'html' | 'js' | 'css';
  actual: number;
  limit: number;
  label: string;
}

export function checkRouteBudget(sizes: RouteSizes): BudgetViolation[] {
  const budget = ROUTE_BUDGETS[classifyRoute(sizes.route)];
  const violations: BudgetViolation[] = [];
  for (const metric of ['html', 'js', 'css'] as const) {
    if (sizes[metric] > budget[metric]) {
      violations.push({
        route: sizes.route,
        metric,
        actual: sizes[metric],
        limit: budget[metric],
        label: budget.label,
      });
    }
  }
  return violations;
}

/** three.js leaves these strings in minified builds. */
export function looksLikeThreeChunk(source: string): boolean {
  return /WebGLRenderer|THREE\.WebGL|three\.module/.test(source);
}

export const kib = (bytes: number) => (bytes / KIB).toFixed(1);
