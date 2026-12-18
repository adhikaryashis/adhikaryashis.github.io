/**
 * Image pipeline (`npm run images`): every raster in apps/web/content-media/ becomes AVIF + WebP
 * variants at responsive widths, a JPEG fallback and an inline LQIP, written to
 * apps/web/public/media/ and listed in apps/web/src/content/image-manifest.generated.json.
 *
 * The manifest key is the source path without its extension, e.g.
 * content-media/environments/living-pavilion/poster.jpg → "environments/living-pavilion/poster".
 * Unchanged sources are skipped (content hash in the file name), so re-runs are cheap.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const SOURCE = path.join(ROOT, 'apps/web/content-media');
const PUBLIC = path.join(ROOT, 'apps/web/public');
const MANIFEST = path.join(ROOT, 'apps/web/src/content/image-manifest.generated.json');
const WIDTHS = [480, 800, 1200, 1600, 2400];
const RASTER = /\.(jpe?g|png|webp|tiff?)$/i;

interface Variant {
  src: string;
  width: number;
}
interface Entry {
  width: number;
  height: number;
  lqip: string;
  avif: Variant[];
  webp: Variant[];
  fallback: Variant;
}

async function walk(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (RASTER.test(entry.name)) out.push(full);
  }
  return out.sort();
}

async function processImage(file: string): Promise<[string, Entry]> {
  const key = path.relative(SOURCE, file).replace(/\\/g, '/').replace(RASTER, '');
  const input = await readFile(file);
  const hash = createHash('sha256').update(input).digest('hex').slice(0, 10);
  const meta = await sharp(input).rotate().metadata();
  const width = meta.width ?? 1;
  const height = meta.height ?? 1;
  const widths = [...new Set([...WIDTHS.filter((w) => w < width), Math.min(width, 2400)])];
  const outDir = path.join(PUBLIC, 'media', path.dirname(key));
  await mkdir(outDir, { recursive: true });
  const base = path.basename(key);
  const publicPath = (name: string) => `/media/${path.posix.join(path.posix.dirname(key), name)}`;
  const avif: Variant[] = [];
  const webp: Variant[] = [];
  for (const w of widths) {
    const resized = () => sharp(input).rotate().resize({ width: w, withoutEnlargement: true });
    const avifName = `${base}-${hash}-${w}.avif`;
    const webpName = `${base}-${hash}-${w}.webp`;
    if (!existsSync(path.join(outDir, avifName)))
      await writeFile(
        path.join(outDir, avifName),
        await resized().avif({ quality: 50, effort: 6 }).toBuffer(),
      );
    if (!existsSync(path.join(outDir, webpName)))
      await writeFile(
        path.join(outDir, webpName),
        await resized().webp({ quality: 75, effort: 5 }).toBuffer(),
      );
    avif.push({ src: publicPath(avifName), width: w });
    webp.push({ src: publicPath(webpName), width: w });
  }
  const fallbackWidth = Math.min(width, 1600);
  const jpgName = `${base}-${hash}-${fallbackWidth}.jpg`;
  if (!existsSync(path.join(outDir, jpgName)))
    await writeFile(
      path.join(outDir, jpgName),
      await sharp(input)
        .rotate()
        .resize({ width: fallbackWidth, withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true })
        .toBuffer(),
    );
  const lqipBuffer = await sharp(input)
    .rotate()
    .resize(24)
    .blur(1.2)
    .webp({ quality: 40 })
    .toBuffer();
  return [
    key,
    {
      width,
      height,
      lqip: `data:image/webp;base64,${lqipBuffer.toString('base64')}`,
      avif,
      webp,
      fallback: { src: publicPath(jpgName), width: fallbackWidth },
    },
  ];
}

const files = await walk(SOURCE);
const manifest: Record<string, Entry> = {};
for (const file of files) {
  const [key, entry] = await processImage(file);
  manifest[key] = entry;
  console.log(`✔ ${key} (${entry.avif.length} widths)`);
}
await writeFile(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`✔ ${files.length} image(s) → ${path.relative(ROOT, MANIFEST)}`);
