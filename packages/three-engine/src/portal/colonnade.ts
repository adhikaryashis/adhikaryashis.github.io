/**
 * Pure geometry for the hero "architectural portal": a colonnade of nested
 * arch-topped apertures receding along −Z. No three.js import, so the layout
 * is unit-testable in Node and the poster (SVG) and the 3D scene share one
 * source of proportions.
 *
 * The numbers are derived from the SVG poster (`design-system/visuals/portal.ts`):
 * a 1600×1000 poster whose aperture is 0.34 W wide, with the opening top at
 * 0.12 H, the horizon at 0.56 H and each frame 1 / (1 + 0.42·depth) the size of
 * the one before. Reading those as a pinhole camera gives the world values
 * below, so the 3D view lines up with the poster it fades in over.
 */

export const POSTER = {
  width: 1600,
  height: 1000,
  /** Vanishing point, as a fraction of the poster (x from the left, y from the top). */
  focusX: 0.64,
  focusY: 0.56,
  openingWidth: 0.34,
  openingTop: 0.12,
  depthFactor: 0.42,
  wallThickness: 0.18,
  frames: 6,
} as const;

export interface ColonnadeSpec {
  /** Clear width of each aperture, metres. */
  apertureWidth: number;
  /** Vertical field of view the poster corresponds to, degrees. */
  fovDeg: number;
  frames: number;
}

export interface ArchFrame {
  index: number;
  /** Centre of the wall slab's front face along Z (frame 0 at z = 0). */
  z: number;
  /** 0 (nearest) → 1 (farthest); used for tonal variation. */
  depthTone: number;
}

export interface Colonnade {
  apertureWidth: number;
  /** Height of the springing line (where the semicircular head starts). */
  springHeight: number;
  /** Height of the crown (top of the opening). */
  crownHeight: number;
  /** Eye height of the poster camera above the floor. */
  eyeHeight: number;
  /** Camera distance in front of frame 0 that reproduces the poster scale. */
  cameraDistance: number;
  /** Centre-to-centre spacing between frames. */
  spacing: number;
  wallThickness: number;
  wallHalfWidth: number;
  wallHeight: number;
  fovDeg: number;
  frames: ArchFrame[];
}

const DEG = Math.PI / 180;

export function buildColonnade({
  apertureWidth = 3.2,
  fovDeg = 50,
  frames = POSTER.frames,
}: Partial<ColonnadeSpec> = {}): Colonnade {
  if (apertureWidth <= 0) throw new Error('apertureWidth must be positive');
  if (frames < 1) throw new Error('a colonnade needs at least one frame');
  const { width: W, height: H } = POSTER;
  const pxPerMetre = (POSTER.openingWidth * W) / apertureWidth;
  const vy = POSTER.focusY * H;
  const eyeHeight = (H - vy) / pxPerMetre;
  const crownHeight = (H - POSTER.openingTop * H) / pxPerMetre;
  const radius = apertureWidth / 2;
  const springHeight = crownHeight - radius;
  // Focal length in poster pixels for the vertical FOV, then the distance at which
  // one metre spans `pxPerMetre` pixels.
  const focalPx = H / 2 / Math.tan((fovDeg * DEG) / 2);
  const cameraDistance = focalPx / pxPerMetre;
  const spacing = POSTER.depthFactor * cameraDistance;
  const wallThickness = POSTER.wallThickness * spacing;

  const list: ArchFrame[] = [];
  for (let i = 0; i < frames; i += 1) {
    list.push({
      index: i,
      z: i === 0 ? 0 : -i * spacing,
      depthTone: frames === 1 ? 0 : i / (frames - 1),
    });
  }

  return {
    apertureWidth,
    springHeight,
    crownHeight,
    eyeHeight,
    cameraDistance,
    spacing,
    wallThickness,
    // Wide and tall enough that the slab edges never enter the frame, as in the poster.
    wallHalfWidth: 16,
    wallHeight: Math.max(crownHeight + 2, eyeHeight * 2.8),
    fovDeg,
    frames: list,
  };
}

/**
 * Outline of one wall slab with the arched opening notched out of its bottom
 * edge, counter-clockwise in the slab's local XY plane (y = 0 on the floor).
 * A single simple polygon (no hole touching the boundary), so it triangulates
 * cleanly when extruded.
 */
export function slabOutline(colonnade: Colonnade, segments = 24): Array<[number, number]> {
  const { wallHalfWidth: hw, wallHeight: h, apertureWidth, springHeight } = colonnade;
  const r = apertureWidth / 2;
  const points: Array<[number, number]> = [
    [-hw, 0],
    [-r, 0],
  ];
  // Up the left jamb and over the head, left springing (π) → right springing (0).
  for (let s = 0; s <= segments; s += 1) {
    const a = Math.PI - (s / segments) * Math.PI;
    points.push([Math.cos(a) * r, springHeight + Math.sin(a) * r]);
  }
  points.push([r, 0], [hw, 0], [hw, h], [-hw, h]);
  return points;
}

/**
 * Outline of an arch-topped opening, counter-clockwise from the bottom-left
 * corner, in the slab's local XY plane (y = 0 on the floor). The head is a
 * semicircle sampled with `segments` steps.
 */
export function archOutline(
  width: number,
  springHeight: number,
  segments = 24,
): Array<[number, number]> {
  const r = width / 2;
  const points: Array<[number, number]> = [
    [-r, 0],
    [r, 0],
  ];
  for (let s = 0; s <= segments; s += 1) {
    const a = (s / segments) * Math.PI; // 0 → right springing, π → left springing
    points.push([Math.cos(a) * r, springHeight + Math.sin(a) * r]);
  }
  return points;
}
