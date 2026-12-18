import { wallPanels, type Edge, type Vec2 } from '../logic/polygon';
import { openingSpan, roomEdges, type StudioRoom } from '../logic/room';

/**
 * Room shell as plain vertex data (no three.js, so it is unit-testable):
 * every wall is decomposed into solid panels around its openings (the same
 * decomposition as the Blender pipeline), and each panel is a slab that
 * follows the wall, straight or curved. Openings get frames and glass;
 * convex corners get a filler post. UVs are in metres.
 */

export const WALL_THICKNESS = 0.12;
/** Walls run down to the bottom of the floor slab. */
export const SLAB_DEPTH = 0.12;
const FRAME = 0.05;
const FRAME_PROUD = 0.012;
const GLASS = 0.008;

export interface MeshData {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
}

export function createMeshData(): MeshData {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

interface Vertex {
  p: [number, number, number];
  n: [number, number, number];
  uv: [number, number];
}

function push(data: MeshData, vertex: Vertex): number {
  const index = data.positions.length / 3;
  data.positions.push(...vertex.p);
  data.normals.push(...vertex.n);
  data.uvs.push(...vertex.uv);
  return index;
}

const sub = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const cross = (a: number[], b: number[]) => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];
const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** Adds a triangle, wound so its front face points along the vertices' normal. */
function triangle(data: MeshData, a: Vertex, b: Vertex, c: Vertex): void {
  const facing = dot(cross(sub(b.p, a.p), sub(c.p, a.p)), a.n);
  if (Math.abs(facing) < 1e-14) return;
  const [i, j, k] = [push(data, a), push(data, b), push(data, c)];
  if (facing > 0) data.indices.push(i, j, k);
  else data.indices.push(i, k, j);
}

/** Two rows of matching vertices joined into quads. */
function strip(data: MeshData, rowA: Vertex[], rowB: Vertex[]): void {
  for (let k = 0; k + 1 < rowA.length; k += 1) {
    triangle(data, rowA[k]!, rowB[k]!, rowA[k + 1]!);
    triangle(data, rowA[k + 1]!, rowB[k]!, rowB[k + 1]!);
  }
}

/** Segments for a stretch of wall: one for straight walls, about every 15 cm on curves. */
function segmentsFor(edge: Edge, s0: number, s1: number): number {
  if (!edge.curved) return 1;
  return Math.max(1, Math.ceil((s1 - s0) / 0.15));
}

/**
 * A slab following a wall from distance `s0` to `s1` along it, `y0`–`y1`
 * high, from `d0` to `d1` outwards from the wall's inner face.
 */
export function addWallSlab(
  data: MeshData,
  edge: Edge,
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  d0: number,
  d1: number,
): void {
  if (s1 - s0 <= 1e-6 || y1 - y0 <= 1e-6 || d1 - d0 <= 1e-6) return;
  const count = segmentsFor(edge, s0, s1);
  const frames = Array.from({ length: count + 1 }, (_, k) => {
    const s = s0 + ((s1 - s0) * k) / count;
    const { p, n } = edge.at(edge.length > 0 ? s / edge.length : 0);
    return { s, p, n };
  });
  const at = (f: (typeof frames)[number], d: number, y: number): [number, number, number] => [
    f.p.x + f.n.x * d,
    y,
    f.p.z + f.n.z * d,
  ];
  const face = (d: number, sign: number) => ({
    bottom: frames.map((f) => ({
      p: at(f, d, y0),
      n: [f.n.x * sign, 0, f.n.z * sign] as [number, number, number],
      uv: [f.s, y0] as [number, number],
    })),
    top: frames.map((f) => ({
      p: at(f, d, y1),
      n: [f.n.x * sign, 0, f.n.z * sign] as [number, number, number],
      uv: [f.s, y1] as [number, number],
    })),
  });
  const inner = face(d0, -1);
  strip(data, inner.bottom, inner.top);
  const outer = face(d1, 1);
  strip(data, outer.bottom, outer.top);
  for (const [y, ny] of [
    [y1, 1],
    [y0, -1],
  ] as const) {
    const row = (d: number) =>
      frames.map((f) => ({
        p: at(f, d, y),
        n: [0, ny, 0] as [number, number, number],
        uv: [f.s, d] as [number, number],
      }));
    strip(data, row(d0), row(d1));
  }
  for (const [f, sign] of [
    [frames[0]!, -1],
    [frames.at(-1)!, 1],
  ] as const) {
    // Wall direction at this point (outward normal turned a quarter).
    const n: [number, number, number] = [-f.n.z * sign, 0, f.n.x * sign];
    const corner = (d: number, y: number): Vertex => ({ p: at(f, d, y), n, uv: [d, y] });
    triangle(data, corner(d0, y0), corner(d1, y0), corner(d1, y1));
    triangle(data, corner(d0, y0), corner(d1, y1), corner(d0, y1));
  }
}

/** A vertical prism over a convex plan polygon. */
export function addPrism(data: MeshData, points: readonly Vec2[], y0: number, y1: number): void {
  const centre = points.reduce(
    (sum, p) => ({ x: sum.x + p.x / points.length, z: sum.z + p.z / points.length }),
    {
      x: 0,
      z: 0,
    },
  );
  for (const [y, ny] of [
    [y1, 1],
    [y0, -1],
  ] as const) {
    const vertex = (p: Vec2): Vertex => ({ p: [p.x, y, p.z], n: [0, ny, 0], uv: [p.x, p.z] });
    for (let i = 1; i + 1 < points.length; i += 1)
      triangle(data, vertex(points[0]!), vertex(points[i]!), vertex(points[i + 1]!));
  }
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    let nx = b.z - a.z;
    let nz = -(b.x - a.x);
    const length = Math.hypot(nx, nz);
    if (length < 1e-9) continue;
    nx /= length;
    nz /= length;
    if (nx * ((a.x + b.x) / 2 - centre.x) + nz * ((a.z + b.z) / 2 - centre.z) < 0) {
      nx = -nx;
      nz = -nz;
    }
    const n: [number, number, number] = [nx, 0, nz];
    const side = Math.hypot(b.x - a.x, b.z - a.z);
    const v = (p: Vec2, y: number, u: number): Vertex => ({ p: [p.x, y, p.z], n, uv: [u, y] });
    triangle(data, v(a, y0, 0), v(b, y0, side), v(b, y1, side));
    triangle(data, v(a, y0, 0), v(b, y1, side), v(a, y1, 0));
  }
}

export interface WallShell {
  edge: number;
  wall: MeshData;
  frame: MeshData;
  glass: MeshData;
  /** For the dollhouse cut-away: a point on the wall's outer extent and its outward normal. */
  anchor: Vec2;
  normal: Vec2;
}

export interface CornerShell {
  data: MeshData;
  /** Walls meeting at the corner (hidden together with either). */
  edges: [number, number];
}

export interface RoomShell {
  walls: WallShell[];
  corners: CornerShell[];
}

export function buildRoomShell(room: StudioRoom): RoomShell {
  const edges = roomEdges(room);
  const t = WALL_THICKNESS;
  const walls = edges.map((edge, index): WallShell => {
    const openings = room.openings.filter((opening) => opening.edge === index);
    const spans = openings.map((opening) => openingSpan(edge, opening));
    const wall = createMeshData();
    for (const panel of wallPanels(edge.length, room.height, spans))
      addWallSlab(
        wall,
        edge,
        panel.s0,
        panel.s1,
        panel.y0 === 0 ? -SLAB_DEPTH : panel.y0,
        panel.y1,
        0,
        t,
      );
    const frame = createMeshData();
    const glass = createMeshData();
    openings.forEach((opening, i) => {
      const { start, end, sill, head } = spans[i]!;
      const d0 = -FRAME_PROUD;
      const d1 = t + FRAME_PROUD;
      addWallSlab(frame, edge, start, start + FRAME, sill, head, d0, d1);
      addWallSlab(frame, edge, end - FRAME, end, sill, head, d0, d1);
      addWallSlab(frame, edge, start + FRAME, end - FRAME, head - FRAME, head, d0, d1);
      if (opening.kind === 'window') {
        addWallSlab(frame, edge, start + FRAME, end - FRAME, sill, sill + FRAME, d0 - 0.03, d1);
        addWallSlab(
          glass,
          edge,
          start + FRAME,
          end - FRAME,
          sill + FRAME,
          head - FRAME,
          t / 2 - GLASS / 2,
          t / 2 + GLASS / 2,
        );
      }
    });
    // The chord's outward normal; for curves bulging out, measured from the bulge's peak.
    const dx = edge.b.x - edge.a.x;
    const dz = edge.b.z - edge.a.z;
    const chordNormal = { x: dz / edge.chord, z: -dx / edge.chord };
    const bulgeOut = Math.max(0, edge.bulge);
    return {
      edge: index,
      wall,
      frame,
      glass,
      anchor: {
        x: (edge.a.x + edge.b.x) / 2 + chordNormal.x * bulgeOut,
        z: (edge.a.z + edge.b.z) / 2 + chordNormal.z * bulgeOut,
      },
      normal: chordNormal,
    };
  });

  const corners: CornerShell[] = [];
  const n = edges.length;
  for (let i = 0; i < n; i += 1) {
    const before = edges[(i - 1 + n) % n]!;
    const after = edges[i]!;
    const v = after.a;
    const nA = before.at(1).n;
    const nB = after.at(0).n;
    // Wall directions at the corner; a left turn (positive cross) is a convex corner.
    const turn = -nA.z * nB.x - nA.x * -nB.z;
    if (turn <= 1e-6) continue;
    const a = { x: v.x + nA.x * t, z: v.z + nA.z * t };
    const b = { x: v.x + nB.x * t, z: v.z + nB.z * t };
    const cosine = nA.x * nB.x + nA.z * nB.z;
    const points: Vec2[] = [v, a];
    if (1 + cosine > 0.25)
      points.push({
        x: v.x + ((nA.x + nB.x) * t) / (1 + cosine),
        z: v.z + ((nA.z + nB.z) * t) / (1 + cosine),
      });
    points.push(b);
    const data = createMeshData();
    addPrism(data, points, -SLAB_DEPTH, room.height);
    corners.push({ data, edges: [(i - 1 + n) % n, i] });
  }
  return { walls, corners };
}
