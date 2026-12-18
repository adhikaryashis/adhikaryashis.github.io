import { mixHex, r } from './random';

/**
 * Pure geometry for the hero "architectural portal" poster: a colonnade of
 * nested apertures receding to a lit opening, in one-point perspective.
 * This is the LCP element before (and instead of) the 3D hero.
 */

export interface PortalFrame {
  /** Outer polygon of the aperture wall slice (with the opening cut out via evenodd). */
  d: string;
  fill: string;
  /** Inner reveal faces (depth of the wall), lighter on the lit side. */
  reveals: Array<{ d: string; fill: string }>;
}

export interface Portal {
  viewBox: string;
  width: number;
  height: number;
  sky: { from: string; to: string };
  floor: string;
  frames: PortalFrame[];
  /** Light falling through the openings onto the floor. */
  lightPath: string;
  /** Construction lines (floor joints converging on the vanishing point). */
  joints: string;
}

interface PortalOptions {
  width?: number;
  height?: number;
  stone?: string;
  shadow?: string;
  light?: string;
  frames?: number;
  /** Horizontal position of the vanishing point, 0–1 (keeps copy clear on the left). */
  focus?: number;
}

export function buildPortal({
  width = 1600,
  height = 1000,
  stone = '#d9ccb6',
  shadow = '#6f6352',
  light = '#fbf6ec',
  frames = 6,
  focus = 0.64,
}: PortalOptions = {}): Portal {
  const vx = width * focus;
  const vy = height * 0.56;
  const floorY = height;
  // Each frame is the same physical aperture placed further away: scale shrinks by depth.
  const scaleAt = (depth: number) => 1 / (1 + depth * 0.42);
  const out: PortalFrame[] = [];

  for (let i = frames - 1; i >= 0; i -= 1) {
    const s0 = scaleAt(i);
    const s1 = scaleAt(i + 0.18); // wall thickness
    const project = (x: number, y: number, s: number) =>
      [vx + (x - vx) * s, vy + (y - vy) * s] as const;

    // Aperture in "screen space at depth 0": an arch-topped opening.
    const openW = width * 0.34;
    const openTop = height * 0.12;
    const ox0 = vx - openW / 2;
    const ox1 = vx + openW / 2;
    const archR = openW / 2;
    const springY = openTop + archR;

    const outer = [
      project(-width * 0.2, -height * 0.2, s0),
      project(width * 1.2, -height * 0.2, s0),
      project(width * 1.2, floorY, s0),
      project(-width * 0.2, floorY, s0),
    ];
    const [a0x, a0y] = project(ox0, floorY, s0);
    const [a1x, a1y] = project(ox0, springY, s0);
    const [a2x, a2y] = project(ox1, springY, s0);
    const [a3x, a3y] = project(ox1, floorY, s0);
    const rr = archR * s0;

    const tone = i / Math.max(1, frames - 1);
    // Near frames sit in shadow, far frames dissolve into the light.
    const fill =
      tone < 0.5
        ? mixHex(stone, shadow, (0.5 - tone) * 0.55)
        : mixHex(stone, light, (tone - 0.5) * 1.1);
    const d =
      `M${outer.map(([x, y]) => `${r(x)} ${r(y)}`).join('L')}Z` +
      `M${r(a0x)} ${r(a0y)}L${r(a1x)} ${r(a1y)}A${r(rr)} ${r(rr)} 0 0 1 ${r(a2x)} ${r(a2y)}L${r(a3x)} ${r(a3y)}Z`;

    // Reveal faces: left jamb in shadow, right jamb lit.
    const [b0x, b0y] = project(ox0, floorY, s1);
    const [b1x, b1y] = project(ox0, springY, s1);
    const [c0x, c0y] = project(ox1, floorY, s1);
    const [c1x, c1y] = project(ox1, springY, s1);
    const reveals = [
      {
        d: `M${r(a0x)} ${r(a0y)}L${r(a1x)} ${r(a1y)}L${r(b1x)} ${r(b1y)}L${r(b0x)} ${r(b0y)}Z`,
        fill: mixHex(fill, shadow, 0.45),
      },
      {
        d: `M${r(a3x)} ${r(a3y)}L${r(a2x)} ${r(a2y)}L${r(c1x)} ${r(c1y)}L${r(c0x)} ${r(c0y)}Z`,
        fill: mixHex(fill, light, 0.4),
      },
    ];
    out.push({ d, fill, reveals });
  }

  // Light shaft from the far opening onto the floor, widening toward the viewer.
  const far = scaleAt(frames - 1);
  const halfFar = width * 0.17 * far;
  const lightPath = `M${r(vx - halfFar)} ${r(vy + (floorY - vy) * far)}L${r(vx + halfFar)} ${r(vy + (floorY - vy) * far)}L${r(vx + width * 0.24)} ${r(floorY)}L${r(vx - width * 0.1)} ${r(floorY)}Z`;

  let joints = '';
  for (let i = -6; i <= 6; i += 1) {
    joints += `M${r(vx + i * width * 0.09)} ${r(floorY)}L${r(vx)} ${r(vy)}`;
  }

  return {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    sky: { from: light, to: mixHex(stone, light, 0.7) },
    floor: mixHex(stone, shadow, 0.12),
    frames: out,
    lightPath,
    joints,
  };
}
