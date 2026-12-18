import { needsPhysical, physicalParams } from '@studio/three-engine/materials';
import {
  Color,
  DoubleSide,
  type Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type Texture,
} from 'three';
import { swatchTexture } from '@/features/studio/three/materials';
import type { StudioMaterial } from '@/features/studio/types';

/**
 * Materials for the gallery's real-time preview. Library finishes use the
 * same procedural swatch artwork as the Custom Studio (no downloads), with
 * texture repeat in metres (the procedural UVs are box-projected in metres)
 * and the artwork doubling as a subtle bump map. Fixed slots mirror the
 * Blender `FIXED` table in `automation/blender/studio_bpy/materials.py`.
 */

/** Fixed (non-swappable) slots that render with a library finish. */
export const LIBRARY_FIXED_SLOTS: Readonly<Record<string, string>> = { paving: 'travertine' };

interface FixedSpec {
  color: string;
  roughness: number;
  metalness?: number;
  sheen?: number;
  clearcoat?: number;
  emissive?: boolean;
  glass?: boolean;
}

const FIXED: Readonly<Record<string, FixedSpec>> = {
  glass: { color: '#e9f0ee', roughness: 0.03, glass: true },
  light: { color: '#fff4e0', roughness: 0.5, emissive: true },
  planting: { color: '#4f5f3a', roughness: 0.65, sheen: 0.3 },
  bark: { color: '#6b5d4c', roughness: 0.85 },
  ceramic: { color: '#d9d2c5', roughness: 0.45, clearcoat: 0.2 },
  art: { color: '#b9a58a', roughness: 0.9 },
  soil: { color: '#4a3d31', roughness: 0.95 },
  water: { color: '#1c2624', roughness: 0.04, clearcoat: 1 },
};

const BUMP_SCALE: Readonly<Record<string, number>> = {
  stone: 0.6,
  wood: 0.9,
  mineral: 0.5,
  plaster: 0.7,
  textile: 1.4,
  metal: 0.25,
};

export class ViewerMaterials {
  private readonly cache = new Map<string, Material>();
  private readonly textures = new Set<Texture>();
  private emissiveScale = 0;

  private readonly library: ReadonlyMap<string, StudioMaterial>;
  private readonly textureSize: number;

  constructor(library: ReadonlyMap<string, StudioMaterial>, textureSize: number) {
    this.library = library;
    this.textureSize = textureSize;
  }

  /** Material for a slot, given the current slot → material-id selection. */
  resolve(slot: string, selection: Readonly<Record<string, string>>): Material {
    const fixed = FIXED[slot];
    if (fixed) return this.fixed(slot, fixed);
    const id = selection[slot] ?? LIBRARY_FIXED_SLOTS[slot];
    const material = id ? this.library.get(id) : undefined;
    if (!material) return this.fixed(`unknown:${slot}`, { color: '#cfc8bc', roughness: 0.8 });
    return this.libraryMaterial(material);
  }

  /** Scales emissive fixtures with the practical-light level of a lighting preset. */
  setEmissiveScale(practicals: number): void {
    this.emissiveScale = practicals;
    const light = this.cache.get('fixed:light');
    if (light instanceof MeshStandardMaterial)
      light.emissiveIntensity = emissiveIntensity(practicals);
  }

  dispose(): void {
    for (const material of this.cache.values()) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.cache.clear();
    this.textures.clear();
  }

  private fixed(key: string, spec: FixedSpec): Material {
    const cacheKey = `fixed:${key}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    let material: Material;
    if (spec.glass) {
      material = new MeshPhysicalMaterial({
        color: new Color(spec.color),
        roughness: spec.roughness,
        metalness: 0,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: DoubleSide,
        envMapIntensity: 1.2,
      });
    } else if (spec.emissive) {
      material = new MeshStandardMaterial({
        color: new Color(spec.color),
        roughness: spec.roughness,
        emissive: new Color('#ffd9a3'),
        emissiveIntensity: emissiveIntensity(this.emissiveScale),
      });
    } else if (spec.sheen || spec.clearcoat) {
      material = new MeshPhysicalMaterial({
        color: new Color(spec.color),
        roughness: spec.roughness,
        metalness: spec.metalness ?? 0,
        sheen: spec.sheen ?? 0,
        sheenColor: new Color('#9fb07a'),
        clearcoat: spec.clearcoat ?? 0,
        clearcoatRoughness: 0.2,
      });
    } else {
      material = new MeshStandardMaterial({
        color: new Color(spec.color),
        roughness: spec.roughness,
      });
    }
    material.name = cacheKey;
    this.cache.set(cacheKey, material);
    return material;
  }

  private libraryMaterial(source: StudioMaterial): Material {
    const cacheKey = `lib:${source.id}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    const params = physicalParams(source.pbr, source.swatch);
    const map = swatchTexture(source, this.textureSize).clone();
    const repeat = 1 / Math.max(0.1, source.pbr.tileSizeMeters ?? 1);
    map.repeat.set(repeat, repeat);
    map.needsUpdate = true;
    this.textures.add(map);
    const common = {
      map,
      bumpMap: map,
      bumpScale: BUMP_SCALE[source.category] ?? 0.5,
      color: new Color('#ffffff'),
      roughness: params.roughness,
      metalness: params.metalness,
      envMapIntensity: params.envMapIntensity,
    };
    const material = needsPhysical(source.pbr)
      ? new MeshPhysicalMaterial({
          ...common,
          clearcoat: params.clearcoat,
          clearcoatRoughness: params.clearcoatRoughness,
          sheen: params.sheen,
          sheenColor: new Color(params.sheenColor),
          sheenRoughness: params.sheenRoughness,
          anisotropy: params.anisotropy,
        })
      : new MeshStandardMaterial(common);
    material.name = `MAT_${source.id}`;
    this.cache.set(cacheKey, material);
    return material;
  }
}

function emissiveIntensity(practicals: number): number {
  return 0.25 + practicals * 2.2;
}
