/**
 * Material library PBR values → MeshPhysicalMaterial parameters. Pure: returns
 * a plain object, so the mapping is tested without a WebGL context.
 */

export interface PbrValues {
  color: string;
  roughness: number;
  metalness: number;
  normalScale?: number;
  tileSizeMeters?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenColor?: string;
  sheenRoughness?: number;
  anisotropy?: number;
  anisotropyRotation?: number;
  envMapIntensity?: number;
}

export interface PhysicalParams {
  color: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  sheen: number;
  sheenColor: string;
  sheenRoughness: number;
  anisotropy: number;
  envMapIntensity: number;
}

/** Whether the cheaper MeshStandardMaterial gives the same look (no physical extras). */
export function needsPhysical(pbr: PbrValues): boolean {
  return (pbr.clearcoat ?? 0) > 0 || (pbr.sheen ?? 0) > 0 || (pbr.anisotropy ?? 0) > 0;
}

/**
 * `tint` replaces the library's base colour when the library stores white
 * (texture-driven materials): procedural textures carry the real tone.
 */
export function physicalParams(pbr: PbrValues, tint?: string): PhysicalParams {
  const color = tint && pbr.color.toLowerCase() === '#ffffff' ? tint : pbr.color;
  return {
    color,
    roughness: pbr.roughness,
    metalness: pbr.metalness,
    clearcoat: pbr.clearcoat ?? 0,
    clearcoatRoughness: pbr.clearcoatRoughness ?? 0,
    sheen: pbr.sheen ?? 0,
    sheenColor: pbr.sheenColor ?? '#ffffff',
    sheenRoughness: pbr.sheenRoughness ?? 1,
    anisotropy: pbr.anisotropy ?? 0,
    envMapIntensity: pbr.envMapIntensity ?? 1,
  };
}

/** Texture repeat for a surface of `sizeMeters` given the material's tile size. */
export function textureRepeat(sizeMeters: number, tileSizeMeters = 1): number {
  return Math.max(0.01, sizeMeters / Math.max(0.01, tileSizeMeters));
}
