/**
 * Generates `apps/web/public/sw.js` from the service-worker template.
 *
 *   node automation/src/sw/build-sw.ts --base /repo [--kill]
 *
 * The worker caches ONLY immutable, content-addressed URLs (cache-first) and
 * never touches HTML or RSC payloads. `--kill` emits a worker that clears every
 * cache and unregisters itself (emergency switch, see docs/deployment).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { renderServiceWorker } from './render-sw.ts';

const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');
const { values } = parseArgs({
  options: {
    base: { type: 'string', default: '' },
    kill: { type: 'boolean', default: false },
    out: { type: 'string', default: 'apps/web/public/sw.js' },
  },
});

const templatePath = path.join(repoRoot, 'apps/web/src/sw/sw.template.js');
const template = readFileSync(templatePath, 'utf8');
const version = createHash('sha256').update(template).digest('hex').slice(0, 10);

const output = renderServiceWorker(template, {
  basePath: values.base ?? '',
  version,
  kill: values.kill ?? false,
});

const outPath = path.resolve(repoRoot, values.out ?? 'apps/web/public/sw.js');
mkdirSync(path.dirname(outPath), { recursive: true });
writeFileSync(outPath, output);
console.log(
  `✔ Service worker ${values.kill ? '(KILL SWITCH) ' : ''}v${version} → ${path.relative(repoRoot, outPath)}`,
);
