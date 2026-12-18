import type { LightingPresetId } from '@studio/asset-schema/lighting-ids';
import type { StudioMaterial } from '@/features/studio/types';

/**
 * Plain, serialisable data handed from the server page to the gallery viewer
 * island. Coordinates are glTF / web space: metres, Y up, -Z = north.
 */

export type Vec3 = [number, number, number];

export type WallSide = 'north' | 'south' | 'east' | 'west';

export interface LayoutOpening {
  wall: WallSide;
  type: 'window' | 'door';
  /** Along the wall from its midpoint (metres). */
  center: number;
  width: number;
  sill: number;
  head: number;
  panes: number;
}

export interface LayoutShell {
  wallThickness: number;
  floorThickness: number;
  /** Shell part → material slot (floor, walls, ceiling, frames). */
  materials: Record<string, string>;
  openings: LayoutOpening[];
}

export interface LayoutItem {
  id: string;
  kind: string;
  layer: string;
  /** Base centre (y = bottom of the item). */
  position: Vec3;
  /** [width, height, depth] in metres. */
  size: Vec3;
  /** Degrees about +Y; 0 = front faces +Z. */
  rotation: number;
  /** Part → material slot. A single-material item uses the `body` part. */
  slots: Record<string, string>;
  params: Record<string, number | string | boolean | number[]>;
  light?: { power: number; kelvin: number };
  exterior: boolean;
}

export interface EnvironmentLayout {
  shell: LayoutShell | null;
  items: LayoutItem[];
}

export interface ViewerViewpoint {
  id: string;
  label: string;
  position: Vec3;
  target: Vec3;
  focalLengthMm: number;
}

export interface ViewerHotspot {
  id: string;
  title: string;
  description: string;
  position: Vec3;
  materialSlot?: string;
  viewpoint?: string;
}

export interface ViewerMaterialSlot {
  id: string;
  label: string;
  options: string[];
  default: string;
}

export interface ViewerLayer {
  id: string;
  label: string;
  explodeOffset: Vec3;
  order: number;
}

export interface ViewerAlternative {
  id: string;
  label: string;
  description: string;
  materials: Record<string, string>;
}

export interface ViewerFile {
  url: string;
  bytes: number;
}

export interface ViewerEnvironment {
  id: string;
  title: string;
  dimensions: { width: number; depth: number; height: number };
  layers: ViewerLayer[];
  materialSlots: ViewerMaterialSlot[];
  lighting: { presets: LightingPresetId[]; default: LightingPresetId };
  viewpoints: ViewerViewpoint[];
  defaultViewpoint: string;
  orbit: {
    target: Vec3;
    minDistance: number;
    maxDistance: number;
    minPolarDeg: number;
    maxPolarDeg: number;
    bounds: { min: Vec3; max: Vec3 };
  };
  hotspots: ViewerHotspot[];
  alternatives: ViewerAlternative[];
  /** Procedural source: the same layout the Blender scene is built from. */
  layout: EnvironmentLayout;
  /** Approved, published GLB tiers (absolute URLs incl. base path), or null. */
  glb: { light?: ViewerFile; balanced: ViewerFile; high: ViewerFile; ultra?: ViewerFile } | null;
  /** Ray-traced lightmaps baked in Cycles (published environments only). */
  lightmaps: ViewerLightmap[];
  /** Rendered fly-through loops shown before the 3D loads. */
  media: ViewerMedia[];
  /** Materials referenced by the layout and the slot options. */
  materials: StudioMaterial[];
}

export interface ViewerLightmap {
  layer: string;
  preset: 'day' | 'night';
  url: string;
}

export interface ViewerMedia {
  url: string;
  type: 'video/webm' | 'video/mp4';
  width: number;
  bytes: number;
}

/** User choices that drive the scene. */
export interface ViewerSelection {
  lighting: LightingPresetId;
  /** Slot id → material id. */
  materials: Record<string, string>;
  /** 0 = assembled, 1 = fully exploded. */
  explode: number;
}
