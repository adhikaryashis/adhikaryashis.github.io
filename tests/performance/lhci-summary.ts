/**
 * Summarises the Lighthouse results LHCI left in .lighthouseci/ (median run per
 * URL): category scores, LCP, CLS and TBT. Used to record measured numbers in
 * docs/testing/performance-results.md.
 *
 *   node tests/performance/lhci-summary.ts [.lighthouseci]
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

interface Lhr {
  requestedUrl: string;
  configSettings: { formFactor: string };
  categories: Record<string, { score: number | null }>;
  audits: Record<string, { numericValue?: number }>;
}

const dir = path.resolve(process.argv[2] ?? '.lighthouseci');
const runs = readdirSync(dir)
  .filter((name) => /^lhr-.*\.json$/.test(name))
  .map((name) => JSON.parse(readFileSync(path.join(dir, name), 'utf8')) as Lhr);

const byUrl = new Map<string, Lhr[]>();
for (const run of runs) byUrl.set(run.requestedUrl, [...(byUrl.get(run.requestedUrl) ?? []), run]);

const score = (run: Lhr, id: string) => Math.round((run.categories[id]?.score ?? 0) * 100);
const lines = [
  '| URL | Form | Perf | A11y | BP | SEO | LCP ms | CLS | TBT ms |',
  '|---|---|---|---|---|---|---|---|---|',
];
for (const [url, list] of byUrl) {
  const sorted = [...list].sort((a, b) => score(a, 'performance') - score(b, 'performance'));
  const median = sorted[Math.floor(sorted.length / 2)];
  if (!median) continue;
  const audit = (id: string) => median.audits[id]?.numericValue ?? Number.NaN;
  lines.push(
    `| ${new URL(url).pathname} | ${median.configSettings.formFactor} | ${score(median, 'performance')} | ${score(median, 'accessibility')} | ${score(median, 'best-practices')} | ${score(median, 'seo')} | ${Math.round(audit('largest-contentful-paint'))} | ${audit('cumulative-layout-shift').toFixed(3)} | ${Math.round(audit('total-blocking-time'))} |`,
  );
}
console.log(lines.join('\n'));
