/**
 * `npm run brand:check` — lists brand values that are still `[PLACEHOLDER]`s.
 * Placeholders are expected until the owner supplies the brand, so this warns
 * and exits 0. Under GitHub Actions it also writes a table to the job summary.
 *
 *   node automation/src/brand-check/run.ts
 */
import { readFileSync } from 'node:fs';
import { appendStepSummary, formatAnnotation } from '../shared/github.ts';
import { fromRepoPath } from '../pipeline/paths.ts';
import { findPlaceholders, renderBrandSummary } from './brand-check.ts';

const CONFIG = 'apps/web/src/brand/brand.config.ts';

const placeholders = findPlaceholders(readFileSync(fromRepoPath(CONFIG), 'utf8'));
appendStepSummary(renderBrandSummary(CONFIG, placeholders));

if (placeholders.length === 0) {
  console.log(`✔ brand:check — no placeholders remain in ${CONFIG}`);
} else {
  console.warn(
    formatAnnotation(
      'warning',
      `brand:check — ${placeholders.length} brand value(s) in ${CONFIG} are still placeholders`,
    ),
  );
  for (const p of placeholders) console.warn(`  ${CONFIG}:${p.line}  ${p.key} = ${p.value}`);
}
