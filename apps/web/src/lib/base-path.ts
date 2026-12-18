/**
 * Base-path helpers. Next.js applies `basePath` to <Link> and the router only.
 * Every other URL pointing into `public/` (images, GLB, HDR, decoders, posters,
 * service worker) MUST go through `withBasePath()`.
 */

export function normaliseBasePath(value: string | undefined | null): string {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  if (trimmed === '' || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

// Literal reference so Next inlines the value at build time.
export const BASE_PATH = normaliseBasePath(process.env.NEXT_PUBLIC_BASE_PATH);

const ABSOLUTE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/** Prefixes a root-relative public path with the deployment base path. */
export function withBasePath(pathname: string, basePath: string = BASE_PATH): string {
  if (ABSOLUTE_RE.test(pathname)) return pathname;
  const clean = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${basePath}${clean}`;
}

/** Removes the base path from a pathname (e.g. for active-link matching). */
export function stripBasePath(pathname: string, basePath: string = BASE_PATH): string {
  if (basePath && (pathname === basePath || pathname.startsWith(`${basePath}/`))) {
    return pathname.slice(basePath.length) || '/';
  }
  return pathname;
}
