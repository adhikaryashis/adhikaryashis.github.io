/**
 * `npm run tools:ktx`: downloads the official KTX-Software release, verifies its SHA-256 and
 * unpacks it into the gitignored `.tools/ktx/`. The installer is never run; nothing touches
 * Program Files, PATH or the registry. Windows x64 only.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { REPO_ROOT } from '../pipeline/paths.ts';

const VERSION = '4.4.2';
const FILE = `KTX-Software-${VERSION}-Windows-x64.exe`;
const URL = `https://github.com/KhronosGroup/KTX-Software/releases/download/v${VERSION}/${FILE}`;
const SHA256 = '1f323b0fec19794f5e6c0425a61d4b1da396872a10be862d105f4f4b2d2957fe';

interface SevenZipModule {
  FS: {
    mkdir(path: string): void;
    mount(type: unknown, options: { root: string }, mountPoint: string): void;
    chdir(path: string): void;
  };
  NODEFS: unknown;
  callMain(args: string[]): void;
}

if (process.platform !== 'win32' || process.arch !== 'x64') {
  console.error(
    'tools:ktx supports Windows x64 only. Install KTX-Software (>= 4.3) and set KTX_EXECUTABLE in .env.local.',
  );
  process.exit(1);
}

const toolsDir = path.join(REPO_ROOT, '.tools');
const downloadDir = path.join(toolsDir, 'ktx-download');
const targetDir = path.join(toolsDir, 'ktx');

function findKtxDir(dir: string): string | null {
  const entries = readdirSync(dir, { withFileTypes: true });
  if (entries.some((e) => e.isFile() && e.name.toLowerCase() === 'ktx.exe')) return dir;
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const found = findKtxDir(path.join(dir, entry.name));
    if (found) return found;
  }
  return null;
}

rmSync(downloadDir, { recursive: true, force: true });
mkdirSync(downloadDir, { recursive: true });
console.log(`Downloading ${FILE}…`);
const response = await fetch(URL);
if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
const bytes = Buffer.from(await response.arrayBuffer());
const digest = createHash('sha256').update(bytes).digest('hex');
if (digest !== SHA256) throw new Error(`SHA-256 mismatch: got ${digest}; refusing to unpack`);
writeFileSync(path.join(downloadDir, FILE), bytes);

const loaded = createRequire(import.meta.url)('7z-wasm') as {
  default?: () => Promise<SevenZipModule>;
} & (() => Promise<SevenZipModule>);
const sevenZip = await (loaded.default ?? loaded)();
sevenZip.FS.mkdir('/work');
sevenZip.FS.mount(sevenZip.NODEFS, { root: downloadDir }, '/work');
sevenZip.FS.chdir('/work');
sevenZip.callMain(['x', '-y', '-oout', FILE]);

const outDir = path.join(downloadDir, 'out');
const ktxDir = existsSync(outDir) ? findKtxDir(outDir) : null;
if (!ktxDir) throw new Error('ktx.exe was not found in the unpacked installer');
rmSync(targetDir, { recursive: true, force: true });
cpSync(ktxDir, targetDir, { recursive: true });
console.log(
  execFileSync(path.join(targetDir, 'ktx.exe'), ['--version'], { encoding: 'utf8' }).trim(),
);
rmSync(downloadDir, { recursive: true, force: true });
console.log('Installed into .tools/ktx/');
