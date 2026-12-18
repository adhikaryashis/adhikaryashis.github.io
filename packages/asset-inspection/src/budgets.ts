import type { BudgetCheck, TierBudget } from '@studio/asset-schema';
import type { Inspection } from './inspect.ts';

/** A value above this fraction of its limit is a warning; above the limit it fails. */
export const WARN_FRACTION = 0.9;

export function budgetStatus(value: number, limit: number): BudgetCheck['status'] {
  if (value > limit) return 'fail';
  if (value > WARN_FRACTION * limit) return 'warn';
  return 'ok';
}

export function maxTextureDimension(inspection: Inspection): number {
  return inspection.textures.items.reduce(
    (max, texture) => Math.max(max, texture.width, texture.height),
    0,
  );
}

function check(metric: string, value: number, limit: number, unit: string): BudgetCheck {
  return { metric, value, limit, status: budgetStatus(value, limit), unit };
}

/**
 * Compares an inspection against a tier budget. `drawCalls` and
 * `estimatedTextureBytes` compare ESTIMATES (see inspect.ts), not measurements.
 */
export function checkBudgets(
  inspection: Inspection,
  budget: TierBudget,
  fileBytes: number,
): BudgetCheck[] {
  return [
    check('fileBytes', fileBytes, budget.maxFileBytes, 'bytes'),
    check('triangles', inspection.geometry.triangles, budget.maxTriangles, 'triangles'),
    check(
      'drawCalls',
      inspection.geometry.drawCallsEstimate,
      budget.maxDrawCalls,
      'draw calls (estimate)',
    ),
    check('materials', inspection.materials.count, budget.maxMaterials, 'materials'),
    check('maxTextureDimension', maxTextureDimension(inspection), budget.maxTextureDimension, 'px'),
    check(
      'estimatedTextureBytes',
      inspection.textures.totalEstimatedGpuBytes,
      budget.maxEstimatedTextureBytes,
      'bytes (estimate)',
    ),
  ];
}

const COMPLEXITY_WEIGHTS = {
  triangles: 0.3,
  drawCalls: 0.25,
  textureMemory: 0.25,
  fileBytes: 0.2,
} as const;

function ratio(value: number, limit: number): number {
  if (!(limit > 0)) return 0;
  return Math.min(1, Math.max(0, value / limit));
}

/**
 * Heuristic 0–100 complexity score relative to the tier budget (higher = heavier).
 * Weighted share of triangles (30 %), estimated draw calls (25 %), estimated
 * texture memory (25 %) and geometry + texture bytes (20 %), each clamped to
 * its budget. Not a performance measurement.
 */
export function complexityScore(inspection: Inspection, budget: TierBudget): number {
  const score =
    100 *
    (COMPLEXITY_WEIGHTS.triangles * ratio(inspection.geometry.triangles, budget.maxTriangles) +
      COMPLEXITY_WEIGHTS.drawCalls *
        ratio(inspection.geometry.drawCallsEstimate, budget.maxDrawCalls) +
      COMPLEXITY_WEIGHTS.textureMemory *
        ratio(inspection.textures.totalEstimatedGpuBytes, budget.maxEstimatedTextureBytes) +
      COMPLEXITY_WEIGHTS.fileBytes *
        ratio(inspection.geometryBytes + inspection.textureBytes, budget.maxFileBytes));
  return Math.min(100, Math.max(0, Math.round(score * 10) / 10));
}
