/**
 * `npm run lfs:budget` — sums Git LFS storage across all refs from pointer
 * metadata only (never downloads objects). Warns at 6 GiB, fails at 8 GiB.
 *
 *   node automation/src/lfs-budget/run.ts
 *
 * In CI, check out with full history (fetch-depth: 0) and lfs: false so every
 * historical pointer is visible without pulling any LFS content.
 */
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from '../pipeline/paths.ts';
import { appendStepSummary, formatAnnotation, formatBytes } from '../shared/github.ts';
import {
  evaluateLfsBudget,
  LFS_FAIL_BYTES,
  LFS_WARN_BYTES,
  parseLfsJson,
  parseLfsText,
  type LfsObject,
} from './lfs-budget.ts';

function git(args: string[]): string {
  return execFileSync('git', args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    // Belt and braces: nothing here may fetch LFS content.
    env: { ...process.env, GIT_LFS_SKIP_SMUDGE: '1' },
  });
}

function listObjects(): LfsObject[] | null {
  try {
    git(['lfs', 'version']);
  } catch {
    return null;
  }
  try {
    return parseLfsJson(git(['lfs', 'ls-files', '--all', '--json']));
  } catch {
    // git-lfs < 3.4 has no --json.
    return parseLfsText(git(['lfs', 'ls-files', '--all', '--long', '--size']));
  }
}

const objects = listObjects();
if (objects === null) {
  const message = 'lfs:budget — git-lfs is not installed, so the budget could not be checked';
  if (process.env.CI) {
    console.error(formatAnnotation('error', message));
    process.exit(1);
  }
  console.warn(`skipped: ${message}`);
  process.exit(0);
}

const result = evaluateLfsBudget(objects);
const summary = [
  '### Git LFS budget',
  '',
  `| Unique objects | Total stored | Warn at | Fail at | Status |`,
  '|---|---|---|---|---|',
  `| ${result.objectCount} | ${formatBytes(result.totalBytes)} | ${formatBytes(LFS_WARN_BYTES)} | ${formatBytes(LFS_FAIL_BYTES)} | ${result.status} |`,
  '',
].join('\n');
appendStepSummary(summary);

const line = `lfs:budget — ${result.objectCount} unique LFS object(s), ${formatBytes(result.totalBytes)} across all refs (warn ${formatBytes(LFS_WARN_BYTES)}, fail ${formatBytes(LFS_FAIL_BYTES)})`;
if (result.largest.length > 0) {
  console.log('Largest objects:');
  for (const o of result.largest) console.log(`  ${formatBytes(o.size).padStart(10)}  ${o.name}`);
}
if (result.status === 'fail') {
  console.error(formatAnnotation('error', line));
  process.exit(1);
}
if (result.status === 'warn') console.warn(formatAnnotation('warning', line));
else console.log(`✔ ${line}`);
