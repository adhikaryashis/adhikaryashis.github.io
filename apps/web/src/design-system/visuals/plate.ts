import { createRng, luminance, mixHex, r } from './random';

/**
 * Pure geometry for "architectural plates" — generated one-point-perspective and
 * elevation drawings used as honest placeholders wherever a real render or
 * photograph does not exist yet. Output is a flat list of primitives so the
 * React component stays a trivial mapper and the geometry is unit-testable.
 */

export const PLATE_WIDTH = 1600;
export const PLATE_HEIGHT = 1000;

export type PlateVariant = 'perspective' | 'elevation';

export type PlatePrimitive =
  | { kind: 'polygon'; points: string; fill: string; opacity?: number }
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      fill: string;
      opacity?: number;
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      width: number;
      opacity?: number;
    }
  | { kind: 'circle'; cx: number; cy: number; radius: number; fill: string; opacity?: number };

export interface Plate {
  readonly viewBox: string;
  readonly primitives: readonly PlatePrimitive[];
  /** Ink colour for annotations that sits legibly on the drawing. */
  readonly ink: string;
}

interface PlateOptions {
  seed: string;
  palette: readonly string[];
  variant?: PlateVariant;
}

const pts = (points: Array<[number, number]>) =>
  points.map(([x, y]) => `${r(x)},${r(y)}`).join(' ');

function colour(palette: readonly string[], index: number): string {
  return palette[index % palette.length] ?? '#cccccc';
}

export function buildPlate({ seed, palette, variant = 'perspective' }: PlateOptions): Plate {
  if (palette.length === 0) throw new Error('buildPlate needs at least one palette colour');
  return variant === 'elevation' ? buildElevation(seed, palette) : buildPerspective(seed, palette);
}

function buildPerspective(seed: string, palette: readonly string[]): Plate {
  const rng = createRng(`${seed}:perspective`);
  const W = PLATE_WIDTH;
  const H = PLATE_HEIGHT;

  // Back wall rectangle — its size sets room depth; its offset sets the vanishing point.
  const backW = rng.range(0.4, 0.52) * W;
  const backH = rng.range(0.42, 0.52) * H;
  const cx = W / 2 + rng.range(-0.08, 0.08) * W;
  const horizon = H * rng.range(0.42, 0.5);
  const x0 = cx - backW / 2;
  const x1 = cx + backW / 2;
  const y0 = horizon - backH * 0.55;
  const y1 = horizon + backH * 0.45;

  const floor = colour(palette, 0);
  const accent = colour(palette, 1);
  const wall = colour(palette, 2);
  const textile = colour(palette, 3);
  const metal = colour(palette, 4);
  const dark = '#1b1a18';
  const light = '#fbf8f2';

  const primitives: PlatePrimitive[] = [];
  const wallLuma = luminance(wall);

  // Shell: ceiling, side walls, back wall, floor.
  primitives.push(
    {
      kind: 'polygon',
      points: pts([
        [0, 0],
        [W, 0],
        [x1, y0],
        [x0, y0],
      ]),
      fill: mixHex(wall, light, 0.35),
    },
    {
      kind: 'polygon',
      points: pts([
        [0, 0],
        [x0, y0],
        [x0, y1],
        [0, H],
      ]),
      fill: mixHex(wall, dark, 0.14),
    },
    {
      kind: 'polygon',
      points: pts([
        [W, 0],
        [W, H],
        [x1, y1],
        [x1, y0],
      ]),
      fill: mixHex(wall, dark, 0.07),
    },
    { kind: 'rect', x: r(x0), y: r(y0), width: r(backW), height: r(y1 - y0), fill: wall },
    {
      kind: 'polygon',
      points: pts([
        [0, H],
        [W, H],
        [x1, y1],
        [x0, y1],
      ]),
      fill: floor,
    },
  );

  // Floor joints converging on the vanishing point, plus perspective-spaced courses.
  const jointInk = mixHex(floor, dark, 0.22);
  const joints = rng.int(6, 10);
  for (let i = 1; i < joints; i += 1) {
    const t = i / joints;
    primitives.push({
      kind: 'line',
      x1: r(t * W),
      y1: H,
      x2: r(x0 + t * backW),
      y2: r(y1),
      stroke: jointInk,
      width: 1.5,
      opacity: 0.55,
    });
  }
  const courses = rng.int(4, 7);
  for (let i = 1; i <= courses; i += 1) {
    const t = (i / (courses + 1)) ** 1.8;
    const y = y1 + (H - y1) * t;
    const left = x0 * (1 - (y - y1) / (H - y1));
    const right = x1 + (W - x1) * ((y - y1) / (H - y1));
    primitives.push({
      kind: 'line',
      x1: r(left),
      y1: r(y),
      x2: r(right),
      y2: r(y),
      stroke: jointInk,
      width: 1.2,
      opacity: 0.45,
    });
  }

  // Window opening on the back wall with mullions, and the light it throws.
  const winW = backW * rng.range(0.32, 0.5);
  const winX = x0 + rng.range(0.1, 0.9 - winW / backW) * backW;
  const winTop = y0 + (y1 - y0) * rng.range(0.08, 0.18);
  const winBottom = y1 - (y1 - y0) * rng.range(0, 0.06);
  const sky = mixHex('#dfe6e8', light, 0.4);
  primitives.push({
    kind: 'rect',
    x: r(winX),
    y: r(winTop),
    width: r(winW),
    height: r(winBottom - winTop),
    fill: sky,
  });
  const mullions = rng.int(1, 3);
  for (let i = 1; i <= mullions; i += 1) {
    const mx = winX + (winW * i) / (mullions + 1);
    primitives.push({
      kind: 'line',
      x1: r(mx),
      y1: r(winTop),
      x2: r(mx),
      y2: r(winBottom),
      stroke: mixHex(metal, dark, 0.2),
      width: 5,
    });
  }
  primitives.push({
    kind: 'line',
    x1: r(winX),
    y1: r(winTop),
    x2: r(winX + winW),
    y2: r(winTop),
    stroke: mixHex(metal, dark, 0.2),
    width: 6,
  });

  // Light pool: the window projected onto the floor, widening toward the viewer.
  const spread = rng.range(0.25, 0.45);
  primitives.push({
    kind: 'polygon',
    points: pts([
      [winX, winBottom],
      [winX + winW, winBottom],
      [winX + winW + (winX + winW - cx) * spread * 2.4, H * 0.96],
      [winX + (winX - cx) * spread * 2.4, H * 0.96],
    ]),
    fill: light,
    opacity: 0.22,
  });

  // Ceiling coffers / linear lights.
  const coffers = rng.int(2, 4);
  for (let i = 1; i <= coffers; i += 1) {
    const t = (i / (coffers + 1)) ** 1.6;
    const y = y0 * (1 - t);
    const left = x0 * (1 - t);
    const right = x1 + (W - x1) * t;
    primitives.push({
      kind: 'line',
      x1: r(left),
      y1: r(y),
      x2: r(right),
      y2: r(y),
      stroke: mixHex(wall, dark, 0.18),
      width: 1.5,
      opacity: 0.5,
    });
  }

  // A low furniture block (sofa / table / bench) in front of the back wall.
  const blockW = backW * rng.range(0.45, 0.7);
  const blockX = cx - blockW / 2 + rng.range(-0.1, 0.1) * backW;
  const blockTop = y1 + (H - y1) * rng.range(0.18, 0.28);
  const blockFront = blockTop + (H - y1) * rng.range(0.14, 0.2);
  const depth = (H - y1) * 0.12;
  primitives.push(
    {
      kind: 'polygon',
      points: pts([
        [blockX, blockTop],
        [blockX + blockW, blockTop],
        [blockX + blockW - (blockX + blockW - cx) * 0.08, blockTop - depth],
        [blockX - (blockX - cx) * 0.08, blockTop - depth],
      ]),
      fill: mixHex(textile, light, 0.25),
    },
    {
      kind: 'rect',
      x: r(blockX),
      y: r(blockTop),
      width: r(blockW),
      height: r(blockFront - blockTop),
      fill: mixHex(textile, dark, 0.08),
    },
    {
      kind: 'rect',
      x: r(blockX),
      y: r(blockFront),
      width: r(blockW),
      height: 10,
      fill: mixHex(floor, dark, 0.35),
      opacity: 0.4,
    },
  );

  // Accent element: a vertical panel of the accent material on one side wall.
  const side = rng.next() > 0.5 ? 'left' : 'right';
  const panelT0 = rng.range(0.25, 0.45);
  const panelT1 = panelT0 + rng.range(0.25, 0.4);
  const lerpLeft = (t: number) => [x0 * (1 - t), y0 * (1 - t), y1 + (H - y1) * t] as const;
  const lerpRight = (t: number) => [x1 + (W - x1) * t, y0 * (1 - t), y1 + (H - y1) * t] as const;
  const [ax0, ay0top, ay0bot] = side === 'left' ? lerpLeft(panelT1) : lerpRight(panelT1);
  const [ax1, ay1top, ay1bot] = side === 'left' ? lerpLeft(panelT0) : lerpRight(panelT0);
  primitives.push({
    kind: 'polygon',
    points: pts([
      [ax0, ay0top + (ay0bot - ay0top) * 0.12],
      [ax1, ay1top + (ay1bot - ay1top) * 0.12],
      [ax1, ay1bot],
      [ax0, ay0bot],
    ]),
    fill: accent,
    opacity: 0.92,
  });

  // Pendant: cord from the ceiling and a disc in metal.
  const pendantX = cx + rng.range(-0.3, 0.3) * backW;
  const pendantY = y0 + (y1 - y0) * rng.range(0.35, 0.55);
  primitives.push(
    {
      kind: 'line',
      x1: r(pendantX),
      y1: r(y0 * 0.6),
      x2: r(pendantX),
      y2: r(pendantY),
      stroke: mixHex(metal, dark, 0.4),
      width: 2,
    },
    { kind: 'circle', cx: r(pendantX), cy: r(pendantY), radius: r(rng.range(22, 38)), fill: metal },
  );

  // Construction edges: hairlines on the room's principal edges.
  const edge = mixHex(wall, dark, 0.45);
  for (const [ax, ay, bx, by] of [
    [0, 0, x0, y0],
    [W, 0, x1, y0],
    [0, H, x0, y1],
    [W, H, x1, y1],
  ] as const) {
    primitives.push({
      kind: 'line',
      x1: ax,
      y1: ay,
      x2: r(bx),
      y2: r(by),
      stroke: edge,
      width: 1.5,
      opacity: 0.6,
    });
  }

  return { viewBox: `0 0 ${W} ${H}`, primitives, ink: wallLuma > 0.35 ? '#1b1a18' : '#f4f1ea' };
}

function buildElevation(seed: string, palette: readonly string[]): Plate {
  const rng = createRng(`${seed}:elevation`);
  const W = PLATE_WIDTH;
  const H = PLATE_HEIGHT;
  const floor = colour(palette, 0);
  const joinery = colour(palette, 1);
  const wall = colour(palette, 2);
  const textile = colour(palette, 3);
  const metal = colour(palette, 4);
  const dark = '#1b1a18';
  const light = '#fbf8f2';

  const floorY = H * rng.range(0.8, 0.86);
  const primitives: PlatePrimitive[] = [
    { kind: 'rect', x: 0, y: 0, width: W, height: r(floorY), fill: wall },
    { kind: 'rect', x: 0, y: r(floorY), width: W, height: r(H - floorY), fill: floor },
  ];

  // Joinery run: panels on a module, with a recessed niche.
  const runX = W * rng.range(0.06, 0.14);
  const runW = W * rng.range(0.5, 0.66);
  const runTop = H * rng.range(0.12, 0.22);
  const modules = rng.int(4, 7);
  const moduleW = runW / modules;
  const niche = rng.int(1, modules - 2);
  primitives.push({
    kind: 'rect',
    x: r(runX),
    y: r(runTop),
    width: r(runW),
    height: r(floorY - runTop),
    fill: joinery,
  });
  for (let i = 1; i < modules; i += 1) {
    const x = runX + moduleW * i;
    primitives.push({
      kind: 'line',
      x1: r(x),
      y1: r(runTop),
      x2: r(x),
      y2: r(floorY),
      stroke: mixHex(joinery, dark, 0.35),
      width: 2,
    });
  }
  const nicheTop = runTop + (floorY - runTop) * rng.range(0.3, 0.42);
  const nicheBottom = nicheTop + (floorY - runTop) * rng.range(0.2, 0.28);
  primitives.push(
    {
      kind: 'rect',
      x: r(runX + moduleW * niche + 6),
      y: r(nicheTop),
      width: r(moduleW * 2 - 12),
      height: r(nicheBottom - nicheTop),
      fill: mixHex(joinery, dark, 0.3),
    },
    {
      kind: 'rect',
      x: r(runX + moduleW * niche + 6),
      y: r(nicheTop),
      width: r(moduleW * 2 - 12),
      height: 6,
      fill: light,
      opacity: 0.7,
    },
  );

  // Opening to the right with a view and a textile curtain.
  const openX = runX + runW + W * rng.range(0.05, 0.09);
  const openW = W - openX - W * rng.range(0.06, 0.1);
  const openTop = H * rng.range(0.1, 0.18);
  primitives.push({
    kind: 'rect',
    x: r(openX),
    y: r(openTop),
    width: r(openW),
    height: r(floorY - openTop),
    fill: mixHex('#dfe6e8', light, 0.35),
  });
  const curtainW = openW * rng.range(0.22, 0.34);
  primitives.push({
    kind: 'rect',
    x: r(openX),
    y: r(openTop),
    width: r(curtainW),
    height: r(floorY - openTop),
    fill: textile,
    opacity: 0.95,
  });
  const folds = rng.int(4, 7);
  for (let i = 1; i < folds; i += 1) {
    const x = openX + (curtainW * i) / folds;
    primitives.push({
      kind: 'line',
      x1: r(x),
      y1: r(openTop),
      x2: r(x),
      y2: r(floorY),
      stroke: mixHex(textile, dark, 0.15),
      width: 1.5,
      opacity: 0.6,
    });
  }

  // Skirting shadow line and metal handle rail.
  primitives.push(
    {
      kind: 'line',
      x1: 0,
      y1: r(floorY),
      x2: W,
      y2: r(floorY),
      stroke: mixHex(floor, dark, 0.4),
      width: 3,
    },
    {
      kind: 'line',
      x1: r(runX),
      y1: r(runTop + 40),
      x2: r(runX + runW),
      y2: r(runTop + 40),
      stroke: metal,
      width: 6,
    },
  );

  // Wall sconce light washes.
  const sconceX = openX - W * 0.025;
  primitives.push(
    { kind: 'circle', cx: r(sconceX), cy: r(H * 0.38), radius: 14, fill: metal },
    {
      kind: 'polygon',
      points: pts([
        [sconceX - 10, H * 0.38],
        [sconceX + 10, H * 0.38],
        [sconceX + 70, H * 0.62],
        [sconceX - 70, H * 0.62],
      ]),
      fill: light,
      opacity: 0.25,
    },
  );

  return {
    viewBox: `0 0 ${W} ${H}`,
    primitives,
    ink: luminance(wall) > 0.35 ? '#1b1a18' : '#f4f1ea',
  };
}
