/**
 * Copies the WASM decoders used by GLTFLoader (Draco) and KTX2Loader (Basis)
 * from the installed three.js into a *versioned* public folder so they are
 * self-hosted (no CDN) and safe to cache immutably (the folder name changes
 * whenever three.js is upgraded).
 *
 *   node automation/src/vendor/copy-decoders.ts [--target apps/web/public]
 */
import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
  existsSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { decoderFolderName } from './decoder-path.ts';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(import.meta.dirname, '..', '..', '..');

const { values } = parseArgs({
  options: { target: { type: 'string', multiple: true } },
});

const targets = values.target?.length
  ? values.target.map((t) => path.resolve(repoRoot, t))
  : [path.join(repoRoot, 'apps/web/public'), path.join(repoRoot, 'apps/asset-lab/public')];

// three.js does not export ./package.json — walk up from its resolved entry instead.
function findPackageRoot(entry: string, name: string): string {
  let dir = path.dirname(entry);
  while (dir !== path.dirname(dir)) {
    const candidate = path.join(dir, 'package.json');
    if (existsSync(candidate)) {
      const pkg = JSON.parse(readFileSync(candidate, 'utf8')) as { name?: string };
      if (pkg.name === name) return dir;
    }
    dir = path.dirname(dir);
  }
  throw new Error(`Could not locate package root for ${name}`);
}

const threeRoot = findPackageRoot(
  require.resolve('three', { paths: [path.join(repoRoot, 'apps/web')] }),
  'three',
);
const threePkgPath = path.join(threeRoot, 'package.json');
const threeVersion = (JSON.parse(readFileSync(threePkgPath, 'utf8')) as { version: string })
  .version;
const libs = path.join(threeRoot, 'examples/jsm/libs');

const files: Array<{ from: string; to: string }> = [
  { from: 'draco/gltf/draco_decoder.wasm', to: 'draco/draco_decoder.wasm' },
  { from: 'draco/gltf/draco_wasm_wrapper.js', to: 'draco/draco_wasm_wrapper.js' },
  { from: 'basis/basis_transcoder.js', to: 'basis/basis_transcoder.js' },
  { from: 'basis/basis_transcoder.wasm', to: 'basis/basis_transcoder.wasm' },
];

const folder = decoderFolderName(threeVersion);

/**
 * The KTX2 worker as a file: the same source KTX2Loader would put in a `blob:`,
 * which the site's CSP cannot run (see apps/web/src/lib/ktx2.ts).
 */
const { KTX2Loader } = (await import(
  pathToFileURL(path.join(threeRoot, 'examples/jsm/loaders/KTX2Loader.js')).href
)) as {
  KTX2Loader: Record<
    'EngineFormat' | 'EngineType' | 'TranscoderFormat' | 'BasisFormat',
    unknown
  > & { BasisWorker: () => void };
};
const workerSource = KTX2Loader.BasisWorker.toString();
const ktx2Worker = [
  ...(['EngineFormat', 'EngineType', 'TranscoderFormat', 'BasisFormat'] as const).map(
    (name) => `let _${name} = ${JSON.stringify(KTX2Loader[name])};`,
  ),
  readFileSync(path.join(libs, 'basis/basis_transcoder.js'), 'utf8'),
  workerSource.slice(workerSource.indexOf('{') + 1, workerSource.lastIndexOf('}')),
].join('\n');

for (const target of targets) {
  const vendorRoot = path.join(target, 'vendor');
  // Remove decoders from previous three.js versions so they are never served stale.
  if (existsSync(vendorRoot)) {
    for (const entry of readdirSync(vendorRoot)) {
      if (entry.startsWith('three-') && entry !== folder) {
        rmSync(path.join(vendorRoot, entry), { recursive: true, force: true });
      }
    }
  }
  for (const file of files) {
    const source = path.join(libs, file.from);
    const destination = path.join(vendorRoot, folder, file.to);
    if (!existsSync(source)) {
      console.error(`✖ Missing decoder in three@${threeVersion}: ${file.from}`);
      process.exit(1);
    }
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(source, destination);
  }
  writeFileSync(path.join(vendorRoot, folder, 'basis/ktx2_worker.js'), ktx2Worker);
  console.log(
    `✔ Decoders for three@${threeVersion} → ${path.relative(repoRoot, path.join(vendorRoot, folder))}`,
  );
}
