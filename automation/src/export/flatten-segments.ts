/**
 *   node automation/src/export/flatten-segments.ts --dir apps/web/out
 * See ./segments.ts for why this exists.
 */
import { copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { flattenedSegmentPath } from './segments.ts';

const { values } = parseArgs({ options: { dir: { type: 'string' } } });
if (!values.dir) {
  console.error('Usage: flatten-segments.ts --dir <export dir>');
  process.exit(1);
}
const root = path.resolve(values.dir);

function* files(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) yield* files(full);
    else yield full;
  }
}

let created = 0;
for (const file of files(root)) {
  const relative = path.relative(root, file);
  const flattened = flattenedSegmentPath(relative);
  if (!flattened) continue;
  const destination = path.join(root, flattened);
  if (!existsSync(destination)) {
    copyFileSync(file, destination);
    created += 1;
  }
}
console.log(`✔ Flattened ${created} segment prefetch payload(s)`);
