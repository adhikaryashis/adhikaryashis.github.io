import { createRng, r, type Rng } from './random';

/**
 * Seeded architectural line drawings for services. Pure: returns stroke paths
 * in a 400×300 frame, styled by weight. Two services sharing a motif get
 * different drawings because the slug seeds every dimension.
 */

export type DrawingMotif =
  | 'section'
  | 'plan'
  | 'axonometric'
  | 'elevation'
  | 'detail'
  | 'perspective'
  | 'gantt'
  | 'material-board';
export type StrokeWeight = 'heavy' | 'medium' | 'light' | 'accent';

export interface DrawingPath {
  d: string;
  weight: StrokeWeight;
}

export interface Drawing {
  viewBox: string;
  paths: DrawingPath[];
}

const W = 400;
const H = 300;

const M = (x: number, y: number) => `M${r(x)} ${r(y)}`;
const L = (x: number, y: number) => `L${r(x)} ${r(y)}`;
const rect = (x: number, y: number, w: number, h: number) => `${M(x, y)}h${r(w)}v${r(h)}h${r(-w)}Z`;

/** Diagonal hatch inside a rectangle (cut material). */
function hatch(x: number, y: number, w: number, h: number, gap: number): string {
  let d = '';
  for (let o = gap; o < w + h; o += gap) {
    const x1 = x + Math.max(0, o - h);
    const y1 = y + Math.min(h, o);
    const x2 = x + Math.min(w, o);
    const y2 = y + Math.max(0, o - w);
    d += `${M(x1, y1)}${L(x2, y2)}`;
  }
  return d;
}

/** Horizontal dimension line with ticks. */
function dimension(x1: number, x2: number, y: number): string {
  return `${M(x1, y)}${L(x2, y)}${M(x1 - 4, y + 4)}${L(x1 + 4, y - 4)}${M(x2 - 4, y + 4)}${L(x2 + 4, y - 4)}${M(x1, y - 8)}${L(x1, y + 8)}${M(x2, y - 8)}${L(x2, y + 8)}`;
}

function section(rng: Rng): DrawingPath[] {
  const floor = rng.range(220, 240);
  const ceil = rng.range(60, 80);
  const left = rng.range(40, 60);
  const right = W - rng.range(40, 60);
  const t = 14;
  const winTop = ceil + rng.range(20, 40);
  const winBot = floor - rng.range(40, 70);
  const drop = rng.range(0.35, 0.6);
  const bulk = left + (right - left) * drop;
  return [
    {
      d:
        rect(left - t, ceil - t, right - left + 2 * t, t) +
        rect(left - t, floor, right - left + 2 * t, t),
      weight: 'heavy',
    },
    {
      d:
        rect(left - t, ceil, t, floor - ceil) +
        `${M(right, ceil)}v${r(winTop - ceil)}h${t}v${r(ceil - winTop)}Z${M(right, winBot)}v${r(floor - winBot)}h${t}v${r(winBot - floor)}Z`,
      weight: 'heavy',
    },
    {
      d:
        hatch(left - t, ceil, t, floor - ceil, 6) +
        hatch(left - t, floor, right - left + 2 * t, t, 8),
      weight: 'light',
    },
    { d: `${M(right + t / 2, winTop)}${L(right + t / 2, winBot)}`, weight: 'medium' },
    { d: `${M(bulk, ceil)}v${r(rng.range(18, 30))}H${r(right)}`, weight: 'medium' },
    {
      d: dimension(left, right, floor + 40) + `${M(right + 36, ceil)}${L(right + 36, floor)}`,
      weight: 'light',
    },
    {
      d: `${M(left + 30, floor)}${L(left + 30, floor - 38)}${L(left + 110, floor - 38)}${L(left + 110, floor)}`,
      weight: 'medium',
    },
    { d: `${M(right - 20, winTop + 10)}${L(left + 40, floor - 4)}`, weight: 'accent' },
  ];
}

function plan(rng: Rng): DrawingPath[] {
  const x0 = 40;
  const y0 = 36;
  const x1 = W - 40;
  const y1 = H - 46;
  const t = 10;
  const split = x0 + (x1 - x0) * rng.range(0.45, 0.62);
  const doorY = y0 + (y1 - y0) * rng.range(0.25, 0.55);
  const door = 34;
  const entryX = x0 + (x1 - x0) * rng.range(0.15, 0.3);
  return [
    {
      d: `${rect(x0, y0, x1 - x0, y1 - y0)}${rect(x0 + t, y0 + t, x1 - x0 - 2 * t, y1 - y0 - 2 * t)}`,
      weight: 'heavy',
    },
    {
      d: `${M(split, y0 + t)}${L(split, doorY)}${M(split, doorY + door)}${L(split, y1 - t)}`,
      weight: 'heavy',
    },
    {
      d: `${M(split, doorY)}${L(split + door, doorY)}${M(split + door, doorY)}A${door} ${door} 0 0 1 ${r(split)} ${r(doorY + door)}`,
      weight: 'light',
    },
    {
      d: `${M(entryX, y1)}${L(entryX, y1 - door)}${M(entryX, y1 - door)}A${door} ${door} 0 0 1 ${r(entryX + door)} ${r(y1)}`,
      weight: 'light',
    },
    {
      d: rect(x0 + 30, y0 + 34, (split - x0) * 0.5, 34) + rect(x0 + 30, y0 + 80, 26, 26),
      weight: 'medium',
    },
    {
      d:
        rect(split + 24, y1 - t - 70, x1 - split - 60, 50) +
        `${M(split + 24, y1 - t - 45)}h${r(x1 - split - 60)}`,
      weight: 'medium',
    },
    { d: dimension(x0, x1, H - 18), weight: 'light' },
    {
      d: `${M(x0 + (split - x0) / 2, y0 + t + 6)}${L(x0 + (split - x0) / 2, y1 - t - 6)}`,
      weight: 'accent',
    },
  ];
}

function axonometric(rng: Rng): DrawingPath[] {
  const cx = W / 2;
  const cy = rng.range(170, 185);
  const a = rng.range(110, 135);
  const b = rng.range(80, 100);
  const h = rng.range(90, 115);
  const p = (u: number, v: number, z: number) =>
    [cx + (u - v) * 0.866, cy + (u + v) * 0.5 - z] as const;
  const pt = (u: number, v: number, z: number) => {
    const [x, y] = p(u, v, z);
    return `${r(x)} ${r(y)}`;
  };
  const floor = `M${pt(-a / 2, -b / 2, 0)}L${pt(a / 2, -b / 2, 0)}L${pt(a / 2, b / 2, 0)}L${pt(-a / 2, b / 2, 0)}Z`;
  const walls = `M${pt(-a / 2, b / 2, 0)}L${pt(-a / 2, b / 2, h)}L${pt(-a / 2, -b / 2, h)}L${pt(a / 2, -b / 2, h)}L${pt(a / 2, -b / 2, 0)}M${pt(-a / 2, -b / 2, 0)}L${pt(-a / 2, -b / 2, h)}`;
  let grid = '';
  for (let i = 1; i < 6; i += 1) {
    const u = -a / 2 + (a * i) / 6;
    grid += `M${pt(u, -b / 2, 0)}L${pt(u, b / 2, 0)}`;
  }
  const bw = a * rng.range(0.3, 0.45);
  const bd = b * 0.3;
  const bh = rng.range(18, 30);
  const block = `M${pt(-bw / 2, 0, bh)}L${pt(bw / 2, 0, bh)}L${pt(bw / 2, bd, bh)}L${pt(-bw / 2, bd, bh)}ZM${pt(-bw / 2, bd, bh)}L${pt(-bw / 2, bd, 0)}L${pt(bw / 2, bd, 0)}L${pt(bw / 2, bd, bh)}M${pt(bw / 2, 0, bh)}L${pt(bw / 2, 0, 0)}L${pt(bw / 2, bd, 0)}`;
  const ow = a * 0.28;
  const opening = `M${pt(-ow / 2, -b / 2, 0)}L${pt(-ow / 2, -b / 2, h * 0.8)}L${pt(ow / 2, -b / 2, h * 0.8)}L${pt(ow / 2, -b / 2, 0)}`;
  const raised = `M${pt(-a / 2, -b / 2, h + 40)}L${pt(a / 2, -b / 2, h + 40)}L${pt(a / 2, b / 2, h + 40)}L${pt(-a / 2, b / 2, h + 40)}Z`;
  return [
    { d: floor + walls, weight: 'heavy' },
    { d: grid, weight: 'light' },
    { d: block + opening, weight: 'medium' },
    { d: raised, weight: 'accent' },
  ];
}

function elevation(rng: Rng): DrawingPath[] {
  const x0 = 30;
  const x1 = W - 30;
  const top = 40;
  const floor = 250;
  const panels = rng.int(4, 6);
  const runW = (x1 - x0) * rng.range(0.55, 0.68);
  const pw = runW / panels;
  let joinery = rect(x0, top + 20, runW, floor - top - 20);
  for (let i = 1; i < panels; i += 1)
    joinery += `${M(x0 + pw * i, top + 20)}${L(x0 + pw * i, floor)}`;
  const niche = rng.int(1, panels - 2);
  const doorX = x0 + runW + 30;
  const doorW = Math.min(70, x1 - doorX - 10);
  return [
    {
      d: `${M(x0 - 10, floor)}${L(x1 + 10, floor)}${M(x0 - 10, top)}${L(x1 + 10, top)}`,
      weight: 'heavy',
    },
    { d: joinery, weight: 'medium' },
    { d: rect(x0 + pw * niche + 6, top + 90, pw * 2 - 12, 50), weight: 'medium' },
    {
      d: rect(doorX, top + 30, doorW, floor - top - 30) + `${M(doorX + doorW - 12, top + 130)}v24`,
      weight: 'medium',
    },
    { d: `${M(x0, floor - 10)}${L(x1, floor - 10)}`, weight: 'light' },
    { d: dimension(x0, x0 + runW, floor + 28), weight: 'light' },
    { d: `${M(x0, top + 52)}${L(x0 + runW, top + 52)}`, weight: 'accent' },
  ];
}

function detail(rng: Rng): DrawingPath[] {
  const x = 70;
  const y = 60;
  const layers = rng.int(3, 5);
  const paths: DrawingPath[] = [];
  let cursor = y;
  let layerD = '';
  let hatchD = '';
  for (let i = 0; i < layers; i += 1) {
    const h = rng.range(18, 34);
    const w = rng.range(170, 230);
    layerD += rect(x, cursor, w, h);
    if (i % 2 === 0) hatchD += hatch(x, cursor, w, h, rng.range(5, 8));
    cursor += h;
  }
  paths.push({ d: layerD, weight: 'heavy' }, { d: hatchD, weight: 'light' });
  const cx = x + 210;
  const cy = y + 20;
  paths.push(
    {
      d: `${M(cx + 34, cy)}A34 34 0 1 0 ${r(cx - 34)} ${r(cy)}A34 34 0 1 0 ${r(cx + 34)} ${r(cy)}`,
      weight: 'accent',
    },
    { d: `${M(cx + 24, cy + 24)}${L(cx + 70, cy + 80)}H${r(cx + 110)}`, weight: 'light' },
    { d: dimension(x, x + 200, cursor + 30), weight: 'light' },
    {
      d: `${M(x - 20, y)}${L(x - 20, cursor)}${M(x - 26, y)}h12${M(x - 26, cursor)}h12`,
      weight: 'light',
    },
  );
  return paths;
}

function perspective(rng: Rng): DrawingPath[] {
  const vx = W / 2 + rng.range(-40, 40);
  const vy = rng.range(130, 150);
  const bx0 = vx - rng.range(70, 90);
  const bx1 = vx + rng.range(70, 90);
  const by0 = vy - rng.range(55, 70);
  const by1 = vy + rng.range(45, 60);
  let rays = '';
  for (let i = 1; i < 7; i += 1) {
    const t = i / 7;
    rays += `${M(t * W, H)}${L(bx0 + t * (bx1 - bx0), by1)}`;
  }
  return [
    {
      d: `${rect(bx0, by0, bx1 - bx0, by1 - by0)}${M(0, 0)}${L(bx0, by0)}${M(W, 0)}${L(bx1, by0)}${M(0, H)}${L(bx0, by1)}${M(W, H)}${L(bx1, by1)}`,
      weight: 'heavy',
    },
    { d: rays, weight: 'light' },
    { d: rect(bx0 + 30, by0 + 16, (bx1 - bx0) * 0.4, by1 - by0 - 16), weight: 'medium' },
    { d: `${M(0, vy)}${L(W, vy)}`, weight: 'accent' },
    {
      d: `${M(vx - 6, vy - 6)}${L(vx + 6, vy + 6)}${M(vx + 6, vy - 6)}${L(vx - 6, vy + 6)}`,
      weight: 'accent',
    },
  ];
}

function gantt(rng: Rng): DrawingPath[] {
  const x0 = 40;
  const x1 = W - 30;
  const rows = rng.int(5, 7);
  const rowH = 200 / rows;
  let grid = '';
  for (let c = 0; c <= 8; c += 1) {
    const x = x0 + ((x1 - x0) * c) / 8;
    grid += `${M(x, 50)}${L(x, 260)}`;
  }
  let bars = '';
  let start = 0;
  for (let i = 0; i < rows; i += 1) {
    const len = rng.range(1.4, 3.2);
    const y = 58 + i * rowH;
    bars += rect(x0 + ((x1 - x0) * start) / 8, y, ((x1 - x0) * len) / 8, rowH * 0.45);
    start = Math.min(8 - 1, start + len * rng.range(0.5, 0.9));
  }
  const milestone = x0 + (x1 - x0) * rng.range(0.6, 0.85);
  return [
    { d: `${M(x0, 50)}${L(x1, 50)}${M(x0, 260)}${L(x1, 260)}`, weight: 'heavy' },
    { d: grid, weight: 'light' },
    { d: bars, weight: 'medium' },
    {
      d: `${M(milestone, 40)}${L(milestone, 270)}${M(milestone - 7, 34)}${L(milestone, 27)}${L(milestone + 7, 34)}${L(milestone, 41)}Z`,
      weight: 'accent',
    },
  ];
}

function materialBoard(rng: Rng): DrawingPath[] {
  const tiles: Array<[number, number, number, number]> = [
    [40, 40, 150, 110],
    [205, 40, 70, 70],
    [290, 40, 70, 150],
    [40, 165, 90, 90],
    [145, 125, 130, 130],
  ];
  const outlines = tiles.map(([x, y, w, h]) => rect(x, y, w, h)).join('');
  const [a, b, c, d, e] = tiles;
  let texture = '';
  if (a)
    for (let i = 0; i < 5; i += 1)
      texture += `${M(a[0], a[1] + 20 + i * 18 + rng.range(-4, 4))}Q${r(a[0] + 75)} ${r(a[1] + 10 + i * 18 + rng.range(-12, 12))} ${r(a[0] + a[2])} ${r(a[1] + 24 + i * 18)}`;
  if (b) texture += hatch(b[0], b[1], b[2], b[3], 6);
  if (c)
    for (let y = c[1] + 8; y < c[1] + c[3]; y += 6) texture += `${M(c[0] + 6, y)}h${r(c[2] - 12)}`;
  if (d)
    for (let i = 0; i < 26; i += 1)
      texture += `${M(d[0] + rng.range(6, d[2] - 6), d[1] + rng.range(6, d[3] - 6))}h1.5`;
  return [
    { d: outlines, weight: 'heavy' },
    { d: texture, weight: 'light' },
    { d: e ? rect(e[0] + 12, e[1] + 12, e[2] - 24, e[3] - 24) : '', weight: 'accent' },
  ];
}

const BUILDERS: Record<DrawingMotif, (rng: Rng) => DrawingPath[]> = {
  section,
  plan,
  axonometric,
  elevation,
  detail,
  perspective,
  gantt,
  'material-board': materialBoard,
};

export function buildDrawing(motif: DrawingMotif, seed: string): Drawing {
  const rng = createRng(`${seed}:${motif}`);
  return { viewBox: `0 0 ${W} ${H}`, paths: BUILDERS[motif](rng).filter((p) => p.d.length > 0) };
}
