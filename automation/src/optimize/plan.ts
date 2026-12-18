/**
 * Pure optimisation planning: texture roles, per-tier texture sizes, LOD ratios and the
 * budget-driven retry schedule. No I/O — unit-tested.
 */
import type { QualityTier, TierBudget } from '@studio/asset-schema';

export type TextureRole = 'color' | 'normal' | 'data';

export interface TierPlan {
  tier: QualityTier | 'light' | 'ultra';
  /** Max texture edge per role (px). */
  maxSize: Record<TextureRole, number>;
  /** meshoptimizer simplify ratio (1 = untouched). */
  simplifyRatio: number;
  lodLevel: 0 | 1 | 2;
  /** Simplify error bound (fraction of mesh extent); default 0.002. */
  simplifyError?: number;
  /** Strip normal maps: the light tier is a fast first view where fine relief is not visible. */
  dropNormalMaps?: boolean;
}

export type TierName = 'light' | 'mobile' | 'high' | 'ultra';

/** Adaptive tiers: light (LOD2) · mobile = balanced (LOD1) · high (LOD0) · ultra (LOD0, 4K hero textures). */
export const BASE_PLANS: Record<TierName, TierPlan> = {
  ultra: {
    tier: 'ultra',
    maxSize: { color: 4096, normal: 2048, data: 2048 },
    simplifyRatio: 1,
    lodLevel: 0,
  },
  high: {
    tier: 'high',
    maxSize: { color: 2048, normal: 1024, data: 1024 },
    simplifyRatio: 1,
    lodLevel: 0,
  },
  mobile: {
    tier: 'mobile',
    maxSize: { color: 1024, normal: 512, data: 512 },
    simplifyRatio: 0.5,
    lodLevel: 1,
  },
  light: {
    tier: 'light',
    maxSize: { color: 512, normal: 256, data: 256 },
    simplifyRatio: 0.2,
    lodLevel: 2,
    simplifyError: 0.01,
    dropNormalMaps: true,
  },
};

/** Halves every texture size `steps` times, never below `floor` px, never above the tier's budget dimension. */
export function scalePlan(
  plan: TierPlan,
  steps: number,
  maxDimension: number,
  floor = 256,
): TierPlan {
  const scale = (size: number) =>
    Math.max(floor, Math.min(maxDimension, Math.floor(size / 2 ** steps)));
  return {
    ...plan,
    maxSize: {
      color: scale(plan.maxSize.color),
      normal: scale(plan.maxSize.normal),
      data: scale(plan.maxSize.data),
    },
  };
}

/** Target size preserving aspect ratio and power-of-two edges, never upscaling. */
export function targetSize(width: number, height: number, maxEdge: number): [number, number] {
  const pot = (value: number) => 2 ** Math.floor(Math.log2(Math.max(1, value)));
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return [Math.max(1, pot(width * scale)), Math.max(1, pot(height * scale))];
}

/** Assigns each texture the most demanding role it is used for (color > normal > data). */
export function resolveRole(slots: string[]): TextureRole {
  if (slots.some((slot) => /baseColor|emissive|sheenColor|specularColor|diffuse/i.test(slot)))
    return 'color';
  if (slots.some((slot) => /normal/i.test(slot))) return 'normal';
  return 'data';
}

/**
 * GitHub warns at 50 MB per file and blocks at 100 MB; this is the only hard size limit.
 * Tier budgets are targets reported in the validation report, not caps.
 */
export const INFRA_MAX_FILE_BYTES = 45 * 1024 * 1024;

/** Retry schedule: shrink textures only while a file breaks the infrastructure limit. */
export function needsAnotherPass(
  bytes: number,
  step: number,
  maxSteps = 3,
  limit = INFRA_MAX_FILE_BYTES,
): boolean {
  return bytes > limit && step < maxSteps;
}

/** Reported, never enforced: is the file within the tier's target? */
export function withinTarget(bytes: number, budget: TierBudget | null): boolean | null {
  return budget ? bytes <= budget.maxFileBytes : null;
}

/**
 * ktx create arguments for baked lightmaps. The input is 8-bit with the sRGB curve, so dark
 * interiors keep precision; UASTC because ETC1S blocks smooth light gradients.
 */
export function ktxLightmapArgs(input: string, output: string): string[] {
  return [
    'create',
    '--generate-mipmap',
    '--threads',
    '4',
    '--format',
    'R8G8B8_SRGB',
    '--assign-tf',
    'srgb',
    '--encode',
    'uastc',
    '--uastc-quality',
    '2',
    '--uastc-rdo',
    '--uastc-rdo-l',
    '1',
    '--zstd',
    '18',
    input,
    output,
  ];
}

/** ktx create arguments per role (KTX-Software ≥ 4.3 `ktx` CLI). */
export function ktxArgs(role: TextureRole, input: string, output: string): string[] {
  const common = ['create', '--generate-mipmap', '--threads', '4'];
  if (role === 'color') {
    return [
      ...common,
      '--format',
      'R8G8B8_SRGB',
      '--assign-tf',
      'srgb',
      '--encode',
      'basis-lz',
      '--clevel',
      '2',
      '--qlevel',
      '128',
      input,
      output,
    ];
  }
  if (role === 'normal') {
    return [
      ...common,
      '--format',
      'R8G8B8_UNORM',
      '--assign-tf',
      'linear',
      '--encode',
      'uastc',
      '--uastc-quality',
      '2',
      '--uastc-rdo',
      '--uastc-rdo-l',
      '3',
      '--zstd',
      '18',
      input,
      output,
    ];
  }
  return [
    ...common,
    '--format',
    'R8G8B8_UNORM',
    '--assign-tf',
    'linear',
    '--encode',
    'basis-lz',
    '--clevel',
    '2',
    '--qlevel',
    '160',
    input,
    output,
  ];
}
