/**
 * Injects a strict, per-page Content-Security-Policy <meta> into every exported
 * HTML file. GitHub Pages cannot send custom headers, so the policy is delivered
 * via meta. Inline scripts emitted by Next.js (RSC payload, hydration) are
 * allowed by SHA-256 hash instead of 'unsafe-inline'.
 *
 *   node automation/src/csp/inject-csp.ts --dir apps/web/out
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildCsp, injectCspMeta, collectInlineScriptHashes } from './csp.ts';

const { values } = parseArgs({ options: { dir: { type: 'string' } } });
if (!values.dir) {
  console.error('Usage: inject-csp.ts --dir <export dir>');
  process.exit(1);
}
const root = path.resolve(values.dir);

function* htmlFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) yield* htmlFiles(full);
    else if (entry.endsWith('.html')) yield full;
  }
}

let count = 0;
for (const file of htmlFiles(root)) {
  const html = readFileSync(file, 'utf8');
  const hashes = collectInlineScriptHashes(html);
  const csp = buildCsp({ scriptHashes: hashes });
  writeFileSync(file, injectCspMeta(html, csp));
  count += 1;
}
console.log(`✔ CSP injected into ${count} HTML files`);
