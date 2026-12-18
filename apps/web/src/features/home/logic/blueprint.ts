/**
 * One small room, described once and drawn twice: as the SVG floor plan in the
 * Blueprint-to-Reality section and as the extruded 3D volume that rises from
 * it. Metres, Y up, plan in the XZ plane (−Z is north / the back wall).
 */

export interface Box {
  /** Plan extents. */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Vertical extents above the floor. */
  y0: number;
  y1: number;
}

export interface Furniture extends Box {
  id: string;
  /** Plan-only detail lines (cushions, backs) as [x0, z0, x1, z1] segments. */
  details?: Array<[number, number, number, number]>;
}

export interface BlueprintRoom {
  width: number;
  depth: number;
  height: number;
  wall: number;
  /** Wall solids, already split around the door and windows (3D). */
  walls: Box[];
  /** Window openings: [x0, z0, x1, z1] along the wall centreline (plan glazing lines). */
  windows: Array<[number, number, number, number]>;
  door: { hingeX: number; hingeZ: number; width: number };
  furniture: Furniture[];
}

export function buildBlueprintRoom(): BlueprintRoom {
  const width = 6;
  const depth = 4.4;
  const height = 2.9;
  const wall = 0.2;
  const hx = width / 2;
  const hz = depth / 2;
  const sill = 0.9;
  const head = 2.3;
  const doorHead = 2.15;

  // North window x ∈ [−1.0, 1.4]; east window z ∈ [−1.2, 0.6]; south door x ∈ [1.6, 2.5].
  const nw: [number, number] = [-1.0, 1.4];
  const ew: [number, number] = [-1.2, 0.6];
  const door: [number, number] = [1.6, 2.5];

  const N = { z0: -hz - wall, z1: -hz };
  const S = { z0: hz, z1: hz + wall };
  const E = { x0: hx, x1: hx + wall };
  const W = { x0: -hx - wall, x1: -hx };

  const walls: Box[] = [
    // North wall around the window.
    { x0: -hx - wall, x1: nw[0], ...N, y0: 0, y1: height },
    { x0: nw[1], x1: hx + wall, ...N, y0: 0, y1: height },
    { x0: nw[0], x1: nw[1], ...N, y0: 0, y1: sill },
    { x0: nw[0], x1: nw[1], ...N, y0: head, y1: height },
    // South wall around the door.
    { x0: -hx - wall, x1: door[0], ...S, y0: 0, y1: height },
    { x0: door[1], x1: hx + wall, ...S, y0: 0, y1: height },
    { x0: door[0], x1: door[1], ...S, y0: doorHead, y1: height },
    // East wall around the window.
    { ...E, z0: -hz, z1: ew[0], y0: 0, y1: height },
    { ...E, z0: ew[1], z1: hz, y0: 0, y1: height },
    { ...E, z0: ew[0], z1: ew[1], y0: 0, y1: sill },
    { ...E, z0: ew[0], z1: ew[1], y0: head, y1: height },
    // West wall, solid.
    { ...W, z0: -hz, z1: hz, y0: 0, y1: height },
  ];

  const furniture: Furniture[] = [
    {
      id: 'sofa',
      x0: -2.4,
      x1: -0.2,
      z0: 0.95,
      z1: 1.9,
      y0: 0,
      y1: 0.78,
      details: [
        [-2.4, 1.65, -0.2, 1.65],
        [-1.3, 0.95, -1.3, 1.65],
      ],
    },
    { id: 'table', x0: -1.85, x1: -0.75, z0: -0.15, z1: 0.45, y0: 0, y1: 0.4 },
    {
      id: 'chair',
      x0: 0.5,
      x1: 1.3,
      z0: 0.0,
      z1: 0.8,
      y0: 0,
      y1: 0.74,
      details: [[0.5, 0.65, 1.3, 0.65]],
    },
    { id: 'console', x0: -2.95, x1: -2.55, z0: -1.9, z1: -0.4, y0: 0, y1: 0.78 },
    { id: 'dining', x0: 1.4, x1: 2.6, z0: -1.75, z1: -0.75, y0: 0, y1: 0.75 },
  ];

  return {
    width,
    depth,
    height,
    wall,
    walls,
    windows: [
      [nw[0], -hz - wall / 2, nw[1], -hz - wall / 2],
      [hx + wall / 2, ew[0], hx + wall / 2, ew[1]],
    ],
    door: { hingeX: door[0], hingeZ: hz, width: door[1] - door[0] },
    furniture,
  };
}

export type PlanWeight = 'heavy' | 'medium' | 'light' | 'accent';

export interface PlanPath {
  d: string;
  weight: PlanWeight;
}

export interface Plan {
  viewBox: string;
  paths: PlanPath[];
  /** Dimension label anchor (SVG units) and text. */
  dimension: { x: number; y: number; text: string };
}

const fmt = (v: number) => Math.round(v * 10) / 10;

/**
 * SVG plan of the room at `scale` px per metre, centred in a 400 × 250 frame
 * (16:10). Walls are cut at 1.2 m, so only full-height solids are drawn heavy;
 * windows show as double glazing lines and the door as a leaf and swing.
 */
export function blueprintPlan(room: BlueprintRoom, scale = 40): Plan {
  const width = 400;
  const height = 250;
  const cx = width / 2;
  const cy = height / 2 + 8;
  const px = (x: number) => fmt(cx + x * scale);
  const pz = (z: number) => fmt(cy + z * scale);
  const rect = (b: { x0: number; x1: number; z0: number; z1: number }) =>
    `M${px(b.x0)} ${pz(b.z0)}H${px(b.x1)}V${pz(b.z1)}H${px(b.x0)}Z`;

  const paths: PlanPath[] = [];
  for (const wall of room.walls) {
    if (wall.y0 === 0 && wall.y1 === room.height) paths.push({ d: rect(wall), weight: 'heavy' });
  }
  for (const [x0, z0, x1, z1] of room.windows) {
    const horizontal = z0 === z1;
    const o = room.wall / 4;
    const a = horizontal
      ? `M${px(x0)} ${pz(z0 - o)}H${px(x1)}M${px(x0)} ${pz(z0 + o)}H${px(x1)}`
      : `M${px(x0 - o)} ${pz(z0)}V${pz(z1)}M${px(x0 + o)} ${pz(z0)}V${pz(z1)}`;
    paths.push({ d: a, weight: 'medium' });
  }
  const { hingeX, hingeZ, width: dw } = room.door;
  const r = fmt(dw * scale);
  paths.push({
    d: `M${px(hingeX)} ${pz(hingeZ)}V${pz(hingeZ - dw)}`,
    weight: 'medium',
  });
  paths.push({
    d: `M${px(hingeX)} ${pz(hingeZ - dw)}A${r} ${r} 0 0 1 ${px(hingeX + dw)} ${pz(hingeZ)}`,
    weight: 'accent',
  });
  for (const item of room.furniture) {
    paths.push({ d: rect(item), weight: 'light' });
    for (const [x0, z0, x1, z1] of item.details ?? []) {
      paths.push({ d: `M${px(x0)} ${pz(z0)}L${px(x1)} ${pz(z1)}`, weight: 'light' });
    }
  }
  // Overall width dimension line above the north wall, with ticks.
  const outer = room.width / 2 + room.wall;
  const dy = pz(-room.depth / 2 - room.wall) - 14;
  paths.push({
    d: `M${px(-outer)} ${dy}H${px(outer)}M${px(-outer)} ${dy - 5}V${dy + 5}M${px(outer)} ${dy - 5}V${dy + 5}`,
    weight: 'light',
  });

  return {
    viewBox: `0 0 ${width} ${height}`,
    paths,
    dimension: { x: cx, y: dy - 5, text: `${(room.width + room.wall * 2).toFixed(2)} m` },
  };
}
