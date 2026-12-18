import { defineConfig, devices } from '@playwright/test';
import type { SiteOptions } from './tests/support/site-test.ts';

/**
 * Browser test projects. Every project runs against a STATIC build served by
 * tests/support/gh-pages-server.ts (GitHub Pages behaviour), never the dev server.
 *
 *   system-root     apps/web/out          :4173   (npm run build)
 *   system-subpath  apps/web/out-subpath  :4174   (npm run build:subpath)
 *   e2e-*, a11y, visual
 *                   apps/web/out-e2e      :4175   (npm run build:e2e — brand fixture)
 *
 * Only the servers the selected projects need are started, so running the
 * system suite does not require the E2E build and vice versa.
 */

const SUBPATH = '/interior-design-website';
const isCI = Boolean(process.env.CI);

interface ServerSpec {
  dir: string;
  port: number;
  base: string;
  projects: RegExp;
}

const SERVERS: ServerSpec[] = [
  { dir: 'apps/web/out', port: 4173, base: '', projects: /^system-root$/ },
  { dir: 'apps/web/out-subpath', port: 4174, base: SUBPATH, projects: /^system-subpath$/ },
  { dir: 'apps/web/out-e2e', port: 4175, base: '', projects: /^(e2e-.*|a11y|visual)$/ },
];

/** Project names selected on the command line (empty = all). */
function selectedProjects(): string[] {
  const names: string[] = [];
  const argv = process.argv;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg.startsWith('--project=')) names.push(arg.slice('--project='.length));
    else if (arg === '--project' && argv[i + 1]) names.push(argv[i + 1] ?? '');
  }
  return names;
}

const selected = selectedProjects();
const webServer = SERVERS.filter(
  (server) => selected.length === 0 || selected.some((name) => server.projects.test(name)),
).map((server) => ({
  command: `node tests/support/gh-pages-server.ts --dir ${server.dir} --port ${server.port}${
    server.base ? ` --base ${server.base}` : ''
  }`,
  url: `http://127.0.0.1:${server.port}${server.base}/`,
  reuseExistingServer: !isCI,
  timeout: 30_000,
  stdout: 'ignore' as const,
  stderr: 'pipe' as const,
}));

const e2eURL = 'http://127.0.0.1:4175';

export default defineConfig<SiteOptions>({
  outputDir: 'test-results',
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  fullyParallel: true,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      maxDiffPixelRatio: 0.01,
    },
  },
  // Visual baselines are produced only inside the pinned Playwright Docker image
  // (tests/support/run-visual-docker.ts), so the platform is not part of the path.
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFileName}/{arg}{ext}',
  reporter: isCI
    ? [['list'], ['html', { open: 'never' }], ['github']]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-GB',
    timezoneId: 'UTC',
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'system-root',
      testDir: 'tests/system',
      testIgnore: ['output/**'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:4173',
        basePath: '',
        serviceWorkers: 'allow',
      },
    },
    {
      name: 'system-subpath',
      testDir: 'tests/system',
      testIgnore: ['output/**'],
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://127.0.0.1:4174',
        basePath: SUBPATH,
        serviceWorkers: 'allow',
      },
    },
    {
      name: 'e2e-chromium',
      testDir: 'tests/e2e',
      use: { ...devices['Desktop Chrome'], baseURL: e2eURL },
    },
    {
      name: 'e2e-firefox',
      testDir: 'tests/e2e',
      use: { ...devices['Desktop Firefox'], baseURL: e2eURL },
    },
    {
      name: 'e2e-webkit',
      testDir: 'tests/e2e',
      use: { ...devices['Desktop Safari'], baseURL: e2eURL },
    },
    {
      name: 'e2e-mobile-chrome',
      testDir: 'tests/e2e',
      use: { ...devices['Pixel 7'], baseURL: e2eURL },
    },
    {
      name: 'e2e-mobile-safari',
      testDir: 'tests/e2e',
      use: { ...devices['iPhone 14'], baseURL: e2eURL },
    },
    {
      name: 'a11y',
      testDir: 'tests/accessibility',
      use: { ...devices['Desktop Chrome'], baseURL: e2eURL, strictConsole: false },
    },
    {
      name: 'visual',
      testDir: 'tests/visual',
      use: { ...devices['Desktop Chrome'], baseURL: e2eURL, strictConsole: false },
    },
  ],
  webServer,
});
