/**
 * Build orchestrator for the public website.
 *
 *   node scripts/build.ts                         → out/            (base path '')
 *   node scripts/build.ts --base /repo --out out-subpath
 *   node scripts/build.ts --e2e --out out-e2e     → E2E brand fixture + test hooks
 *   node scripts/build.ts --dev                   → next dev with the same env
 *
 * Steps: copy self-hosted 3D decoders → build service worker → next build
 * (static export) → flatten segments → render OG share cards → inject per-page CSP meta → write .nojekyll → move output.
 * Every step fails loudly; nothing is silently skipped.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webRoot = path.resolve(import.meta.dirname, '..');
const repoRoot = path.resolve(webRoot, '..', '..');

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: process.env.NEXT_PUBLIC_BASE_PATH ?? '' },
    out: { type: 'string', default: 'out' },
    'site-url': { type: 'string' },
    e2e: { type: 'boolean', default: false },
    dev: { type: 'boolean', default: false },
  },
});

const basePath = (values.base ?? '').replace(/\/+$/, '');
const siteUrl =
  values['site-url'] ??
  process.env.NEXT_PUBLIC_SITE_URL ??
  (values.dev ? `http://localhost:3000${basePath}` : `http://localhost:4173${basePath}`);

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NEXT_PUBLIC_BASE_PATH: basePath,
  NEXT_PUBLIC_SITE_URL: siteUrl.replace(/\/+$/, ''),
  NEXT_TELEMETRY_DISABLED: '1',
};
if (values.e2e) {
  env.E2E_BRAND_FIXTURE = '1';
  env.NEXT_PUBLIC_TEST_HOOKS = '1';
}

function run(label: string, args: string[], cwd = repoRoot): void {
  console.log(`\n▶ ${label}`);
  const result = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`✖ ${label} failed (exit ${result.status ?? 'signal'})`);
    process.exit(result.status ?? 1);
  }
}

const nextBin = require.resolve('next/dist/bin/next', { paths: [webRoot] });

run('Copy self-hosted 3D decoders', [
  path.join(repoRoot, 'automation/src/vendor/copy-decoders.ts'),
]);
run('Build service worker', [
  path.join(repoRoot, 'automation/src/sw/build-sw.ts'),
  '--base',
  basePath,
]);

if (values.dev) {
  run('next dev', [nextBin, 'dev', '--port', '3000'], webRoot);
  process.exit(0);
}

/** Windows refuses to rename a folder while a scanner or indexer still holds a file in it. */
function move(from: string, to: string): void {
  for (let attempt = 1; ; attempt++) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (attempt >= 20 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
    }
  }
}

const exportDir = path.join(webRoot, 'out');
const target = path.join(webRoot, values.out ?? 'out');
// `next build` always exports to out/. Keep an earlier root export while building elsewhere,
// and put it back on exit, whether this build succeeded or not.
const rootExport = path.join(webRoot, 'out-root-keep'); // git-ignored (out-*)
if (target !== exportDir && existsSync(exportDir)) {
  rmSync(rootExport, { recursive: true, force: true });
  move(exportDir, rootExport);
  process.on('exit', () => {
    rmSync(exportDir, { recursive: true, force: true });
    move(rootExport, exportDir);
  });
}

run(
  `next build (basePath="${basePath}", siteUrl="${env.NEXT_PUBLIC_SITE_URL}")`,
  [nextBin, 'build'],
  webRoot,
);

if (!existsSync(path.join(exportDir, 'index.html'))) {
  console.error('✖ Static export missing out/index.html');
  process.exit(1);
}

run('Flatten segment prefetch payloads (no rewrites on Pages)', [
  path.join(repoRoot, 'automation/src/export/flatten-segments.ts'),
  '--dir',
  exportDir,
]);

run('Render Open Graph share cards', [
  path.join(repoRoot, 'automation/src/og/build-og.ts'),
  '--dir',
  exportDir,
]);

run('Inject per-page Content-Security-Policy', [
  path.join(repoRoot, 'automation/src/csp/inject-csp.ts'),
  '--dir',
  exportDir,
]);

// GitHub Actions deployments skip Jekyll, but keep this for branch-based fallbacks.
writeFileSync(path.join(exportDir, '.nojekyll'), '');

if (target !== exportDir) {
  rmSync(target, { recursive: true, force: true });
  move(exportDir, target);
}
console.log(`\n✔ Static site ready at ${path.relative(repoRoot, target)}`);
