import { z } from 'zod';
import type { QualityTier } from './common.ts';

/**
 * Per-tier performance budgets for a single published environment.
 * Values mirror the plan (section R) and docs/testing/performance-budgets.md.
 */
export const tierBudgetSchema = z.object({
  maxFileBytes: z.number().int().positive(),
  maxTriangles: z.number().int().positive(),
  maxDrawCalls: z.number().int().positive(),
  maxMaterials: z.number().int().positive(),
  maxTextureDimension: z.number().int().positive(),
  /** Estimated GPU texture memory (an estimate — never presented as a measurement). */
  maxEstimatedTextureBytes: z.number().int().positive(),
  maxHdrBytes: z.number().int().positive(),
});
export type TierBudget = z.infer<typeof tierBudgetSchema>;

export const assetBudgetsSchema = z.object({
  high: tierBudgetSchema,
  mobile: tierBudgetSchema,
});
export type AssetBudgets = z.infer<typeof assetBudgetsSchema>;

const MB = 1024 * 1024;

export const DEFAULT_ENVIRONMENT_BUDGETS: AssetBudgets = {
  high: {
    maxFileBytes: 8 * MB,
    maxTriangles: 500_000,
    maxDrawCalls: 150,
    maxMaterials: 48,
    maxTextureDimension: 2048,
    maxEstimatedTextureBytes: 256 * MB,
    maxHdrBytes: 1.5 * MB,
  },
  mobile: {
    maxFileBytes: 3.5 * MB,
    maxTriangles: 150_000,
    maxDrawCalls: 60,
    maxMaterials: 32,
    maxTextureDimension: 1024,
    maxEstimatedTextureBytes: 96 * MB,
    maxHdrBytes: 1.5 * MB,
  },
};

/** The homepage hero portal is lighter than a gallery environment. */
export const DEFAULT_HERO_BUDGETS: AssetBudgets = {
  high: {
    ...DEFAULT_ENVIRONMENT_BUDGETS.high,
    maxFileBytes: 2.5 * MB,
    maxTriangles: 250_000,
    maxDrawCalls: 80,
  },
  mobile: {
    ...DEFAULT_ENVIRONMENT_BUDGETS.mobile,
    maxFileBytes: 1.2 * MB,
    maxTriangles: 80_000,
    maxDrawCalls: 40,
  },
};

export function budgetFor(budgets: AssetBudgets, tier: QualityTier): TierBudget {
  return budgets[tier];
}
