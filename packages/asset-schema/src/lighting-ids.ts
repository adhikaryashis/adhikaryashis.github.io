/**
 * Lighting preset ids without zod, so client bundles can use them without
 * pulling the schema library. `lighting.ts` builds its schema from this list.
 */
export const LIGHTING_PRESET_IDS = [
  'morning',
  'afternoon',
  'golden-hour',
  'evening',
  'night',
] as const;
export type LightingPresetId = (typeof LIGHTING_PRESET_IDS)[number];
