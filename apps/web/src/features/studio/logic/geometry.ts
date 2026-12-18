import { CUSTOM_ITEM_TYPE, furniture } from './catalog';
import type { ModelDimensions } from './custom';
import {
  centroid,
  footprintCorners,
  footprintInside,
  outlineEdges,
  pointInPolygon,
  sampleOutline,
  boundsOf,
  type Outline,
  type Vec2,
} from './polygon';

/** Axis-aligned half extents of a footprint rotated by `rotationDeg` about Y. */
export function rotatedHalfExtents(
  width: number,
  depth: number,
  rotationDeg: number,
): { hx: number; hz: number } {
  const a = (rotationDeg * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return { hx: (width / 2) * c + (depth / 2) * s, hz: (width / 2) * s + (depth / 2) * c };
}

export interface Placement {
  x: number;
  z: number;
  rotation: number;
}

export interface Footprint {
  width: number;
  depth: number;
}

export interface PieceShape extends Footprint {
  height: number;
  label: string;
  anchor: 'wall' | 'free';
  layer: 'floor' | 'object';
}

interface ItemLike {
  type: string;
  custom?: (ModelDimensions & { name?: string }) | undefined;
}

/** Size and behaviour of a placed item: a catalogue piece or a visitor's model. */
export function pieceShape(item: ItemLike): PieceShape | undefined {
  if (item.type === CUSTOM_ITEM_TYPE) {
    if (!item.custom) return undefined;
    return {
      width: item.custom.width,
      depth: item.custom.depth,
      height: item.custom.height,
      label: item.custom.name ?? 'Custom model',
      anchor: 'free',
      layer: 'object',
    };
  }
  return furniture(item.type);
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

/** Walls may be touched; this tolerance (m) absorbs rounding to millimetres. */
const TOUCH = 0.004;

/** True when the footprint at `placement` lies inside the room polygon. */
export function fitsInRoom(
  footprint: Footprint,
  placement: Placement,
  polygon: readonly Vec2[],
): boolean {
  const corners = footprintCorners(
    Math.max(0.001, footprint.width - TOUCH),
    Math.max(0.001, footprint.depth - TOUCH),
    placement.x,
    placement.z,
    placement.rotation,
  );
  return footprintInside(corners, polygon);
}

/**
 * Furthest point from `start` (which must fit) towards `target` that still
 * fits, by binary search, rounded to millimetres without leaving the room.
 */
function furthestFit(
  footprint: Footprint,
  start: Placement,
  target: { x: number; z: number },
  polygon: readonly Vec2[],
): Placement {
  const at = (f: number): Placement => ({
    x: start.x + (target.x - start.x) * f,
    z: start.z + (target.z - start.z) * f,
    rotation: start.rotation,
  });
  let low = 0;
  let high = 1;
  if (fitsInRoom(footprint, at(1), polygon)) low = 1;
  else
    for (let i = 0; i < 24; i += 1) {
      const mid = (low + high) / 2;
      if (fitsInRoom(footprint, at(mid), polygon)) low = mid;
      else high = mid;
    }
  for (let back = 0; back < 12; back += 1) {
    const point = at(Math.max(0, low - back * 0.002));
    const rounded = { ...point, x: round3(point.x), z: round3(point.z) };
    if (fitsInRoom(footprint, rounded, polygon)) return rounded;
  }
  return start;
}

/**
 * The fitting position closest to `desired`, searched in rings (for when
 * nothing valid is known). With `isFree`, the closest spot that also passes
 * it wins; the closest fitting spot is the fallback when none does.
 */
export function nearestFit(
  footprint: Footprint,
  desired: Placement,
  polygon: readonly Vec2[],
  isFree?: (placement: Placement) => boolean,
): Placement {
  const bounds = boundsOf(polygon);
  const reach = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const step = 0.1;
  let fallback: Placement | undefined;
  for (let ring = 0; ring * step <= reach; ring += 1) {
    const radius = ring * step;
    const samples = ring === 0 ? 1 : Math.min(72, Math.max(8, ring * 6));
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const candidate = {
        x: round3(desired.x + Math.cos(angle) * radius),
        z: round3(desired.z + Math.sin(angle) * radius),
        rotation: desired.rotation,
      };
      if (!fitsInRoom(footprint, candidate, polygon)) continue;
      if (!isFree || isFree(candidate)) return candidate;
      fallback ??= candidate;
    }
  }
  if (fallback) return fallback;
  // Larger than the room: park it at the centre.
  const centre = centroid(polygon);
  return { x: round3(centre.x), z: round3(centre.z), rotation: desired.rotation };
}

/**
 * Keeps a piece inside the room. A move that would leave the room stops at
 * the wall (binary search from the last valid position, `from`) and slides
 * along it on either axis. Without a valid `from` (the room changed under
 * the piece), the nearest valid spot is used.
 */
export function clampToRoom(
  footprint: Footprint,
  desired: Placement,
  polygon: readonly Vec2[],
  from?: Placement,
): Placement {
  if (fitsInRoom(footprint, desired, polygon))
    return { x: round3(desired.x), z: round3(desired.z), rotation: desired.rotation };
  const start = from && { ...from, rotation: desired.rotation };
  if (!start || !fitsInRoom(footprint, start, polygon))
    return nearestFit(footprint, desired, polygon);
  let current = start;
  let distance = Math.hypot(desired.x - current.x, desired.z - current.z);
  for (let pass = 0; pass < 4; pass += 1) {
    const options = [
      furthestFit(footprint, current, desired, polygon),
      furthestFit(footprint, current, { x: desired.x, z: current.z }, polygon),
      furthestFit(footprint, current, { x: current.x, z: desired.z }, polygon),
    ];
    let best = current;
    let bestDistance = distance;
    for (const option of options) {
      const d = Math.hypot(desired.x - option.x, desired.z - option.z);
      if (d < bestDistance - 1e-4) {
        best = option;
        bestDistance = d;
      }
    }
    if (best === current) break;
    current = best;
    distance = bestDistance;
  }
  return current;
}

export interface Box {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function footprintBox(footprint: Footprint, placement: Placement): Box {
  const { hx, hz } = rotatedHalfExtents(footprint.width, footprint.depth, placement.rotation);
  return {
    minX: placement.x - hx,
    maxX: placement.x + hx,
    minZ: placement.z - hz,
    maxZ: placement.z + hz,
  };
}

export function boxesOverlap(a: Box, b: Box, gap = 0): boolean {
  return (
    a.minX < b.maxX + gap && b.minX < a.maxX + gap && a.minZ < b.maxZ + gap && b.minZ < a.maxZ + gap
  );
}

interface PlacedLike extends ItemLike {
  x: number;
  z: number;
  rotation: number;
}

/** A point well inside the room to search outwards from. */
function interiorPoint(polygon: readonly Vec2[]): Vec2 {
  const centre = centroid(polygon);
  if (pointInPolygon(centre, polygon)) return centre;
  const bounds = boundsOf(polygon);
  for (let ring = 1; ring < 60; ring += 1) {
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const p = {
        x: centre.x + Math.cos(angle) * ring * 0.2,
        z: centre.z + Math.sin(angle) * ring * 0.2,
      };
      if (pointInPolygon(p, polygon)) return p;
    }
  }
  return { x: (bounds.minX + bounds.maxX) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
}

/** Rotation (whole degrees) that turns a piece's front (+Z at 0°) away from a wall with outward normal `n`. */
export function facingAwayFrom(n: Vec2): number {
  const degrees = Math.round((Math.atan2(n.x, -n.z) * 180) / Math.PI);
  return ((degrees % 360) + 360) % 360;
}

/**
 * Finds a free spot for a new piece. Wall pieces go against the straight
 * walls that face the camera's default view first (back walls), turned to
 * face into the room; free pieces spiral out from the room's centre. Rugs
 * ignore (and are ignored by) collisions. Falls back to the nearest valid
 * spot to the centre when the room is full.
 */
export function findFreePlacement(
  definition: Footprint & { anchor: 'wall' | 'free'; layer: 'floor' | 'object' },
  existing: readonly PlacedLike[],
  room: Outline,
): Placement {
  const polygon = sampleOutline(room);
  const obstacles =
    definition.layer === 'floor'
      ? []
      : existing.flatMap((item) => {
          const other = pieceShape(item);
          return other && other.layer === 'object' ? [footprintBox(other, item)] : [];
        });
  const free = (placement: Placement) =>
    fitsInRoom(definition, placement, polygon) &&
    !obstacles.some((box) => boxesOverlap(footprintBox(definition, placement), box, 0.05));

  if (definition.anchor === 'wall') {
    const walls = outlineEdges(room)
      .filter((edge) => !edge.curved && edge.length >= definition.width + 0.1)
      .map((edge) => ({ edge, n: edge.at(0).n }))
      .sort((a, b) => a.n.z - b.n.z || b.edge.length - a.edge.length);
    for (const { edge, n } of walls) {
      const rotation = facingAwayFrom(n);
      // Whole-degree rotation can turn the back slightly into an angled wall.
      const error = Math.abs(rotation - (Math.atan2(n.x, -n.z) * 180) / Math.PI) % 360;
      const skew = (Math.min(error, 360 - error) * Math.PI) / 180;
      const inset = definition.depth / 2 + 0.003 + (definition.width / 2) * Math.sin(skew);
      for (let step = 0; step <= 60; step += 1) {
        const offset = Math.ceil(step / 2) * 0.25 * (step % 2 ? 1 : -1);
        const s = edge.length / 2 + offset;
        if (s < definition.width / 2 || s > edge.length - definition.width / 2) continue;
        const p = edge.at(s / edge.length).p;
        const candidate = {
          x: round3(p.x - n.x * inset),
          z: round3(p.z - n.z * inset),
          rotation,
        };
        if (free(candidate)) return candidate;
      }
    }
  }
  const centre = interiorPoint(polygon);
  for (let ring = 0; ring <= 30; ring += 1) {
    const radius = ring * 0.3;
    const samples = ring === 0 ? 1 : ring * 6;
    for (let i = 0; i < samples; i += 1) {
      const angle = (i / samples) * Math.PI * 2;
      const candidate = {
        x: round3(centre.x + Math.cos(angle) * radius),
        z: round3(centre.z + Math.sin(angle) * radius),
        rotation: 0,
      };
      if (free(candidate)) return candidate;
    }
  }
  return nearestFit(definition, { x: centre.x, z: centre.z, rotation: 0 }, polygon);
}
