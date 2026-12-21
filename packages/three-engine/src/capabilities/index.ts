/**
 * Capability detection and quality tiers. `getInitialQualityTier` is pure (no
 * network, no GPU benchmark, no CDN lookup) so it is deterministic and tested;
 * runtime downgrades happen separately from measured frame times.
 */

export type QualityTier = 'low' | 'medium' | 'high';

export interface DeviceSignals {
  /** navigator.hardwareConcurrency */
  cores?: number | undefined;
  /** navigator.deviceMemory (GB, coarse) */
  deviceMemory?: number | undefined;
  /** navigator.connection.saveData */
  saveData?: boolean | undefined;
  /** navigator.connection.effectiveType */
  effectiveType?: string | undefined;
  /** gl.getParameter(gl.MAX_TEXTURE_SIZE) */
  maxTextureSize?: number | undefined;
  devicePixelRatio?: number | undefined;
  isMobile?: boolean | undefined;
}

export function getInitialQualityTier(signals: DeviceSignals): QualityTier {
  const {
    cores = 4,
    deviceMemory = 4,
    saveData = false,
    effectiveType,
    maxTextureSize = 4096,
    isMobile = false,
  } = signals;
  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') return 'low';
  if (cores <= 2 || deviceMemory <= 2 || maxTextureSize < 4096) return 'low';
  if (isMobile || cores <= 4 || deviceMemory <= 4 || effectiveType === '3g') return 'medium';
  return 'high';
}

export interface TierSettings {
  /** Max device pixel ratio for the renderer. */
  maxDpr: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Procedural texture resolution (px, square). */
  textureSize: number;
  antialias: boolean;
}

export const TIER_SETTINGS: Readonly<Record<QualityTier, TierSettings>> = {
  low: { maxDpr: 1, shadows: false, shadowMapSize: 512, textureSize: 256, antialias: false },
  medium: { maxDpr: 1.5, shadows: true, shadowMapSize: 1024, textureSize: 512, antialias: true },
  high: { maxDpr: 2, shadows: true, shadowMapSize: 2048, textureSize: 1024, antialias: true },
};

/** One step down, used when measured frame times stay high. */
export function downgradeTier(tier: QualityTier): QualityTier {
  return tier === 'high' ? 'medium' : 'low';
}

/** Whether an automatic (non-user-initiated) 3D load is appropriate. */
export function shouldAutoLoad3D(options: {
  webgl: boolean;
  tier: QualityTier;
  reducedMotion: boolean;
  saveData: boolean;
}): boolean {
  return options.webgl && options.tier !== 'low' && !options.reducedMotion && !options.saveData;
}

/* ── Browser probes (not unit-tested; thin wrappers) ─────────────────────── */

interface NavigatorExtras {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
  userAgentData?: { mobile?: boolean };
}

let probedTextureSize: number | undefined;

/** Returns MAX_TEXTURE_SIZE when WebGL2 is available, otherwise null. */
export function probeWebGL2(): number | null {
  if (typeof document === 'undefined') return null;
  // One context per page: each probe would otherwise hold another.
  if (probedTextureSize !== undefined) return probedTextureSize;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return null;
    // No loseContext(): Firefox logs it as a warning, and one idle context costs next to nothing.
    probedTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    return probedTextureSize;
  } catch {
    return null;
  }
}

export function readDeviceSignals(maxTextureSize: number | null): DeviceSignals {
  if (typeof navigator === 'undefined') return {};
  const nav = navigator as Navigator & NavigatorExtras;
  return {
    cores: nav.hardwareConcurrency,
    deviceMemory: nav.deviceMemory,
    saveData: nav.connection?.saveData,
    effectiveType: nav.connection?.effectiveType,
    maxTextureSize: maxTextureSize ?? undefined,
    devicePixelRatio: typeof window === 'undefined' ? 1 : window.devicePixelRatio,
    isMobile:
      nav.userAgentData?.mobile ??
      (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches),
  };
}

/* ── Model tiers (published environments) ─────────────────────────────────── */

/** Download tiers for published environments: light = LOD2, balanced = LOD1, high/ultra = LOD0. */
export type ModelTier = 'light' | 'balanced' | 'high' | 'ultra';
export const MODEL_TIERS: readonly ModelTier[] = ['light', 'balanced', 'high', 'ultra'];

/** Device- and network-aware model tier: scales up on strong hardware, down on weak or metered links. */
export function pickModelTier(signals: DeviceSignals): ModelTier {
  const render = getInitialQualityTier(signals);
  if (render === 'low') return 'light';
  if (render === 'medium') return 'balanced';
  const { cores = 4, deviceMemory = 4, maxTextureSize = 4096, effectiveType } = signals;
  const fastLink = effectiveType === undefined || effectiveType === '4g';
  if (cores >= 8 && deviceMemory >= 8 && maxTextureSize >= 8192 && fastLink) return 'ultra';
  return 'high';
}

/** The file for `tier`, or the nearest lower tier that exists (then the nearest higher). */
export function resolveModelTier<T>(
  files: Partial<Record<ModelTier, T>>,
  tier: ModelTier,
): ModelTier | null {
  const index = MODEL_TIERS.indexOf(tier);
  for (let i = index; i >= 0; i--) if (files[MODEL_TIERS[i]!]) return MODEL_TIERS[i]!;
  for (let i = index + 1; i < MODEL_TIERS.length; i++)
    if (files[MODEL_TIERS[i]!]) return MODEL_TIERS[i]!;
  return null;
}
