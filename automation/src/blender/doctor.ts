/**
 * npm run blender:doctor — checks the headless Blender channel and the texture toolchain.
 * Prints no machine paths (only how each tool was found).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, loadLocalEnv } from '../pipeline/paths.ts';
import { createBlenderAdapter, detectKtx } from './index.ts';

loadLocalEnv();
const adapter = createBlenderAdapter();
const status = await adapter.status();
let failed = false;
const line = (ok: boolean | null, label: string, detail: string) => {
  if (ok === false) failed = true;
  console.log(`${ok === null ? '–' : ok ? '✔' : '✘'} ${label}: ${detail}`);
};

line(
  status.available,
  'Blender',
  status.available
    ? `${status.version} (found via ${status.source})`
    : (status.reason ?? 'unavailable'),
);
if (status.available)
  line(
    status.cycles === true,
    'Cycles (headless, enabled explicitly)',
    status.cycles ? 'ok' : 'could not be enabled',
  );

const ktx = detectKtx(process.env);
if (ktx) {
  let version = 'unknown version';
  try {
    version = execFileSync(ktx, ['--version'], { encoding: 'utf8' }).trim();
  } catch {
    /* reported as unknown */
  }
  const source = process.env.KTX_EXECUTABLE
    ? 'KTX_EXECUTABLE'
    : ktx.startsWith(path.join(REPO_ROOT, '.tools'))
      ? '.tools'
      : 'PATH';
  line(true, 'KTX-Software', `${version} (found via ${source})`);
} else {
  line(
    null,
    'KTX-Software',
    'not found — textures fall back to WebP and reports are flagged "KTX2 not applied"',
  );
}

const lock = path.join(REPO_ROOT, 'assets', '.work', 'studio.blend.lock');
line(
  null,
  'studio.blend lock',
  existsSync(lock) ? 'held (a GUI session or job is writing studio.blend)' : 'free',
);
line(
  null,
  'studio.blend',
  existsSync(path.join(REPO_ROOT, 'assets', 'blender', 'studio.blend'))
    ? 'present'
    : 'not built yet (npm run asset:build)',
);
process.exitCode = failed ? 1 : 0;
