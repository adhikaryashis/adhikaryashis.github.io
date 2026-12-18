import { z } from 'zod';
import { hexColorSchema, idSchema, publicPathSchema } from './common.ts';

import { LIGHTING_PRESET_IDS, type LightingPresetId } from './lighting-ids.ts';

export { LIGHTING_PRESET_IDS, type LightingPresetId };
export const lightingPresetIdSchema = z.enum(LIGHTING_PRESET_IDS);

/**
 * A physically motivated lighting condition. The runtime interpolates between
 * presets; baked lightmaps (one per preset) can be supplied by the Blender
 * pipeline and override real-time indirect light when present.
 */
export const lightingPresetSchema = z.object({
  id: lightingPresetIdSchema,
  label: z.string().min(1),
  description: z.string().min(1),
  sun: z.object({
    azimuthDeg: z.number().min(0).max(360),
    elevationDeg: z.number().min(-20).max(90),
    colorTemperatureK: z.number().min(1000).max(40000),
    /** Directional light intensity (three.js physical units are not used; artist scale 0–10). */
    intensity: z.number().min(0).max(10),
  }),
  sky: z.object({
    color: hexColorSchema,
    /** Environment (IBL) intensity multiplier. */
    environmentIntensity: z.number().min(0).max(4),
    environmentRotationDeg: z.number().min(0).max(360).default(0),
  }),
  /** Tone-mapping exposure. */
  exposure: z.number().min(0.05).max(4),
  /** Multiplier applied to practical (LGT_*) fixtures and their emissive materials. */
  practicals: z.number().min(0).max(4),
  /** Ambient fill to keep shadows readable without baked GI. */
  ambient: z.number().min(0).max(2),
});
export type LightingPreset = z.infer<typeof lightingPresetSchema>;

/** Per-environment lighting assets (optional, produced by the Blender pipeline). */
export const environmentLightingAssetsSchema = z.object({
  presetId: lightingPresetIdSchema,
  /** Equirectangular HDR environment map (≤ 1k) for image-based lighting. */
  hdr: publicPathSchema.nullable().default(null),
  /** Baked lightmap (KTX2/WebP) for the whole environment, uv1. */
  lightmap: publicPathSchema.nullable().default(null),
  /** Pre-rendered poster for this condition (fallbacks, LCP, thumbnails). */
  poster: z.string().nullable().default(null),
});

export const lightingIdListSchema = z.array(idSchema);
