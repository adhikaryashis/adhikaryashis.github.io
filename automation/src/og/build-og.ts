/**
 * `npm run og` — renders an Open Graph share card (1200 × 630 JPEG) for every
 * page of a static export, from the page's own title and description.
 *
 *   node automation/src/og/build-og.ts [--dir apps/web/out]
 *
 * Runs automatically after `next build` in apps/web/scripts/build.ts. Cards
 * are written to `<dir>/og/<route>.jpg` (and `<dir>/og/default.jpg` from the
 * home page), matching `ogImagePath()` in apps/web/src/lib/seo.ts. Each card
 * must stay ≤ 150 KB; the run fails otherwise.
 */
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';
import opentype from 'opentype.js';
import sharp from 'sharp';
import { isPlaceholder } from '../brand-check/brand-check.ts';
import { REPO_ROOT, fromRepoPath } from '../pipeline/paths.ts';
import {
  cardSlug,
  pageFacts,
  renderCardSvg,
  type CardColors,
  type CardFonts,
  type GlyphFont,
} from './og-card.ts';

const MAX_BYTES = 150 * 1024;
const require = createRequire(import.meta.url);

const { values } = parseArgs({ options: { dir: { type: 'string', default: 'apps/web/out' } } });
const exportDir = path.isAbsolute(values.dir ?? '')
  ? (values.dir as string)
  : fromRepoPath(values.dir ?? 'apps/web/out');

function loadFont(spec: string): GlyphFont {
  const file = require.resolve(spec, { paths: [path.join(REPO_ROOT, 'automation')] });
  const buffer = readFileSync(file);
  return opentype.parse(
    buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  ) as unknown as GlyphFont;
}

const fonts: CardFonts = {
  sans: loadFont('@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-normal.woff'),
  mono: loadFont('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff'),
  serifItalic: loadFont(
    '@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff',
  ),
};

// Brand facts from source (placeholders are never rendered as a name).
const brandSource = readFileSync(fromRepoPath('apps/web/src/brand/brand.config.ts'), 'utf8');
const themeSource = readFileSync(fromRepoPath('apps/web/src/brand/theme.ts'), 'utf8');
const rawName = /identity:\s*\{[\s\S]*?\bname:\s*'([^']*)'/.exec(brandSource)?.[1] ?? '';
const descriptor =
  /descriptor:\s*'([^']*)'/.exec(brandSource)?.[1] ??
  'Interior architecture, design and turnkey execution';
const brandName = rawName && !isPlaceholder(rawName) ? rawName : null;

const colors: CardColors = {
  surface: '#ece8e1',
  ink: '#161513',
  muted: '#48433c',
  line: '#cfc8bd',
  accent: /primary:\s*'(#[0-9a-f]{6})'/i.exec(themeSource)?.[1] ?? '#8a6a46',
  secondary: /secondary:\s*'(#[0-9a-f]{6})'/i.exec(themeSource)?.[1] ?? '#3d4b47',
};

function htmlPages(dir: string, base = dir): string[] {
  const pages: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (['_next', 'og', 'vendor', '404', '_not-found'].includes(entry)) continue;
      pages.push(...htmlPages(full, base));
    } else if (entry === 'index.html') {
      pages.push(path.relative(base, full));
    }
  }
  return pages;
}

const pages = htmlPages(exportDir);
if (!pages.length) {
  console.error(`✖ No exported pages found in ${path.relative(REPO_ROOT, exportDir) || exportDir}`);
  process.exit(1);
}

let written = 0;
let largest = 0;
const failures: string[] = [];
for (const page of pages) {
  const route = `/${path.dirname(page).split(path.sep).join('/')}/`
    .replace(/^\/\.\/$/, '/')
    .replace(/\/+/g, '/');
  const facts = pageFacts(readFileSync(path.join(exportDir, page), 'utf8'));
  if (!facts) {
    failures.push(`${route}: no title found`);
    continue;
  }
  const svg = renderCardSvg(
    { path: route, title: facts.title, description: facts.description, brandName, descriptor },
    fonts,
    colors,
  );
  const jpeg = await sharp(Buffer.from(svg))
    .jpeg({ quality: 84, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toBuffer();
  if (jpeg.byteLength > MAX_BYTES)
    failures.push(`${route}: ${jpeg.byteLength} bytes exceeds ${MAX_BYTES}`);
  const target = path.join(exportDir, 'og', `${cardSlug(route)}.jpg`);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, jpeg);
  largest = Math.max(largest, jpeg.byteLength);
  written += 1;
}

const home = path.join(exportDir, 'og', 'index.jpg');
copyFileSync(home, path.join(exportDir, 'og', 'default.jpg'));

if (failures.length) {
  for (const failure of failures) console.error(`✖ ${failure}`);
  process.exit(1);
}
console.log(`✔ ${written} share cards (largest ${(largest / 1024).toFixed(1)} KB) → og/`);
