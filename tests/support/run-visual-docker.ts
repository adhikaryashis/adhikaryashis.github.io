/**
 * Runs the visual suite inside the pinned Playwright image so baselines are
 * identical on every machine and in CI (fonts, rasteriser, GPU-less Chromium).
 *
 *   node tests/support/run-visual-docker.ts            compare against baselines
 *   node tests/support/run-visual-docker.ts --update   write baselines (review the
 *                                                       diff first; never auto-accept)
 *
 * Needs Docker and a prior `npm run build:e2e` (apps/web/out-e2e).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const repoRoot = path.resolve(import.meta.dirname, '..', '..');
// --update is ours; every other argument (e.g. --grep studio) goes to Playwright.
const cliArgs = process.argv.slice(2);
const values = { update: cliArgs.includes('--update') };
const positionals = cliArgs.filter((arg) => arg !== '--update');

const pkg = JSON.parse(readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
  devDependencies: Record<string, string>;
};
const version = pkg.devDependencies['@playwright/test']?.replace(/^[^\d]*/, '');
if (!version) throw new Error('@playwright/test is not a devDependency');
const image = `mcr.microsoft.com/playwright:v${version}-noble`;

if (!existsSync(path.join(repoRoot, 'apps/web/out-e2e/index.html'))) {
  console.error('✖ apps/web/out-e2e is missing — run `npm run build:e2e` first.');
  process.exit(1);
}

function findDocker(): string {
  const probe = spawnSync('docker', ['version', '--format', '{{.Server.Version}}'], {
    encoding: 'utf8',
  });
  if (probe.status === 0) return 'docker';
  const windows = 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe';
  if (process.platform === 'win32' && existsSync(windows)) return windows;
  console.error('✖ Docker is not available (is the Docker daemon running?).');
  process.exit(1);
}

const docker = findDocker();
const args = [
  'run',
  '--rm',
  '--ipc=host',
  '--init',
  '-v',
  `${repoRoot}:/work`,
  '-w',
  '/work',
  '-e',
  'PLAYWRIGHT_VISUAL_DOCKER=1',
  '-e',
  'CI=1',
  image,
  // Call the CLI through node: node_modules/.bin shims from a Windows host exec node.exe.
  'node',
  'node_modules/@playwright/test/cli.js',
  'test',
  '--project=visual',
  '--reporter=list',
  ...(values.update ? ['--update-snapshots=all'] : []),
  ...positionals,
];
console.log(
  `▶ ${image}: playwright test --project=visual${values.update ? ' --update-snapshots=all' : ''}`,
);
// Docker Desktop's credential helper lives next to docker.exe; keep it on PATH.
const env = { ...process.env };
if (docker !== 'docker') env.PATH = `${path.dirname(docker)}${path.delimiter}${env.PATH ?? ''}`;
const result = spawnSync(docker, args, { stdio: 'inherit', env });
process.exit(result.status ?? 1);
