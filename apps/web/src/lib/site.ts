import { z } from 'zod';

/**
 * Build-time site configuration. NEXT_PUBLIC_SITE_URL is the absolute origin
 * plus base path of the deployed site (CI sets it from actions/configure-pages).
 */
const siteUrlSchema = z
  .string()
  .trim()
  .url()
  .transform((value) => value.replace(/\/+$/, ''));

export const SITE_URL: string = siteUrlSchema.parse(
  process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000',
);

/** Absolute URL for a site-relative route or file, e.g. absoluteUrl('/projects/') */
export function absoluteUrl(pathname: string, siteUrl: string = SITE_URL): string {
  const clean = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${siteUrl}${clean}`;
}

/** Ensures route paths end with "/" to match `trailingSlash: true` output. */
export function routePath(pathname: string): string {
  if (pathname === '' || pathname === '/') return '/';
  const [path, hash] = pathname.split('#') as [string, string | undefined];
  const [base, query] = path.split('?') as [string, string | undefined];
  const withSlash = base.endsWith('/') ? base : `${base}/`;
  return `${withSlash}${query ? `?${query}` : ''}${hash ? `#${hash}` : ''}`;
}

export const TEST_HOOKS_ENABLED = process.env.NEXT_PUBLIC_TEST_HOOKS === '1';
