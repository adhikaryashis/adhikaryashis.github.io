import type { PbrValues } from '@studio/three-engine/materials';
import type { SwatchPattern } from '@/design-system/visuals/patterns';
import type { MaterialFamily } from './logic/catalog';

/** Minimal material data handed from the server page to the Studio island. */
export interface StudioMaterial {
  id: string;
  label: string;
  category: MaterialFamily;
  swatch: string;
  vein: string;
  pattern: SwatchPattern;
  pbr: PbrValues;
}
