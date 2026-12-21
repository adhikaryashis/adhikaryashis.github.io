/**
 * Output tests: static checks over the exported site(s), run after a build.
 *   npm run build && npm run build:subpath && npm run test:output
 *
 * Every export directory that exists is checked; the root export is required.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectInlineScriptHashes } from '../../../automation/src/csp/csp.ts';
import { allRoutes } from '@/lib/site-map';

const webRoot = path.resolve(import.meta.dirname, '../../../apps/web');
const EXPORTS = [
  { dir: 'out', base: '', required: true },
  { dir: 'out-subpath', base: '/interior-design-website', required: false },
  { dir: 'out-e2e', base: '', required: false },
] as const;

const TEXT_EXT = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.txt',
  '.xml',
  '.webmanifest',
  '.svg',
  '.map',
]);
const SITE_BUDGET_BYTES = 350 * 1024 * 1024;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

/** Absolute, machine-specific paths (Windows drives, user homes, file URLs). */
const MACHINE_PATH_RES: RegExp[] = [
  /\b[A-Za-z]:[\\/]{1,2}(?:Users|Projects|home|Documents|Windows)[\\/]/,
  /(?<![\w.-])\/(?:Users|home)\/[A-Za-z][\w.-]*\//,
  /file:\/\/\/(?:[A-Za-z]:|Users\/|home\/)/,
  /\\\\Users\\\\/,
];

/** Pipeline-only data that must never reach the public site. */
const FORBIDDEN_RES: Array<[string, RegExp]> = [
  ['asset-lab reference', /asset-lab/i],
  ['.blend file reference', /[\w-]\.blend\d?(?![\w(])/],
  [
    'reviewer / approval record field',
    /["']?(?:reviewer|reviewedBy|approvedBy|approval|approvals)["']?\s*:/,
  ],
];

for (const target of EXPORTS) {
  const root = path.join(webRoot, target.dir);
  const present = existsSync(path.join(root, 'index.html'));

  const title = `static export: apps/web/${target.dir}`;
  const body = () => {
    const files = present ? walk(root) : [];
    const rel = (file: string) => path.relative(root, file).split(path.sep).join('/');
    const textFiles = files.filter((file) => TEXT_EXT.has(path.extname(file).toLowerCase()));
    const htmlFiles = files.filter((file) => file.endsWith('.html'));

    it('has .nojekyll, 404.html, robots.txt, sitemap.xml and manifest', () => {
      for (const name of [
        '.nojekyll',
        '404.html',
        'robots.txt',
        'sitemap.xml',
        'manifest.webmanifest',
        'sw.js',
      ]) {
        expect(existsSync(path.join(root, name)), name).toBe(true);
      }
    });

    it('has an index.html for every route in allRoutes(), and the sitemap matches', () => {
      const routes = allRoutes();
      for (const route of routes) {
        expect(existsSync(path.join(root, route, 'index.html')), `${route}index.html`).toBe(true);
      }
      const sitemap = readFileSync(path.join(root, 'sitemap.xml'), 'utf8');
      const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) =>
        new URL(m[1] ?? '').pathname.slice(target.base.length),
      );
      expect([...listed].sort()).toEqual([...routes].sort());
    });

    it('contains no absolute machine paths', () => {
      const hits: string[] = [];
      for (const file of textFiles) {
        const text = readFileSync(file, 'utf8');
        for (const re of MACHINE_PATH_RES) {
          const match = re.exec(text);
          if (match)
            hits.push(
              `${rel(file)}: …${text.slice(Math.max(0, match.index - 30), match.index + 50)}…`,
            );
        }
      }
      expect(hits).toEqual([]);
    });

    it('contains no pipeline-only data (asset-lab, .blend, reviewer/approval records)', () => {
      const hits: string[] = [];
      for (const file of files) {
        if (/asset-lab|\.blend\d?$/i.test(rel(file))) hits.push(`file ${rel(file)}`);
      }
      for (const file of textFiles) {
        const text = readFileSync(file, 'utf8');
        for (const [label, re] of FORBIDDEN_RES) {
          const match = re.exec(text);
          if (match)
            hits.push(
              `${label} in ${rel(file)}: …${text.slice(Math.max(0, match.index - 40), match.index + 40)}…`,
            );
        }
      }
      expect(hits).toEqual([]);
    });

    it('ships no source maps', () => {
      expect(files.filter((file) => file.endsWith('.map')).map(rel)).toEqual([]);
    });

    it('injects one CSP meta per HTML page, first in <head>, hashing every inline script', () => {
      expect(htmlFiles.length).toBeGreaterThan(20);
      for (const file of htmlFiles) {
        const html = readFileSync(file, 'utf8');
        const metas =
          html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/g) ?? [];
        expect(metas.length, `${rel(file)} CSP meta count`).toBe(1);
        expect(html, `${rel(file)} CSP first in head`).toMatch(
          /<head[^>]*><meta http-equiv="Content-Security-Policy"/,
        );
        const policy = /content="([^"]+)"/.exec(metas[0] ?? '')?.[1]?.replace(/&quot;/g, '"') ?? '';
        expect(policy).toMatch(/default-src 'self'/);
        expect(policy).toMatch(/object-src 'none'/);
        expect(policy).not.toMatch(/(?<!wasm-)unsafe-eval|https?:\/\//);
        for (const hash of collectInlineScriptHashes(html)) {
          expect(policy, `${rel(file)} missing ${hash}`).toContain(hash);
        }
      }
    });

    it('keeps every public URL in HTML under the base path', () => {
      const offenders: string[] = [];
      for (const file of htmlFiles) {
        const html = readFileSync(file, 'utf8');
        for (const match of html.matchAll(/\b(?:src|href)="(\/[^"/][^"]*)"/g)) {
          const url = match[1] ?? '';
          if (target.base && !url.startsWith(`${target.base}/`))
            offenders.push(`${rel(file)}: ${url}`);
        }
      }
      expect(offenders).toEqual([]);
    });

    it("resolves every page's og:image to a JPEG file in the export (≤ 150 KB)", () => {
      const problems: string[] = [];
      for (const file of htmlFiles) {
        const html = readFileSync(file, 'utf8');
        const content = /<meta property="og:image" content="([^"]+)"/.exec(html)?.[1];
        if (!content) {
          if (!/404|_not-found/.test(rel(file))) problems.push(`${rel(file)}: no og:image`);
          continue;
        }
        const url = new URL(content.replace(/&amp;/g, '&'));
        if (target.base && !url.pathname.startsWith(`${target.base}/`)) {
          problems.push(`${rel(file)}: og:image outside base path (${url.pathname})`);
          continue;
        }
        const image = path.join(root, decodeURIComponent(url.pathname.slice(target.base.length)));
        if (!existsSync(image)) problems.push(`${rel(file)}: missing ${url.pathname}`);
        else if (statSync(image).size > 150 * 1024)
          problems.push(
            `${rel(file)}: ${url.pathname} is ${Math.round(statSync(image).size / 1024)} KB`,
          );
      }
      expect(problems).toEqual([]);
    });

    it('exports llms.txt as text with no [PLACEHOLDER] tokens', () => {
      const file = path.join(root, 'llms.txt');
      expect(existsSync(file), 'llms.txt').toBe(true);
      const text = readFileSync(file, 'utf8');
      expect(text.startsWith('# ')).toBe(true);
      expect(text).not.toMatch(/<\/?[a-z][^>]*>/i);
      expect(text.match(/\[[A-Z][A-Z0-9 ,—–&'-]*\]/g) ?? []).toEqual([]);
    });

    // Renderers embed the source file's path in stills and videos unless told not to.
    it('has no machine paths inside images or videos', () => {
      const tagged = files
        .filter((file) => /\.(jpe?g|png|webp|avif|mp4|webm)$/i.test(file))
        .filter((file) => {
          const data = readFileSync(file, 'latin1');
          return data.includes('Blender:File') || MACHINE_PATH_RES.some((re) => re.test(data));
        })
        .map(rel);
      expect(tagged).toEqual([]);
    });

    it('stays within the 350 MB whole-site budget', () => {
      const total = files.reduce((sum, file) => sum + statSync(file).size, 0);
      expect(total).toBeLessThanOrEqual(SITE_BUDGET_BYTES);
    });
  };
  // Called directly (not via a detached reference): Vitest's describe needs its receiver.
  if (present) describe(title, body);
  else describe.skip(title, body);

  if (target.required) {
    it(`requires apps/web/${target.dir} (run \`npm run build\` first)`, () => {
      expect(present).toBe(true);
    });
  }
}
