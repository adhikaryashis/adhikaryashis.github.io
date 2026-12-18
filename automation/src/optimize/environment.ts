/**
 * Optimises one environment export into four adaptive tiers (light / mobile / high / ultra).
 * Tier budgets are reported targets; only the infrastructure file limit forces texture shrinking.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { EnvironmentDefinition, FileRecord } from '@studio/asset-schema';
import { fileRecord } from '../pipeline/files.ts';
import { REPO_ROOT, assetPaths, fromRepoPath } from '../pipeline/paths.ts';
import { budgetsFor } from '../pipeline/records.ts';
import {
  cleanWorkDir,
  convertLightmaps,
  createIO,
  optimizeTier,
  type TextureOutcome,
} from './optimize.ts';
import { BASE_PLANS, needsAnotherPass, scalePlan, withinTarget, type TierName } from './plan.ts';

export interface TierSummary {
  file: FileRecord;
  passes: number;
  textureSizes: { color: number; normal: number; data: number };
  textures: TextureOutcome;
  instancedBatches: number;
  withinBudget: boolean | null;
}

export interface OptimizeSummary {
  light: TierSummary;
  mobile: TierSummary;
  high: TierSummary;
  ultra: TierSummary;
  /** Baked ray-traced lightmaps written to <optimizedDir>/lightmaps/. */
  lightmaps: string[];
  ktx2: boolean;
}

export async function optimizeEnvironment(
  env: EnvironmentDefinition,
  ktx: string | null,
  log: (message: string) => void = () => {},
  root: string = REPO_ROOT,
): Promise<OptimizeSummary> {
  const paths = assetPaths(env.id, env.version);
  const source = new Uint8Array(await readFile(fromRepoPath(paths.exportFile, root)));
  const io = await createIO();
  const budgets = budgetsFor(env);
  const outDir = fromRepoPath(paths.optimizedDir, root);
  await mkdir(outDir, { recursive: true });
  const work = path.join(root, 'assets', '.work', 'optimize', env.id);
  const results: Partial<OptimizeSummary> = {};
  try {
    const tiers: TierName[] = ['light', 'mobile', 'high', 'ultra'];
    for (const name of tiers) {
      const budget = name === 'high' || name === 'mobile' ? budgets[name] : null;
      const maxDimension = BASE_PLANS[name].maxSize.color;
      let step = 0;
      let plan = scalePlan(BASE_PLANS[name], 0, maxDimension);
      let output = await optimizeTier(io, source, plan, ktx, path.join(work, `${name}-${step}`));
      while (needsAnotherPass(output.bytes.byteLength, step)) {
        step++;
        plan = scalePlan(BASE_PLANS[name], step, maxDimension);
        log(
          `${env.id}/${name}: ${output.bytes.byteLength} B breaks the per-file hosting limit, retrying with textures ≤ ${plan.maxSize.color}px`,
        );
        output = await optimizeTier(io, source, plan, ktx, path.join(work, `${name}-${step}`));
      }
      const file = path.join(outDir, `${name}.glb`);
      await writeFile(file, output.bytes);
      const record = await fileRecord(file, root);
      results[name] = {
        file: record,
        passes: step + 1,
        textureSizes: plan.maxSize,
        textures: output.textures,
        instancedBatches: output.instancedBatches,
        withinBudget: withinTarget(record.bytes, budget),
      };
      log(
        `${env.id}/${name}: ${record.bytes} B (${output.textures.ktx2} KTX2, ${output.textures.webp} WebP textures)`,
      );
    }
    results.lightmaps = await convertLightmaps(
      path.join(path.dirname(fromRepoPath(paths.exportFile, root)), 'lightmaps'),
      path.join(outDir, 'lightmaps'),
      ktx,
      2048,
      path.join(work, 'lightmaps'),
    );
    if (results.lightmaps.length) log(`${env.id}: ${results.lightmaps.length} baked lightmaps`);
  } finally {
    await cleanWorkDir(work);
  }
  const summary = results as OptimizeSummary;
  summary.ktx2 = summary.high.textures.webp === 0 && summary.high.textures.ktx2 > 0;
  return summary;
}
