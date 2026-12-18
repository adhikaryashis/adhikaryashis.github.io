/**
 * Plan-space geometry for the Custom Studio room: closed polygons whose edges
 * may bulge into circular arcs. Plan space is metres, x to the right and z
 * towards the viewer (the plan's "down"). Pure functions, no three.js.
 *
 * Orientation: a room polygon has a positive signed area (shoelace over x, z),
 * so the outward normal of an edge with direction (dx, dz) is (dz, −dx).
 */

export interface Vec2 {
  x: number;
  z: number;
}

/** Orientation tolerance in m². */
const ORIENT_EPS = 1e-10;
/** Distance tolerance in metres for "on the boundary". */
export const BOUNDARY_EPS = 1e-6;
/** Bulges smaller than this are treated as straight walls. */
export const STRAIGHT_EPS = 1e-4;
/** A bulge may reach at most a semicircle (sagitta = half the chord). */
export const BULGE_MAX_RATIO = 0.5;

export function signedArea(points: readonly Vec2[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}

function orient(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}

function withinBox(a: Vec2, b: Vec2, p: Vec2): boolean {
  return (
    Math.min(a.x, b.x) - BOUNDARY_EPS <= p.x &&
    p.x <= Math.max(a.x, b.x) + BOUNDARY_EPS &&
    Math.min(a.z, b.z) - BOUNDARY_EPS <= p.z &&
    p.z <= Math.max(a.z, b.z) + BOUNDARY_EPS
  );
}

const sign = (value: number) => (value > ORIENT_EPS ? 1 : value < -ORIENT_EPS ? -1 : 0);

/** True when segments ab and cd share at least one point (touching counts). */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = sign(orient(c, d, a));
  const d2 = sign(orient(c, d, b));
  const d3 = sign(orient(a, b, c));
  const d4 = sign(orient(a, b, d));
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  if (d1 === 0 && withinBox(c, d, a)) return true;
  if (d2 === 0 && withinBox(c, d, b)) return true;
  if (d3 === 0 && withinBox(a, b, c)) return true;
  if (d4 === 0 && withinBox(a, b, d)) return true;
  return false;
}

/** True when segments ab and cd cross at a single interior point of both. */
export function segmentsCross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const d1 = sign(orient(c, d, a));
  const d2 = sign(orient(c, d, b));
  const d3 = sign(orient(a, b, c));
  const d4 = sign(orient(a, b, d));
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/**
 * A closed polyline is simple when no two non-adjacent segments touch and no
 * adjacent pair folds back on itself. Zero-length segments are not simple.
 */
export function isSimplePolygon(points: readonly Vec2[]): boolean {
  const n = points.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    if (Math.hypot(b.x - a.x, b.z - a.z) < BOUNDARY_EPS) return false;
  }
  for (let i = 0; i < n; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % n]!;
    // Adjacent segment: must not double back along the same line.
    const c = points[(i + 2) % n]!;
    if (
      Math.abs(orient(a, b, c)) <= ORIENT_EPS &&
      (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) < 0
    )
      return false;
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minZ = Math.min(a.z, b.z);
    const maxZ = Math.max(a.z, b.z);
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) continue; // adjacent through the closing edge
      const c2 = points[j]!;
      const d2 = points[(j + 1) % n]!;
      if (
        Math.max(c2.x, d2.x) < minX - BOUNDARY_EPS ||
        Math.min(c2.x, d2.x) > maxX + BOUNDARY_EPS ||
        Math.max(c2.z, d2.z) < minZ - BOUNDARY_EPS ||
        Math.min(c2.z, d2.z) > maxZ + BOUNDARY_EPS
      )
        continue;
      if (segmentsIntersect(a, b, c2, d2)) return false;
    }
  }
  return true;
}

function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lengthSq = dx * dx + dz * dz;
  const t =
    lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSq));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/** Point-in-polygon (even-odd); points on the boundary count as inside. */
export function pointInPolygon(p: Vec2, polygon: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (distanceToSegment(p, a, b) <= BOUNDARY_EPS) return true;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x)
      inside = !inside;
  }
  return inside;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function boundsOf(points: readonly Vec2[]): Bounds {
  const bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const p of points) {
    bounds.minX = Math.min(bounds.minX, p.x);
    bounds.maxX = Math.max(bounds.maxX, p.x);
    bounds.minZ = Math.min(bounds.minZ, p.z);
    bounds.maxZ = Math.max(bounds.maxZ, p.z);
  }
  return bounds;
}

/** Area-weighted centroid of a simple polygon. */
export function centroid(points: readonly Vec2[]): Vec2 {
  const area = signedArea(points);
  if (Math.abs(area) < 1e-12) {
    const b = boundsOf(points);
    return { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
  }
  let cx = 0;
  let cz = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    const cross = a.x * b.z - b.x * a.z;
    cx += (a.x + b.x) * cross;
    cz += (a.z + b.z) * cross;
  }
  return { x: cx / (6 * area), z: cz / (6 * area) };
}

/* ── Edges that may bulge into arcs ──────────────────────────────────────── */

export interface EdgeFrame {
  /** Point on the wall's inner face. */
  p: Vec2;
  /** Unit outward normal (away from the room) at that point. */
  n: Vec2;
}

/**
 * Describes one wall edge from `a` to `b`. `bulge` is the signed offset (m)
 * of the curve's midpoint from the chord midpoint along the chord's outward
 * normal: positive bulges out of the room, negative into it. A non-zero bulge
 * makes the edge a circular arc through both ends and that midpoint.
 */
export interface Edge {
  a: Vec2;
  b: Vec2;
  bulge: number;
  chord: number;
  /** Length along the wall (arc length for curves). */
  length: number;
  curved: boolean;
  /** Frame at a fraction 0–1 of the wall length. */
  at(u: number): EdgeFrame;
}

export function maxBulge(chord: number): number {
  return chord * BULGE_MAX_RATIO;
}

export function makeEdge(a: Vec2, b: Vec2, bulge = 0): Edge {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const chord = Math.hypot(dx, dz);
  const d = chord > 0 ? { x: dx / chord, z: dz / chord } : { x: 1, z: 0 };
  const n = { x: d.z, z: -d.x };
  const s = Math.min(Math.abs(bulge), maxBulge(chord));
  if (s < STRAIGHT_EPS || chord === 0) {
    return {
      a,
      b,
      bulge: 0,
      chord,
      length: chord,
      curved: false,
      at: (u) => ({ p: { x: a.x + dx * u, z: a.z + dz * u }, n }),
    };
  }
  const direction = bulge > 0 ? 1 : -1;
  const np = { x: n.x * direction, z: n.z * direction };
  const radius = (chord * chord) / 4 / (2 * s) + s / 2;
  const phi = 4 * Math.atan((2 * s) / chord);
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const centre = { x: mid.x - np.x * (radius - s), z: mid.z - np.z * (radius - s) };
  return {
    a,
    b,
    bulge: s * direction,
    chord,
    length: radius * phi,
    curved: true,
    at: (u) => {
      const alpha = -phi / 2 + phi * u;
      const rx = np.x * Math.cos(alpha) + d.x * Math.sin(alpha);
      const rz = np.z * Math.cos(alpha) + d.z * Math.sin(alpha);
      return {
        p: { x: centre.x + radius * rx, z: centre.z + radius * rz },
        // Outward bulge: the room is inside the circle, so outward is radial.
        n: { x: rx * direction, z: rz * direction },
      };
    },
  };
}

/** Number of straight segments used to draw or test an edge. */
export function edgeSegments(edge: Edge, maxStep = 0.15): number {
  if (!edge.curved) return 1;
  return Math.min(48, Math.max(8, Math.ceil(edge.length / maxStep)));
}

/** Points along an edge from `a` to `b`, both included. */
export function sampleEdge(edge: Edge, maxStep?: number): Vec2[] {
  const count = edgeSegments(edge, maxStep);
  const points: Vec2[] = [];
  for (let i = 0; i <= count; i += 1)
    points.push(i === 0 ? edge.a : i === count ? edge.b : edge.at(i / count).p);
  return points;
}

export interface Outline {
  vertices: readonly Vec2[];
  bulges: readonly number[];
}

export function outlineEdges(outline: Outline): Edge[] {
  const { vertices, bulges } = outline;
  return vertices.map((a, i) => makeEdge(a, vertices[(i + 1) % vertices.length]!, bulges[i] ?? 0));
}

/** The room outline as a polygon, with curved edges sampled into segments. */
export function sampleOutline(outline: Outline, maxStep?: number): Vec2[] {
  const points: Vec2[] = [];
  for (const edge of outlineEdges(outline)) points.push(...sampleEdge(edge, maxStep).slice(0, -1));
  return points;
}

/** Closest point on an edge to `p`, as a distance along the wall (m). */
export function projectOntoEdge(edge: Edge, p: Vec2): number {
  const count = edgeSegments(edge, 0.05);
  let best = 0;
  let bestDistance = Infinity;
  let previous = edge.a;
  for (let i = 1; i <= count; i += 1) {
    const next = i === count ? edge.b : edge.at(i / count).p;
    const dx = next.x - previous.x;
    const dz = next.z - previous.z;
    const lengthSq = dx * dx + dz * dz;
    const t =
      lengthSq === 0
        ? 0
        : Math.max(0, Math.min(1, ((p.x - previous.x) * dx + (p.z - previous.z) * dz) / lengthSq));
    const distance = Math.hypot(p.x - (previous.x + dx * t), p.z - (previous.z + dz * t));
    if (distance < bestDistance) {
      bestDistance = distance;
      best = ((i - 1 + t) / count) * edge.length;
    }
    previous = next;
  }
  return best;
}

/* ── Footprints ──────────────────────────────────────────────────────────── */

/** Corners of a rectangle centred at (x, z), rotated clockwise by `rotationDeg` seen from above. */
export function footprintCorners(
  width: number,
  depth: number,
  x: number,
  z: number,
  rotationDeg: number,
): Vec2[] {
  const angle = (rotationDeg * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const hw = width / 2;
  const hd = depth / 2;
  return (
    [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ] as const
  ).map(([u, v]) => ({ x: x + u * c - v * s, z: z + u * s + v * c }));
}

/**
 * A footprint (a convex quad) lies inside a polygon when every corner is
 * inside (touching walls is fine), no wall crosses one of its edges, and no
 * wall corner pokes into it.
 */
export function footprintInside(corners: readonly Vec2[], polygon: readonly Vec2[]): boolean {
  for (const corner of corners) if (!pointInPolygon(corner, polygon)) return false;
  for (let i = 0; i < corners.length; i += 1) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    for (let j = 0; j < polygon.length; j += 1) {
      if (segmentsCross(a, b, polygon[j]!, polygon[(j + 1) % polygon.length]!)) return false;
    }
  }
  for (const vertex of polygon) if (strictlyInsideConvex(vertex, corners)) return false;
  return true;
}

function strictlyInsideConvex(p: Vec2, corners: readonly Vec2[]): boolean {
  let positive = 0;
  let negative = 0;
  for (let i = 0; i < corners.length; i += 1) {
    const value = orient(corners[i]!, corners[(i + 1) % corners.length]!, p);
    if (value > 1e-8) positive += 1;
    else if (value < -1e-8) negative += 1;
    else return false;
  }
  return positive === corners.length || negative === corners.length;
}

/* ── Wall panels around openings ─────────────────────────────────────────── */

export interface Span {
  /** Distance along the wall where the opening starts / ends (m). */
  start: number;
  end: number;
  sill: number;
  head: number;
}

export interface Panel {
  s0: number;
  s1: number;
  y0: number;
  y1: number;
}

/**
 * Decomposes a wall of `length` × `height` into solid rectangles around its
 * openings (a port of `wall_panels` in automation/blender/studio_bpy/geometry.py,
 * measured from the wall start rather than its centre). Piers run full
 * height; each opening gets a panel below its sill and above its head.
 * Throws on overlapping or out-of-range openings.
 */
export function wallPanels(
  length: number,
  height: number,
  openings: readonly Span[],
  minSize = 1e-3,
): Panel[] {
  if (length <= 0 || height <= 0) throw new Error('Wall length and height must be positive');
  const ordered = [...openings].sort((a, b) => a.start - b.start);
  for (const opening of ordered) {
    if (opening.end <= opening.start || opening.head <= opening.sill)
      throw new Error('Invalid opening');
    if (opening.start < -1e-9 || opening.end > length + 1e-9)
      throw new Error('Opening exceeds the wall length');
    if (opening.sill < -1e-9 || opening.head > height + 1e-9)
      throw new Error('Opening exceeds the wall height');
  }
  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i]!.start < ordered[i - 1]!.end - 1e-9) throw new Error('Openings overlap');
  }
  const panels: Panel[] = [];
  let cursor = 0;
  for (const opening of ordered) {
    if (opening.start - cursor > minSize)
      panels.push({ s0: cursor, s1: opening.start, y0: 0, y1: height });
    if (opening.sill > minSize)
      panels.push({ s0: opening.start, s1: opening.end, y0: 0, y1: opening.sill });
    if (height - opening.head > minSize)
      panels.push({ s0: opening.start, s1: opening.end, y0: opening.head, y1: height });
    cursor = opening.end;
  }
  if (length - cursor > minSize) panels.push({ s0: cursor, s1: length, y0: 0, y1: height });
  return panels;
}
