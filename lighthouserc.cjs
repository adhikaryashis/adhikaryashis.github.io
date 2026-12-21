/**
 * Lighthouse CI — run against the static ROOT build (npm run build), served by
 * the GitHub Pages-like server. Mobile (Lighthouse default) by default:
 *
 *   npm run test:perf            mobile emulation + simulated slow 4G
 *   npm run test:perf:desktop    desktop preset
 *
 * Reports are written to .lighthouseci/ only (filesystem target). Uploading to
 * temporary-public-storage or an LHCI server is not allowed: no external services.
 * Targets: AGENTS.md §5.
 */
// LHCI loads this file as CommonJS; Playwright's pinned Chromium keeps runs reproducible.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { chromium } = require('@playwright/test');

const ORIGIN = 'http://localhost:4173';
const PATHS = [
  '/',
  '/about/',
  '/services/',
  '/gallery/',
  '/projects/',
  '/projects/courtyard-residence/',
  '/gallery/living-pavilion/',
  '/contact/',
  '/materials/',
  '/studio/',
];

module.exports = {
  ci: {
    collect: {
      startServerCommand: 'node tests/support/gh-pages-server.ts --dir apps/web/out --port 4173',
      startServerReadyPattern: 'GitHub Pages-like server',
      startServerReadyTimeout: 30000,
      url: PATHS.map((path) => `${ORIGIN}${path}`),
      numberOfRuns: 3,
      chromePath: chromium.executablePath(),
      settings: {
        chromeFlags: '--headless=new --no-sandbox',
        // The service worker would make later runs warm; measure cold loads.
        disableStorageReset: false,
      },
    },
    assert: {
      assertions: {
        'categories:performance': ['error', { minScore: 0.9 }],
        'categories:accessibility': ['error', { minScore: 0.95 }],
        'categories:best-practices': ['error', { minScore: 0.95 }],
        'categories:seo': ['error', { minScore: 0.95 }],
        'largest-contentful-paint': ['error', { maxNumericValue: 2500 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
      },
    },
    upload: {
      target: 'filesystem',
      outputDir: '.lighthouseci/reports',
      reportFilenamePattern: '%%PATHNAME%%-%%DATETIME%%-report.%%EXTENSION%%',
    },
  },
};
