import library from '../../../../assets/materials/library.json';
import type { StudioMaterial } from '@/features/studio/types';
import { materials } from './materials';

/**
 * Minimal per-material data for the 3D islands (Custom Studio and the gallery
 * viewer): catalogue copy + the 3D library's PBR values. Server-side only —
 * pages pass the result to client islands as plain props.
 */
export function renderMaterials(): StudioMaterial[] {
  const pbrById = new Map(library.map((entry) => [entry.id, entry.pbr]));
  return materials.flatMap((material) => {
    const pbr = pbrById.get(material.id);
    return pbr
      ? [
          {
            id: material.id,
            label: material.label,
            category: material.category,
            swatch: material.swatch,
            vein: material.vein,
            pattern: material.pattern,
            pbr,
          },
        ]
      : [];
  });
}
