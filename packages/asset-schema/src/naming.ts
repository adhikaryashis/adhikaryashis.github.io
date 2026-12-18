/**
 * Blender → glTF naming conventions. Enforced by the bpy validators, the Node
 * validation CLI and the three.js runtime (which relies on them for exploded
 * views, material slots, hotspots, cameras, lights and room connections).
 * Documented in docs/asset-pipeline/naming-conventions.md.
 */

export const LAYER_IDS = [
  'structure',
  'walls',
  'floor',
  'ceiling',
  'lighting',
  'furniture',
  'decor',
] as const;
export type LayerId = (typeof LAYER_IDS)[number];

export const PREFIX = {
  scene: 'SCN_',
  layer: 'LYR_',
  material: 'MAT_',
  camera: 'CAM_',
  light: 'LGT_',
  hotspot: 'HOT_',
  door: 'DOOR_',
} as const;

const KEBAB = '[a-z0-9]+(?:-[a-z0-9]+)*';

export const NAME_PATTERNS = {
  scene: new RegExp(`^SCN_(${KEBAB})$`),
  layer: new RegExp(`^LYR_(${LAYER_IDS.join('|')})$`),
  /** MAT_<slot>__<variant>, e.g. MAT_floor__travertine */
  material: new RegExp(`^MAT_(${KEBAB})__(${KEBAB})$`),
  camera: new RegExp(`^CAM_(${KEBAB})$`),
  /** LGT_<group>_<name>, e.g. LGT_pendants_dining-01 */
  light: new RegExp(`^LGT_(${KEBAB})_(${KEBAB})$`),
  hotspot: new RegExp(`^HOT_(${KEBAB})$`),
  /** DOOR_<target-environment-id> */
  door: new RegExp(`^DOOR_(${KEBAB})$`),
  lod: /^(.*)_LOD([0-2])$/,
} as const;

export interface ParsedMaterialName {
  slot: string;
  variant: string;
}

export function parseMaterialName(name: string): ParsedMaterialName | null {
  const match = NAME_PATTERNS.material.exec(name);
  return match ? { slot: match[1]!, variant: match[2]! } : null;
}

export function parseLayerName(name: string): LayerId | null {
  const match = NAME_PATTERNS.layer.exec(name);
  return match ? (match[1] as LayerId) : null;
}

export function parseLodName(name: string): { base: string; level: number } | null {
  const match = NAME_PATTERNS.lod.exec(name);
  return match ? { base: match[1]!, level: Number(match[2]) } : null;
}

export function parsePrefixed(
  kind: 'camera' | 'hotspot' | 'door' | 'scene',
  name: string,
): string | null {
  const match = NAME_PATTERNS[kind].exec(name);
  return match ? match[1]! : null;
}

export function parseLightName(name: string): { group: string; name: string } | null {
  const match = NAME_PATTERNS.light.exec(name);
  return match ? { group: match[1]!, name: match[2]! } : null;
}

export type NamedKind = 'layer' | 'material' | 'camera' | 'light' | 'hotspot' | 'door' | 'scene';

/** Classifies a node/material name by its convention prefix (null = unprefixed). */
export function classifyName(name: string): NamedKind | null {
  for (const [kind, prefix] of Object.entries(PREFIX) as Array<[NamedKind, string]>) {
    if (name.startsWith(prefix)) return kind;
  }
  return null;
}

/** Validates a prefixed name against its pattern. Unprefixed names are allowed (returns true). */
export function isConventionalName(name: string): boolean {
  const kind = classifyName(name);
  if (!kind) return true;
  return NAME_PATTERNS[kind].test(name);
}
