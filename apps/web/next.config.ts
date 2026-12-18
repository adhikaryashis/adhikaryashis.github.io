import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Static-export configuration for GitHub Pages.
 *
 * - `output: 'export'` → plain files in `out/`, no Node server at runtime.
 * - `trailingSlash: true` → every route is `/route/index.html`, which GitHub
 *   Pages serves for both `/route` (301 → `/route/`) and `/route/`.
 * - `basePath`/`assetPrefix` come from NEXT_PUBLIC_BASE_PATH so the same code
 *   works under a project URL (`/<repo>`) and a custom domain (`''`).
 *   NOTE: basePath is NOT applied to plain URLs (images, GLB, fetch) — always
 *   use `withBasePath()` from `src/lib/base-path.ts` for files in `public/`.
 * - Unsupported in export (never enable): rewrites/redirects/headers, Proxy,
 *   ISR, Server Actions, cookies, Draft Mode, default image optimisation,
 *   `cacheComponents`, partial prefetching.
 */

const repoRoot = path.resolve(process.cwd(), '..', '..');

function normaliseBasePath(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/\/+$/, '');
  if (trimmed === '' || trimmed === '/') return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const basePath = normaliseBasePath(process.env.NEXT_PUBLIC_BASE_PATH);
const useE2EBrandFixture = process.env.E2E_BRAND_FIXTURE === '1';

const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  assetPrefix: basePath === '' ? undefined : basePath,
  images: { unoptimized: true },
  reactStrictMode: true,
  typedRoutes: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  transpilePackages: ['@studio/three-engine', '@studio/asset-schema'],
  turbopack: {
    root: repoRoot,
    // E2E builds swap in test fixtures: a configured brand, and a published
    // manifest that points the gallery viewer at fixture GLBs (served by the
    // tests). Production always uses the real files below.
    resolveAlias: useE2EBrandFixture
      ? {
          '@brand-config': '../../tests/support/brand.e2e.ts',
          '@published-environments': '../../tests/support/published.e2e.json',
        }
      : {
          '@brand-config': './src/brand/brand.config.ts',
          '@published-environments': './src/content/environments.published.json',
        },
  },
};

export default config;
