import { clamp, easeInOut } from '../math/index.ts';
import { POSTER, type Colonnade } from './colonnade.ts';

/**
 * Where the poster's vanishing point lands on screen and which vertical FOV
 * the poster shows, for a viewport of `width × height` CSS pixels. Mirrors
 * `preserveAspectRatio="xMidYMid slice"`: the poster is scaled to cover the
 * viewport and centred, so on a narrow phone the vanishing point drifts right
 * and on an ultra-wide screen the top and bottom are cropped.
 */
export interface PosterFraming {
  /** Vanishing point as a fraction of the viewport (0 = left / top). */
  focusX: number;
  focusY: number;
  /** Vertical field of view of the visible part of the poster, degrees. */
  fovDeg: number;
}

const DEG = Math.PI / 180;

export function posterFraming(width: number, height: number, posterFovDeg: number): PosterFraming {
  if (width <= 0 || height <= 0)
    return { focusX: POSTER.focusX, focusY: POSTER.focusY, fovDeg: posterFovDeg };
  const scale = Math.max(width / POSTER.width, height / POSTER.height);
  const offsetX = (width - POSTER.width * scale) / 2;
  const offsetY = (height - POSTER.height * scale) / 2;
  const focusX = (offsetX + POSTER.focusX * POSTER.width * scale) / width;
  const focusY = (offsetY + POSTER.focusY * POSTER.height * scale) / height;
  const visibleFraction = height / scale / POSTER.height; // ≤ 1
  const fovDeg = (2 * Math.atan(Math.tan((posterFovDeg * DEG) / 2) * visibleFraction)) / DEG;
  return { focusX, focusY, fovDeg };
}

/**
 * `PerspectiveCamera.setViewOffset(width, height, x, y, width, height)` values
 * that move the principal point (the vanishing point of lines along −Z) to
 * `focusX/focusY` of the viewport — an off-axis "lens shift", so the camera
 * keeps looking straight down the colonnade and verticals stay vertical.
 */
export function lensShift(
  width: number,
  height: number,
  focusX: number,
  focusY: number,
): { x: number; y: number } {
  return { x: (0.5 - focusX) * width, y: (0.5 - focusY) * height };
}

export interface DollyOptions {
  /** How many frame spacings past frame 0 the camera travels at progress 1. */
  framesTravelled?: number;
}

/**
 * Scroll progress (0 at the top of the hero, 1 once the hero has scrolled
 * away) → camera Z. Eased at both ends so the move starts and settles gently;
 * values outside 0–1 are clamped. At 0 the camera sits exactly where the
 * poster was "photographed" from.
 */
export function dollyZ(
  progress: number,
  colonnade: Colonnade,
  { framesTravelled = 1.6 }: DollyOptions = {},
): number {
  const start = colonnade.cameraDistance;
  const end = -colonnade.spacing * framesTravelled;
  return start + (end - start) * easeInOut(clamp(progress, 0, 1));
}
