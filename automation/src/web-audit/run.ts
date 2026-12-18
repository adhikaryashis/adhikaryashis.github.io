/**
 * `npm run audit:web` — audits a static export after a build:
 *   - per-route gzip transfer of HTML, JS and CSS against AGENTS.md §5 budgets
 *     (content pages: the approved 150 KB framework exception);
 *   - every lazily-loaded three.js chunk ≤ 320 KB gzip;
 *   - the whole export ≤ 300 MB;
 *   - no third-party resource requests in any HTML page or stylesheet.
 *
 *   node automation/src/web-audit/run.ts [dir] [--base /repo] [--site-url https://…]
 *
 * `dir` defaults to apps/web/out. The base path is inferred from the asset URLs
 * when --base is omitted. The site's own origin (--site-url, else
 * NEXT_PUBLIC_SITE_URL) is not third-party.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { REPO_ROOT } from '../pipeline/paths.ts';
import { appendStepSummary, formatAnnotation, formatBytes } from '../shared/github.ts';
import {
  checkRouteBudget,
  classifyRoute,
  detectBasePath,
  extractPageAssets,
  findThirdPartyInCss,
  findThirdPartyRequests,
  kib,
  looksLikeThreeChunk,
  ROUTE_BUDGETS,
  routeFromHtmlPath,
  SITE_BUDGET,
  THREE_CHUNK_BUDGET,
  toOutputPath,
  type BudgetViolation,
  type RouteSizes,
} from './audit.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    base: { type: 'string' },
    'site-url': { type: 'string' },
  },
});

const outDir = path.resolve(REPO_ROOT, positionals[0] ?? 'apps/web/out');
if (!existsSync(path.join(outDir, 'index.html'))) {
  console.error(
    `✖ audit:web — no static export at ${path.relative(REPO_ROOT, outDir) || '.'}; run a build first.`,
  );
  process.exit(1);
}

function* walk(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else yield full;
  }
}

const gzipCache = new Map<string, number>();
function gzipSize(file: string): number {
  let size = gzipCache.get(file);
  if (size === undefined) {
    size = gzipSync(readFileSync(file)).length;
    gzipCache.set(file, size);
  }
  return size;
}

const allFiles = [...walk(outDir)];
const htmlFiles = allFiles.filter(
  (f) => f.endsWith('.html') && !path.relative(outDir, f).split(path.sep).includes('_next'),
);

const siteUrl = values['site-url'] ?? process.env.NEXT_PUBLIC_SITE_URL;
const allowedOrigins = new Set<string>();
if (siteUrl) allowedOrigins.add(new URL(siteUrl).origin);

const pages = htmlFiles.map((file) => {
  const html = readFileSync(file, 'utf8');
  return {
    file,
    html,
    route: routeFromHtmlPath(path.relative(outDir, file)),
    assets: extractPageAssets(html),
  };
});
const basePath =
  values.base ?? detectBasePath(pages.flatMap((p) => [...p.assets.scripts, ...p.assets.styles]));

const problems: string[] = [];
const violations: BudgetViolation[] = [];
const rows: RouteSizes[] = [];
const stylesheets = new Set<string>();

for (const page of pages) {
  const sum = (urls: string[], kind: string) => {
    let total = 0;
    for (const url of urls) {
      const relative = toOutputPath(url, basePath, page.route);
      if (relative === null) continue; // external: reported by the third-party check
      const file = path.join(outDir, relative);
      if (!existsSync(file)) {
        problems.push(`${page.route}: ${kind} ${url} is referenced but missing from the export`);
        continue;
      }
      if (kind === 'stylesheet') stylesheets.add(file);
      total += gzipSize(file);
    }
    return total;
  };
  const sizes: RouteSizes = {
    route: page.route,
    html: gzipSize(page.file),
    js: sum(page.assets.scripts, 'script'),
    css: sum(page.assets.styles, 'stylesheet'),
  };
  rows.push(sizes);
  violations.push(...checkRouteBudget(sizes));
  for (const request of findThirdPartyRequests(page.html, allowedOrigins)) {
    problems.push(`${page.route}: third-party request in <${request.tag}>: ${request.url}`);
  }
}

for (const file of stylesheets) {
  for (const url of findThirdPartyInCss(readFileSync(file, 'utf8'), allowedOrigins)) {
    problems.push(`${path.relative(outDir, file)}: third-party url() in CSS: ${url}`);
  }
}

// Lazily-loaded 3D runtime.
const chunkDir = path.join(outDir, '_next', 'static');
const threeChunks = existsSync(chunkDir)
  ? allFiles
      .filter((f) => f.startsWith(chunkDir) && f.endsWith('.js'))
      .filter((f) => looksLikeThreeChunk(readFileSync(f, 'utf8')))
      .map((f) => ({ file: path.relative(outDir, f).split(path.sep).join('/'), gzip: gzipSize(f) }))
  : [];
for (const chunk of threeChunks) {
  if (chunk.gzip > THREE_CHUNK_BUDGET) {
    problems.push(
      `3D chunk ${chunk.file}: ${kib(chunk.gzip)} KiB gzip > ${kib(THREE_CHUNK_BUDGET)} KiB`,
    );
  }
}

const siteBytes = allFiles.reduce((total, f) => total + statSync(f).size, 0);
if (siteBytes > SITE_BUDGET) {
  problems.push(`export size ${formatBytes(siteBytes)} > ${formatBytes(SITE_BUDGET)}`);
}

// ── Report ────────────────────────────────────────────────────────────────────
rows.sort((a, b) => a.route.localeCompare(b.route));
const over = (row: RouteSizes, metric: 'html' | 'js' | 'css') =>
  violations.some((v) => v.route === row.route && v.metric === metric) ? ' ✖' : '';
const table = [
  '| Route | Budget | HTML | JS | CSS |',
  '|---|---|---|---|---|',
  ...rows.map((row) => {
    const budget = ROUTE_BUDGETS[classifyRoute(row.route)];
    return `| \`${row.route}\` | ${budget.label} (JS ≤ ${kib(budget.js)}) | ${kib(row.html)}${over(row, 'html')} | ${kib(row.js)}${over(row, 'js')} | ${kib(row.css)}${over(row, 'css')} |`;
  }),
].join('\n');

const lines = [
  `### Web audit — \`${path.relative(REPO_ROOT, outDir).split(path.sep).join('/')}\``,
  '',
  `Base path: \`${basePath || '/'}\` · ${rows.length} page(s) · export ${formatBytes(siteBytes)} (≤ ${formatBytes(SITE_BUDGET)}). Sizes are KiB gzip; JS excludes \`noModule\` scripts.`,
  '',
  table,
  '',
  threeChunks.length > 0
    ? `3D chunks: ${threeChunks.map((c) => `\`${c.file}\` ${kib(c.gzip)} KiB`).join(', ')} (each ≤ ${kib(THREE_CHUNK_BUDGET)} KiB).`
    : '3D chunks: none found in this export.',
  '',
];
const failures = [
  ...violations.map(
    (v) =>
      `${v.route}: ${v.metric.toUpperCase()} ${kib(v.actual)} KiB gzip > ${kib(v.limit)} KiB (${v.label})`,
  ),
  ...problems,
];
if (failures.length > 0) lines.push('**Failures**', '', ...failures.map((f) => `- ${f}`), '');
appendStepSummary(lines.join('\n'));
console.log(lines.join('\n'));

if (failures.length > 0) {
  for (const failure of failures)
    console.error(formatAnnotation('error', `audit:web — ${failure}`));
  process.exit(1);
}
console.log(`✔ audit:web — ${rows.length} page(s) within budget, no third-party requests`);
