import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type {
  EnvironmentLayout,
  LayoutItem,
  LayoutOpening,
  LayoutShell,
  Vec3,
  WallSide,
} from './types';

/**
 * Real-time environment builder: a TypeScript port of the Blender templates in
 * `automation/blender/studio_bpy/{furniture,shell}.py`, driven by the same
 * `layout.json`, so the browser preview and the Blender export describe the
 * same room.
 *
 * Part helpers take arguments in the templates' Blender-local convention
 * (X = width, Y = depth with the front at -Y, Z = up) and convert to glTF
 * (x, z, -y) — which lets each builder below read line-for-line like its
 * Python source. Geometry is merged per material slot per item, and UVs are
 * box-projected in metres so texture scale is consistent everywhere.
 */

type BVec = [number, number, number];

/* ── Part collection ─────────────────────────────────────────────────────── */

export class Parts {
  readonly bySlot = new Map<string, BufferGeometry[]>();

  private add(slot: string, source: BufferGeometry): void {
    // Rounded boxes are non-indexed; normalise so every part merges.
    const geometry = source.index ? source.toNonIndexed() : source;
    if (geometry !== source) source.dispose();
    const list = this.bySlot.get(slot);
    if (list) list.push(geometry);
    else this.bySlot.set(slot, [geometry]);
  }

  /** Box of Blender size (x, y=depth, z=height) centred at Blender (x, y, z). */
  box(slot: string, size: BVec, center: BVec, bevel = 0): void {
    const [sx, sy, sz] = size;
    if (sx <= 0 || sy <= 0 || sz <= 0) return;
    const radius = Math.min(bevel, Math.min(sx, sy, sz) / 2 - 1e-4);
    const geometry =
      radius > 0.002 ? new RoundedBoxGeometry(sx, sz, sy, 2, radius) : new BoxGeometry(sx, sz, sy);
    geometry.translate(center[0], center[2], -center[1]);
    this.add(slot, geometry);
  }

  /** Vertical cylinder (or along Blender X) with an optional top radius (frustum). */
  cylinder(
    slot: string,
    radius: number,
    depth: number,
    center: BVec,
    segments = 24,
    radiusTop = radius,
    axis: 'Z' | 'X' = 'Z',
  ): void {
    if (radius <= 0 || depth <= 0) return;
    const geometry = new CylinderGeometry(
      Math.max(radiusTop, 1e-4),
      radius,
      depth,
      Math.max(6, segments),
      1,
    );
    if (axis === 'X') geometry.rotateZ(Math.PI / 2);
    geometry.translate(center[0], center[2], -center[1]);
    this.add(slot, geometry);
  }

  /** Sphere with Blender-axis scale and a deterministic organic jitter. */
  sphere(
    slot: string,
    radius: number,
    center: BVec,
    scale: BVec = [1, 1, 1],
    jitter = 0,
    seed = 1,
  ): void {
    if (radius <= 0) return;
    const geometry = new SphereGeometry(radius, 20, 14);
    if (jitter > 0) jitterSphere(geometry, radius * jitter, seed);
    geometry.scale(scale[0], scale[2], scale[1]);
    geometry.translate(center[0], center[2], -center[1]);
    this.add(slot, geometry);
  }

  /** Box in glTF space (shell geometry). */
  gltfBox(slot: string, center: Vec3, size: Vec3): void {
    const [sx, sy, sz] = size;
    if (sx <= 0 || sy <= 0 || sz <= 0) return;
    const geometry = new BoxGeometry(sx, sy, sz);
    geometry.translate(center[0], center[1], center[2]);
    this.add(slot, geometry);
  }
}

/** Seeded displacement along the normal; duplicate seam vertices move together. */
function jitterSphere(geometry: SphereGeometry, amount: number, seed: number): void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    const n = v.clone().normalize();
    const h = hash3(Math.round(v.x * 1000), Math.round(v.y * 1000), Math.round(v.z * 1000), seed);
    v.addScaledVector(n, (h - 0.5) * 2 * amount);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
}

function hash3(x: number, y: number, z: number, seed: number): number {
  let h =
    Math.imul(x, 374761393) ^
    Math.imul(y, 668265263) ^
    Math.imul(z, 2147483647) ^
    Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Equal cell centres across `length`, centred on 0 (layout.spread). */
export function spread(count: number, length: number, margin = 0): number[] {
  if (count <= 0) return [];
  const usable = length - 2 * margin;
  if (usable <= 0) return [];
  const step = usable / count;
  return Array.from({ length: count }, (_, i) => -usable / 2 + step * (i + 0.5));
}

function fluteCentres(length: number, pitch: number): number[] {
  if (pitch <= 0 || length <= 0) return [];
  const count = Math.floor(length / pitch + 1e-9);
  return spread(count, count * pitch);
}

/* ── Furniture templates (furniture.py) ──────────────────────────────────── */

export interface PracticalSpec {
  kind: 'point' | 'spot';
  /** Blender-local position. */
  local: BVec;
  power: number;
  kelvin: number;
}

type Slots = Record<string, string>;
type Params = Record<string, number | string | boolean>;
type Builder = (
  p: Parts,
  size: Vec3,
  m: Slots,
  params: Params,
  ceiling: number,
) => PracticalSpec[] | void;

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' ? value : fallback;
const pick = (m: Slots, key: string, fallback: string): string =>
  m[key] ?? m[fallback] ?? Object.values(m)[0] ?? 'walls';

function sofa(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  const base = pick(m, 'base', 'body');
  const plinth = 0.08;
  const arm = Math.min(0.2, w * 0.1);
  const seatH = 0.42;
  p.box(base, [w - 0.1, d - 0.1, plinth], [0, 0, plinth / 2], 0.005);
  p.box(body, [w, d, seatH - plinth - 0.12], [0, 0, plinth + (seatH - plinth - 0.12) / 2], 0.04);
  const backD = 0.22;
  p.box(body, [w, backD, h - plinth], [0, d / 2 - backD / 2, plinth + (h - plinth) / 2], 0.06);
  for (const sx of [-1, 1]) {
    p.box(
      body,
      [arm, d, h * 0.82 - plinth],
      [sx * (w / 2 - arm / 2), 0, plinth + (h * 0.82 - plinth) / 2],
      0.06,
    );
  }
  const inner = w - 2 * arm;
  const cushions = Math.max(1, Math.round(inner / 0.95));
  for (const cx of spread(cushions, inner)) {
    p.box(
      body,
      [inner / cushions - 0.02, d - backD - 0.02, 0.14],
      [cx, -backD / 2, seatH - 0.05],
      0.05,
    );
  }
}

function loungeChair(p: Parts, [w, h]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  const base = pick(m, 'base', 'body');
  p.cylinder(base, w * 0.32, 0.02, [0, 0, 0.01], 32);
  p.cylinder(base, 0.035, 0.2, [0, 0, 0.12], 16);
  const seatZ = 0.24;
  p.cylinder(body, w / 2, 0.16, [0, 0, seatZ + 0.08], 40);
  const radius = w / 2 - 0.06;
  for (let angle = 30; angle <= 150; angle += 20) {
    const a = (angle * Math.PI) / 180;
    p.box(
      body,
      [0.24, 0.13, h - seatZ - 0.12],
      [Math.cos(a) * radius, Math.sin(a) * radius, seatZ + 0.12 + (h - seatZ - 0.12) / 2],
      0.05,
    );
  }
  p.cylinder(body, w / 2 - 0.08, 0.1, [0, -0.02, seatZ + 0.2], 32);
}

function chair(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const frame = pick(m, 'frame', 'frame');
  const seat = pick(m, 'seat', 'frame');
  const leg = 0.035;
  const seatH = 0.46;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      p.box(
        frame,
        [leg, leg, seatH - 0.03],
        [sx * (w / 2 - leg), sy * (d / 2 - leg), (seatH - 0.03) / 2],
      );
    }
  }
  p.box(frame, [w - 0.02, d - 0.02, 0.03], [0, 0, seatH - 0.045], 0.006);
  p.box(seat, [w - 0.06, d - 0.08, 0.05], [0, -0.02, seatH + 0.005], 0.02);
  const backH = h - seatH;
  for (const sx of [-1, 1])
    p.box(frame, [leg, leg, backH], [sx * (w / 2 - leg), d / 2 - leg, seatH + backH / 2]);
  p.box(frame, [w - 0.04, 0.03, 0.16], [0, d / 2 - leg, h - 0.1], 0.008);
}

function stool(p: Parts, [w, h]: Vec3, m: Slots): void {
  const frame = pick(m, 'frame', 'frame');
  const seat = pick(m, 'seat', 'frame');
  p.cylinder(frame, w * 0.45, 0.015, [0, 0, 0.0075], 28);
  p.cylinder(frame, 0.025, h - 0.07, [0, 0, (h - 0.07) / 2], 12);
  p.cylinder(frame, w * 0.38, 0.012, [0, 0, h * 0.38], 28);
  p.cylinder(seat, w / 2, 0.07, [0, 0, h - 0.035], 28);
}

function banquette(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const base = pick(m, 'base', 'base');
  const seat = pick(m, 'seat', 'base');
  const baseH = 0.3;
  p.box(base, [w, d, baseH], [0, 0, baseH / 2], 0.01);
  p.box(seat, [w - 0.04, d - 0.24, 0.16], [0, -0.1, baseH + 0.08], 0.04);
  const back = 0.2;
  p.box(base, [w, back, h - baseH], [0, d / 2 - back / 2, baseH + (h - baseH) / 2], 0.01);
  const count = Math.max(1, Math.round(w));
  for (const cx of spread(count, w - 0.04)) {
    p.box(
      seat,
      [w / count - 0.04, 0.12, h - baseH - 0.24],
      [cx, d / 2 - back - 0.06, baseH + 0.16 + (h - baseH - 0.24) / 2],
      0.04,
    );
  }
}

function table(p: Parts, [w, h, d]: Vec3, m: Slots, params: Params): void {
  const top = pick(m, 'top', 'top');
  const legs = pick(m, 'legs', 'top');
  const style = typeof params.base === 'string' ? params.base : 'legs';
  const thickness = style === 'pedestal' ? 0.05 : 0.06;
  if (style === 'pedestal') {
    p.cylinder(top, w / 2, thickness, [0, 0, h - thickness / 2], 40);
    p.cylinder(legs, w * 0.28, 0.02, [0, 0, 0.01], 28);
    p.cylinder(legs, 0.03, h - thickness - 0.02, [0, 0, (h - thickness) / 2 + 0.01], 12);
    return;
  }
  p.box(top, [w, d, thickness], [0, 0, h - thickness / 2], 0.012);
  const legH = h - thickness;
  if (style === 'slab') {
    for (const sx of [-1, 1])
      p.box(legs, [0.08, d * 0.72, legH], [sx * (w / 2 - 0.42), 0, legH / 2], 0.01);
    p.box(legs, [w - 0.9, 0.06, 0.08], [0, 0, legH - 0.12], 0.005);
    return;
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      p.box(legs, [0.06, 0.06, legH], [sx * (w / 2 - 0.1), sy * (d / 2 - 0.1), legH / 2], 0.008);
    }
  }
}

function credenza(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  const plinth = pick(m, 'plinth', 'body');
  const plinthH = 0.08;
  p.box(plinth, [w - 0.12, d - 0.1, plinthH], [0, 0.03, plinthH / 2]);
  const doors = Math.max(2, Math.round(w / 0.6));
  const doorW = w / doors;
  for (const cx of spread(doors, w)) {
    p.box(body, [doorW - 0.004, d, h - plinthH], [cx, 0, plinthH + (h - plinthH) / 2], 0.003);
  }
  p.box(body, [w + 0.01, d + 0.01, 0.025], [0, 0, h - 0.0125], 0.004);
}

function storageWall(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  const niche = pick(m, 'niche', 'body');
  const columns = Math.max(3, Math.round(w / 0.6));
  const colW = w / columns;
  const nicheCols = new Set([Math.floor(columns / 2), Math.floor(columns / 2) + 1]);
  const split = h * 0.62;
  const gap = 0.005;
  const centres = spread(columns, w);
  centres.forEach((cx, index) => {
    if (nicheCols.has(index)) {
      p.box(body, [colW - gap, d, 0.9], [cx, 0, 0.45], 0.003);
      p.box(body, [colW - gap, d, h - split], [cx, 0, split + (h - split) / 2], 0.003);
      return;
    }
    p.box(body, [colW - gap, d, split - gap], [cx, 0, split / 2], 0.003);
    p.box(body, [colW - gap, d, h - split - gap], [cx, 0, split + (h - split) / 2], 0.003);
  });
  const nicheXs = [...nicheCols].map((i) => centres[i] ?? 0);
  const nicheX = nicheXs.reduce((a, b) => a + b, 0) / nicheXs.length;
  const nicheW = colW * nicheCols.size;
  p.box(niche, [nicheW, 0.02, split - 0.9], [nicheX, d / 2 - 0.01, 0.9 + (split - 0.9) / 2]);
  for (const z of [0.9, 0.9 + (split - 0.9) / 2])
    p.box(niche, [nicheW, d - 0.02, 0.025], [nicheX, 0.01, z + 0.0125]);
}

function island(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const base = pick(m, 'base', 'base');
  const top = pick(m, 'top', 'base');
  const topT = 0.05;
  const overhang = 0.3;
  p.box(base, [w - 0.1, d - overhang, 0.08], [0, overhang / 2 + 0.03, 0.04]);
  const cabinetH = h - topT - 0.08;
  const doors = Math.max(2, Math.round(w / 0.6));
  for (const cx of spread(doors, w - 0.04)) {
    p.box(
      base,
      [(w - 0.04) / doors - 0.004, d - overhang, cabinetH],
      [cx, overhang / 2, 0.08 + cabinetH / 2],
      0.003,
    );
  }
  p.box(top, [w, d, topT], [0, 0, h - topT / 2], 0.006);
}

function bar(p: Parts, [w, h, d]: Vec3, m: Slots, params: Params): void {
  const top = pick(m, 'top', 'top');
  const front = pick(m, 'front', 'top');
  const rail = pick(m, 'rail', 'top');
  const topT = 0.06;
  const bodyH = h - topT;
  p.box(front, [w - 0.04, d - 0.1, bodyH], [0, 0.05, bodyH / 2]);
  const pitch = num(params.flutePitch, 0.075);
  for (const cx of fluteCentres(w - 0.06, pitch)) {
    p.cylinder(front, pitch / 2, bodyH - 0.1, [cx, -d / 2 + 0.06, 0.05 + (bodyH - 0.1) / 2], 10);
  }
  p.box(top, [w, d + 0.04, topT], [0, -0.02, h - topT / 2], 0.008);
  p.cylinder(rail, 0.022, w - 0.2, [0, -d / 2 - 0.16, 0.22], 14, 0.022, 'X');
  for (const cx of spread(5, w - 0.4)) p.box(rail, [0.02, 0.18, 0.02], [cx, -d / 2 - 0.08, 0.22]);
}

function backBar(p: Parts, [w, h, d]: Vec3, m: Slots): PracticalSpec[] {
  const frame = pick(m, 'frame', 'frame');
  const bottles = pick(m, 'bottles', 'frame');
  const glow = pick(m, 'glow', 'frame');
  const bays = Math.max(2, Math.round(w / 1.6));
  for (let i = 0; i <= bays; i += 1)
    p.box(frame, [0.04, d, h], [-w / 2 + (i * w) / bays, 0, h / 2]);
  const shelves = [0.95, 1.45, 1.95, 2.45];
  p.box(frame, [w, d, 0.9], [0, 0, 0.45], 0.004);
  for (const z of shelves) {
    p.box(frame, [w, d, 0.025], [0, 0, z]);
    p.box(glow, [w - 0.1, 0.02, 0.012], [0, -d / 2 + 0.05, z - 0.02]);
  }
  p.box(frame, [w, d, 0.04], [0, 0, h - 0.02]);
  shelves.slice(0, 3).forEach((z, level) => {
    spread(Math.floor(w / 0.32), w - 0.3).forEach((x, i) => {
      if ((i + level) % 3 === 0) return;
      const tall = 0.26 + 0.06 * ((i * 7 + level * 3) % 3);
      p.cylinder(bottles, 0.035, tall * 0.72, [x, 0.02, z + 0.0125 + tall * 0.36], 10);
      p.cylinder(bottles, 0.012, tall * 0.28, [x, 0.02, z + 0.0125 + tall * 0.86], 8);
    });
  });
  return [];
}

function column(p: Parts, [w, h]: Vec3, m: Slots): void {
  const shaft = pick(m, 'body', 'body');
  p.box(shaft, [w + 0.14, w + 0.14, 0.12], [0, 0, 0.06], 0.01);
  p.cylinder(shaft, w / 2, h - 0.24, [0, 0, h / 2], 40);
  p.box(shaft, [w + 0.14, w + 0.14, 0.12], [0, 0, h - 0.06], 0.01);
}

function rug(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  p.box(pick(m, 'body', 'body'), [w, d, h], [0, 0, h / 2], Math.min(0.006, h / 2.5));
}

function floorLamp(p: Parts, [w, h]: Vec3, m: Slots, params: Params): PracticalSpec[] {
  const stem = pick(m, 'stem', 'stem');
  const shade = pick(m, 'shade', 'stem');
  p.cylinder(stem, w * 0.42, 0.025, [0, 0, 0.0125], 32);
  p.cylinder(stem, 0.012, h - 0.3, [0, 0, (h - 0.3) / 2], 10);
  p.cylinder(shade, w / 2, 0.3, [0, 0, h - 0.15], 32, w * 0.38);
  return [{ kind: 'point', local: [0, 0, h - 0.18], ...lightOf(params, 30, 2700) }];
}

function pendantGlobe(
  p: Parts,
  [w, h]: Vec3,
  m: Slots,
  params: Params,
  ceiling: number,
): PracticalSpec[] {
  const shade = pick(m, 'shade', 'shade');
  const cable = pick(m, 'cable', 'shade');
  p.sphere(shade, w / 2, [0, 0, h / 2]);
  const drop = Math.max(0.05, ceiling - h);
  p.cylinder(cable, 0.004, drop, [0, 0, h + drop / 2], 6);
  p.cylinder(cable, 0.05, 0.02, [0, 0, ceiling - 0.01], 16);
  return [{ kind: 'point', local: [0, 0, h / 2], ...lightOf(params, 40, 2700) }];
}

function pendantLinear(
  p: Parts,
  [w, h, d]: Vec3,
  m: Slots,
  params: Params,
  ceiling: number,
): PracticalSpec[] {
  const body = pick(m, 'body', 'body');
  const diffuser = pick(m, 'diffuser', 'body');
  p.box(body, [w, d, h], [0, 0, h / 2], 0.006);
  p.box(diffuser, [w - 0.04, d - 0.02, 0.006], [0, 0, -0.002]);
  const drop = Math.max(0.05, ceiling - h);
  for (const sx of [-1, 1]) {
    p.cylinder(body, 0.002, drop, [sx * (w / 2 - 0.1), 0, h + drop / 2], 6);
    p.cylinder(body, 0.03, 0.015, [sx * (w / 2 - 0.1), 0, ceiling - 0.0075], 12);
  }
  return [{ kind: 'spot', local: [0, 0, -0.02], ...lightOf(params, 40, 2700) }];
}

function downlight(p: Parts, [w]: Vec3, m: Slots, params: Params): PracticalSpec[] {
  const trim = pick(m, 'trim', 'trim');
  const lens = pick(m, 'lens', 'trim');
  p.cylinder(trim, w / 2, 0.006, [0, 0, -0.003], 24);
  p.cylinder(lens, w / 2 - 0.02, 0.004, [0, 0, -0.006], 24);
  return [{ kind: 'spot', local: [0, 0, -0.03], ...lightOf(params, 30, 3000) }];
}

function wallLight(p: Parts, [w, h, d]: Vec3, m: Slots, params: Params): PracticalSpec[] {
  const body = pick(m, 'body', 'body');
  const glow = pick(m, 'glow', 'body');
  p.box(body, [w, 0.02, h], [0, d / 2 - 0.01, h / 2]);
  p.cylinder(glow, w / 2, h * 0.7, [0, d / 2 - d * 0.55, h / 2], 20);
  return [{ kind: 'point', local: [0, -d * 0.2, h / 2], ...lightOf(params, 15, 2700) }];
}

function vase(p: Parts, [w, h]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  p.cylinder(body, w * 0.32, h * 0.12, [0, 0, h * 0.06], 20, w * 0.5);
  p.cylinder(body, w * 0.5, h * 0.5, [0, 0, h * 0.37], 20, w * 0.36);
  p.cylinder(body, w * 0.36, h * 0.24, [0, 0, h * 0.74], 20, w * 0.16);
  p.cylinder(body, w * 0.16, h * 0.14, [0, 0, h * 0.93], 20, w * 0.2);
}

function bowl(p: Parts, [w, h]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  p.cylinder(body, w * 0.22, h * 0.25, [0, 0, h * 0.125], 24, w * 0.38);
  p.cylinder(body, w * 0.38, h * 0.75, [0, 0, h * 0.625], 24, w * 0.5);
}

function books(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const body = pick(m, 'body', 'body');
  const count = 4;
  const t = h / count;
  for (let i = 0; i < count; i += 1) {
    const shrink = 0.92 + (0.08 * ((i * 5) % 3)) / 2;
    p.box(body, [w * shrink, d * shrink, t * 0.96], [0.01 * (i % 2), 0, i * t + t / 2], 0.002);
  }
}

const PLANT_BLOBS: readonly [number, number, number, number][] = [
  [0, 0, 0.55, 0.5],
  [0.18, 0.1, 0.35, 0.38],
  [-0.2, -0.12, 0.4, 0.4],
  [0.05, -0.2, 0.75, 0.32],
  [-0.1, 0.2, 0.8, 0.3],
];

function plant(p: Parts, [w, h, d]: Vec3, m: Slots, params: Params): void {
  const foliage = pick(m, 'foliage', 'foliage');
  const hasPot = params.pot !== false && 'pot' in m;
  let base = 0;
  if (hasPot) {
    const potH = Math.min(0.5, h * 0.3);
    p.cylinder(pick(m, 'pot', 'pot'), w * 0.32, potH, [0, 0, potH / 2], 24, w * 0.36);
    if ('soil' in m) p.cylinder(pick(m, 'soil', 'soil'), w * 0.33, 0.01, [0, 0, potH - 0.02], 24);
    base = potH;
  }
  const span = h - base;
  PLANT_BLOBS.forEach(([bx, by, bz, r], i) => {
    p.sphere(
      foliage,
      r * Math.min(w, d) * 0.9,
      [bx * w, by * d, base + bz * span],
      [1, 1, 0.85],
      0.12,
      i + 1,
    );
  });
}

const TREE_BLOBS: readonly [number, number, number, number][] = [
  [0, 0, 0.72, 0.42],
  [0.28, 0.12, 0.66, 0.3],
  [-0.26, -0.1, 0.68, 0.32],
  [0.1, -0.28, 0.8, 0.28],
  [-0.12, 0.26, 0.84, 0.27],
  [0, 0, 0.9, 0.26],
];

function tree(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const trunk = pick(m, 'trunk', 'trunk');
  const canopy = pick(m, 'canopy', 'trunk');
  const trunkH = h * 0.5;
  p.cylinder(trunk, 0.14, trunkH, [0, 0, trunkH / 2], 12, 0.09);
  for (const angle of [20, 150, 260]) {
    const a = (angle * Math.PI) / 180;
    p.cylinder(
      trunk,
      0.06,
      h * 0.3,
      [Math.cos(a) * 0.25, Math.sin(a) * 0.25, trunkH + h * 0.1],
      8,
      0.035,
    );
  }
  TREE_BLOBS.forEach(([bx, by, bz, r], i) => {
    p.sphere(canopy, r * w * 0.8, [bx * w, by * d, bz * h], [1, 1, 0.7], 0.14, i + 11);
  });
}

function artwork(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const canvas = pick(m, 'canvas', 'canvas');
  const frame = pick(m, 'frame', 'canvas');
  const f = 0.03;
  p.box(canvas, [w - 2 * f, d * 0.6, h - 2 * f], [0, 0, h / 2]);
  for (const sx of [-1, 1]) p.box(frame, [f, d, h], [sx * (w / 2 - f / 2), 0, h / 2]);
  for (const sz of [0, 1]) p.box(frame, [w - 2 * f, d, f], [0, 0, f / 2 + sz * (h - f)]);
}

function pool(p: Parts, [w, h, d]: Vec3, m: Slots): void {
  const coping = pick(m, 'coping', 'coping');
  const water = pick(m, 'water', 'coping');
  const c = 0.3;
  p.box(coping, [w + 2 * c, c, h], [0, -(d / 2 + c / 2), h / 2], 0.01);
  p.box(coping, [w + 2 * c, c, h], [0, d / 2 + c / 2, h / 2], 0.01);
  p.box(coping, [c, d, h], [-(w / 2 + c / 2), 0, h / 2], 0.01);
  p.box(coping, [c, d, h], [w / 2 + c / 2, 0, h / 2], 0.01);
  p.box(water, [w, d, h - 0.03], [0, 0, (h - 0.03) / 2]);
}

function lightOf(params: Params, power: number, kelvin: number): { power: number; kelvin: number } {
  return { power: num(params._power, power), kelvin: num(params._kelvin, kelvin) };
}

export const BUILDERS: Readonly<Record<string, Builder>> = {
  // Signature bench: a stone slab cantilevered from the wall on a concealed steel flat (no legs).
  'cantilever-bench': (p, [w, h, d], m, params) => {
    const t = num(params.thickness, 0.11);
    p.box(pick(m, 'body', 'body'), [w, d, t], [0, -0.01, h - t / 2], 0.008);
    p.box(pick(m, 'fixing', 'body'), [w * 0.86, 0.04, 0.012], [0, d / 2, h - t - 0.006]);
  },
  // Signature ceiling: timber ribs across the span, repeated along the length, on two ledges.
  // A faceted preview of the Blender elliptical vault (size = span, rise, length).
  'ribbed-vault': (p, [w, rise, d], m, params) => {
    const ribs = pick(m, 'ribs', 'ribs');
    const pitch = Math.max(0.1, num(params.pitch, 0.4));
    const ribW = num(params.ribWidth, 0.05);
    const ribD = num(params.ribDepth, 0.16);
    const half = w / 2 - 0.3;
    const segments = 8;
    const count = Math.max(2, Math.floor(d / pitch));
    for (let r = 0; r <= count; r++) {
      const y = -d / 2 + (d * r) / count;
      for (let k = 0; k < segments; k++) {
        const a0 = (Math.PI * k) / segments;
        const a1 = (Math.PI * (k + 1)) / segments;
        const x0 = -Math.cos(a0) * half;
        const x1 = -Math.cos(a1) * half;
        const z0 = Math.sin(a0) * rise;
        const z1 = Math.sin(a1) * rise;
        p.box(
          ribs,
          [Math.abs(x1 - x0) + ribW, ribW, Math.abs(z1 - z0) + ribD * 0.5],
          [(x0 + x1) / 2, y, (z0 + z1) / 2],
        );
      }
    }
    p.box(pick(m, 'shell', 'ribs'), [w - 0.6, d, 0.02], [0, 0, rise + 0.01]);
    for (const side of [-1, 1]) {
      p.box(pick(m, 'ledge', 'ribs'), [0.18, d, 0.06], [side * (w / 2 - 0.12), 0, -0.03]);
    }
  },
  box: (p, [w, h, d], m, params) =>
    p.box(pick(m, 'body', 'body'), [w, d, h], [0, 0, h / 2], num(params.bevel, 0)),
  cylinder: (p, [w, h], m, params) => {
    const body = pick(m, 'body', 'body');
    const segments = num(params.segments, 32);
    const bevel = num(params.bevel, 0);
    if (bevel > 0) {
      p.cylinder(body, w / 2, h - 2 * bevel, [0, 0, h / 2], segments);
      p.cylinder(body, w / 2 - bevel, bevel, [0, 0, h - bevel / 2], segments);
      p.cylinder(body, w / 2 - bevel, bevel, [0, 0, bevel / 2], segments);
    } else {
      p.cylinder(body, w / 2, h, [0, 0, h / 2], segments);
    }
  },
  sphere: (p, [w, h, d], m) => p.sphere(pick(m, 'body', 'body'), 0.5, [0, 0, h / 2], [w, d, h]),
  sofa,
  armchair: sofa,
  'lounge-chair': loungeChair,
  chair,
  stool,
  table,
  credenza,
  'storage-wall': storageWall,
  island,
  bar,
  'back-bar': backBar,
  column,
  banquette,
  rug,
  'floor-lamp': floorLamp,
  'pendant-linear': pendantLinear,
  'pendant-globe': pendantGlobe,
  'wall-light': wallLight,
  vase,
  bowl,
  books,
  plant,
  tree,
  artwork,
  'cove-light': (p, [w, h, d], m) => p.box(pick(m, 'body', 'body'), [w, d, h], [0, 0, h / 2]),
  downlight,
  pool,
};

/* ── Room shell (shell.py + geometry.py) ─────────────────────────────────── */

interface Panel {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/** Decomposes a wall into solid panels around its openings (no booleans). */
export function wallPanels(
  length: number,
  height: number,
  openings: readonly LayoutOpening[],
): Panel[] {
  const half = length / 2;
  const ordered = [...openings].sort((a, b) => a.center - a.width / 2 - (b.center - b.width / 2));
  const panels: Panel[] = [];
  let cursor = -half;
  for (const o of ordered) {
    const start = o.center - o.width / 2;
    const end = o.center + o.width / 2;
    if (start - cursor > 1e-3) panels.push({ u0: cursor, u1: start, v0: 0, v1: height });
    if (o.sill > 1e-3) panels.push({ u0: start, u1: end, v0: 0, v1: o.sill });
    if (height - o.head > 1e-3) panels.push({ u0: start, u1: end, v0: o.head, v1: height });
    cursor = Math.max(cursor, end);
  }
  if (half - cursor > 1e-3) panels.push({ u0: cursor, u1: half, v0: 0, v1: height });
  return panels;
}

interface WallFrame {
  origin: Vec3;
  u: Vec3;
  normal: Vec3;
}

export function wallFrame(wall: WallSide, width: number, depth: number, t: number): WallFrame {
  switch (wall) {
    case 'north':
      return { origin: [0, 0, -(depth / 2 + t / 2)], u: [1, 0, 0], normal: [0, 0, 1] };
    case 'south':
      return { origin: [0, 0, depth / 2 + t / 2], u: [-1, 0, 0], normal: [0, 0, -1] };
    case 'east':
      return { origin: [width / 2 + t / 2, 0, 0], u: [0, 0, 1], normal: [-1, 0, 0] };
    case 'west':
      return { origin: [-(width / 2 + t / 2), 0, 0], u: [0, 0, -1], normal: [1, 0, 0] };
  }
}

export function wallLength(wall: WallSide, width: number, depth: number, t: number): number {
  return wall === 'north' || wall === 'south' ? width + 2 * t : depth;
}

/** Box centred at wall coordinates (u along, v up, n along the inward normal). */
function wallBox(
  p: Parts,
  slot: string,
  frame: WallFrame,
  [u, v, n]: Vec3,
  [du, dv, dn]: Vec3,
): void {
  const center: Vec3 = [
    frame.origin[0] + frame.u[0] * u + frame.normal[0] * n,
    v,
    frame.origin[2] + frame.u[2] * u + frame.normal[2] * n,
  ];
  const alongX = Math.abs(frame.u[0]) > 0.5;
  p.gltfBox(slot, center, alongX ? [du, dv, dn] : [dn, dv, du]);
}

export interface ShellParts {
  floor: Parts;
  ceiling: Parts;
  walls: Parts;
  structure: Parts;
}

export function buildShell(
  shell: LayoutShell,
  dims: { width: number; depth: number; height: number },
): ShellParts {
  const { width, depth, height } = dims;
  const t = shell.wallThickness;
  const floorT = shell.floorThickness;
  const slots = shell.materials;
  const out: ShellParts = {
    floor: new Parts(),
    ceiling: new Parts(),
    walls: new Parts(),
    structure: new Parts(),
  };
  const wallSlot = slots.walls ?? 'walls';
  const frameSlot = slots.frames ?? 'metal';

  out.floor.gltfBox(
    slots.floor ?? 'floor',
    [0, -floorT / 2, 0],
    [width + 2 * t, floorT, depth + 2 * t],
  );
  out.ceiling.gltfBox(
    slots.ceiling ?? wallSlot,
    [0, height + floorT / 2, 0],
    [width + 2 * t, floorT, depth + 2 * t],
  );

  for (const wall of ['north', 'south', 'east', 'west'] as const) {
    const openings = shell.openings.filter((o) => o.wall === wall);
    const length = wallLength(wall, width, depth, t);
    const frame = wallFrame(wall, width, depth, t);
    for (const panel of wallPanels(length, height, openings)) {
      const uMid = (panel.u0 + panel.u1) / 2;
      wallBox(
        out.walls,
        wallSlot,
        frame,
        [uMid, (panel.v0 + panel.v1) / 2, 0],
        [panel.u1 - panel.u0, panel.v1 - panel.v0, t],
      );
    }
    for (const o of openings) {
      const h = o.head - o.sill;
      const mid = o.sill + h / 2;
      const start = o.center - o.width / 2;
      const end = o.center + o.width / 2;
      if (o.type === 'door') {
        const lining = 0.02;
        wallBox(
          out.structure,
          frameSlot,
          frame,
          [start + lining / 2, mid, 0],
          [lining, h, t + 0.01],
        );
        wallBox(out.structure, frameSlot, frame, [end - lining / 2, mid, 0], [lining, h, t + 0.01]);
        wallBox(
          out.structure,
          frameSlot,
          frame,
          [o.center, o.head - lining / 2, 0],
          [o.width, lining, t + 0.01],
        );
        continue;
      }
      const f = 0.05;
      const fd = 0.08;
      wallBox(out.structure, frameSlot, frame, [start + f / 2, mid, 0], [f, h, fd]);
      wallBox(out.structure, frameSlot, frame, [end - f / 2, mid, 0], [f, h, fd]);
      wallBox(
        out.structure,
        frameSlot,
        frame,
        [o.center, o.head - f / 2, 0],
        [o.width - 2 * f, f, fd],
      );
      wallBox(
        out.structure,
        frameSlot,
        frame,
        [o.center, o.sill + f / 2, 0],
        [o.width - 2 * f, f, fd],
      );
      const step = o.width / o.panes;
      for (let i = 1; i < o.panes; i += 1) {
        wallBox(
          out.structure,
          frameSlot,
          frame,
          [o.center - o.width / 2 + step * i, mid, 0],
          [f * 0.8, h - 2 * f, fd],
        );
      }
      wallBox(
        out.structure,
        'glass',
        frame,
        [o.center, mid, -0.01],
        [o.width - 2 * f, h - 2 * f, 0.012],
      );
      if (o.sill > 0.05) {
        wallBox(
          out.structure,
          frameSlot,
          frame,
          [o.center, o.sill - 0.015, t / 2 - 0.02],
          [o.width + 0.04, 0.03, t * 0.6],
        );
      }
    }
  }
  return out;
}

/* ── Assembly ────────────────────────────────────────────────────────────── */

/** Rewrites UVs as a box projection in metres (texture repeat = 1 / tile size). */
export function boxProjectUvs(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i += 1) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const nz = Math.abs(normal.getZ(i));
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (ny >= nx && ny >= nz) {
      uv[i * 2] = x;
      uv[i * 2 + 1] = z;
    } else if (nx >= nz) {
      uv[i * 2] = z;
      uv[i * 2 + 1] = y;
    } else {
      uv[i * 2] = x;
      uv[i * 2 + 1] = y;
    }
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}

export interface PlacedLight {
  kind: 'point' | 'spot';
  position: Vec3;
  power: number;
  kelvin: number;
  layer: string;
}

export interface BuiltEnvironment {
  root: Group;
  /** Layer id → group (explode targets). Exterior items live outside these. */
  layers: Map<string, Group>;
  lights: PlacedLight[];
  meshCount: number;
}

export type ResolveMaterial = (slot: string) => Material;

function meshesFromParts(parts: Parts, resolve: ResolveMaterial, shadows: boolean): Mesh[] {
  const meshes: Mesh[] = [];
  for (const [slot, geometries] of parts.bySlot) {
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (geometries.length > 1) for (const geometry of geometries) geometry.dispose();
    if (!merged) throw new Error(`Could not merge the "${slot}" parts`);
    boxProjectUvs(merged);
    const mesh = new Mesh(merged, resolve(slot));
    mesh.userData.slot = slot;
    const transparent = slot === 'glass';
    mesh.castShadow = shadows && !transparent && slot !== 'light';
    mesh.receiveShadow = shadows && !transparent;
    meshes.push(mesh);
  }
  return meshes;
}

export function buildEnvironment(
  layout: EnvironmentLayout,
  dims: { width: number; depth: number; height: number },
  layerIds: readonly string[],
  resolve: ResolveMaterial,
  shadows: boolean,
): BuiltEnvironment {
  const root = new Group();
  root.name = 'environment';
  const layers = new Map<string, Group>();
  const layerGroup = (id: string): Group => {
    let group = layers.get(id);
    if (!group) {
      group = new Group();
      group.name = `LYR_${id}`;
      layers.set(id, group);
      root.add(group);
    }
    return group;
  };
  for (const id of layerIds) layerGroup(id);
  const exterior = new Group();
  exterior.name = 'exterior';
  root.add(exterior);

  let meshCount = 0;
  if (layout.shell) {
    const shell = buildShell(layout.shell, dims);
    const map: [keyof ShellParts, string][] = [
      ['floor', 'floor'],
      ['ceiling', 'ceiling'],
      ['walls', 'walls'],
      ['structure', 'structure'],
    ];
    for (const [part, layer] of map) {
      for (const mesh of meshesFromParts(shell[part], resolve, shadows)) {
        mesh.name = `shell-${part}`;
        layerGroup(layerIds.includes(layer) ? layer : 'structure').add(mesh);
        meshCount += 1;
      }
    }
  }

  const lights: PlacedLight[] = [];
  for (const item of layout.items) {
    const built = buildItem(item, dims.height, resolve, shadows);
    if (!built) continue;
    (item.exterior ? exterior : layerGroup(item.layer)).add(built.group);
    meshCount += built.group.children.length;
    for (const light of built.lights) lights.push({ ...light, layer: item.layer });
  }
  return { root, layers, lights, meshCount };
}

function buildItem(
  item: LayoutItem,
  ceiling: number,
  resolve: ResolveMaterial,
  shadows: boolean,
): { group: Group; lights: Omit<PlacedLight, 'layer'>[] } | null {
  const builder = BUILDERS[item.kind];
  if (!builder) return null;
  const parts = new Parts();
  const params = {
    ...item.params,
    ...(item.light ? { _power: item.light.power, _kelvin: item.light.kelvin } : {}),
  };
  const specs = builder(parts, item.size, item.slots, params, ceiling - item.position[1]) ?? [];
  const group = new Group();
  group.name = item.id;
  group.position.set(...item.position);
  group.rotation.y = (item.rotation * Math.PI) / 180;
  for (const mesh of meshesFromParts(parts, resolve, shadows)) group.add(mesh);
  group.updateMatrixWorld(true);
  const lights = specs.map((spec) => {
    const world = new Vector3(spec.local[0], spec.local[2], -spec.local[1]).applyMatrix4(
      group.matrixWorld,
    );
    return {
      kind: spec.kind,
      position: [world.x, world.y, world.z] as Vec3,
      power: spec.power,
      kelvin: spec.kelvin,
    };
  });
  return { group, lights };
}

/** Axis-aligned extent of everything in the layout (for shadow framing). */
export function layoutExtent(
  layout: EnvironmentLayout,
  dims: { width: number; depth: number },
): number {
  let extent = Math.max(dims.width, dims.depth) / 2 + 0.5;
  for (const item of layout.items) {
    const [x, , z] = item.position;
    const reach = Math.max(item.size[0], item.size[2]) / 2;
    extent = Math.max(extent, Math.abs(x) + reach, Math.abs(z) + reach);
  }
  return extent;
}
