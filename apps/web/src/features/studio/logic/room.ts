import {
  boundsOf,
  makeEdge,
  maxBulge,
  outlineEdges,
  sampleOutline,
  signedArea,
  isSimplePolygon,
  type Edge,
  type Span,
  type Vec2,
} from './polygon';

/**
 * The Studio room: a closed polygon of wall corners (plan metres), an
 * optional curve per wall, a ceiling height and wall openings. Edge `i` runs
 * from vertex `i` to vertex `i + 1`. Every edit goes through `validateRoom`, so a
 * stored room is always simple, sized within limits and has valid openings.
 */

export type OpeningKind = 'window' | 'door';

export interface WallOpening {
  id: string;
  /** Wall index (edge from vertex `edge` to `edge + 1`). */
  edge: number;
  /** Centre of the opening as a fraction 0–1 of the wall length (along the curve). */
  t: number;
  width: number;
  height: number;
  /** Height of the bottom of the opening above the floor (0 for doors). */
  sill: number;
  kind: OpeningKind;
}

export interface StudioRoom {
  vertices: Vec2[];
  /** Per wall; see `makeEdge`. */
  bulges: number[];
  height: number;
  openings: WallOpening[];
}

export const ROOM_LIMITS = {
  width: { min: 2.5, max: 12, step: 0.1 },
  depth: { min: 2.5, max: 12, step: 0.1 },
  height: { min: 2.4, max: 4, step: 0.05 },
} as const;

export const SHAPE_LIMITS = {
  vertices: { min: 3, max: 20 },
  /** Straight-line length of a wall (m). */
  edge: { min: 0.5, max: 16 },
  /** Floor area (m²). */
  area: { min: 4, max: 150 },
  /** Largest extent of the plan, either axis (m). */
  span: 16,
} as const;

export const OPENING_LIMITS = {
  width: { min: 0.3, max: 4 },
  height: { min: 0.3 },
  doorHeight: { min: 1.8 },
  /** Solid wall kept at each end of a wall (m). */
  endMargin: 0.1,
  /** Solid wall kept between two openings (m). */
  gap: 0.1,
  /** Solid wall kept above every opening (m). */
  lintel: 0.1,
} as const;

export const OPENING_DEFAULTS: Readonly<
  Record<OpeningKind, { width: number; height: number; sill: number }>
> = {
  window: { width: 1.2, height: 1.4, sill: 0.85 },
  door: { width: 0.9, height: 2.1, sill: 0 },
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const round4 = (value: number) => Math.round(value * 10000) / 10000;

export const wallName = (edge: number) => `Wall ${edge + 1}`;
export const cornerName = (vertex: number) => `Corner ${vertex + 1}`;
export const openingName = (opening: Pick<WallOpening, 'kind'>) =>
  opening.kind === 'door' ? 'Door' : 'Window';

export function roomEdges(room: Pick<StudioRoom, 'vertices' | 'bulges'>): Edge[] {
  return outlineEdges(room);
}

export function roomOutline(room: Pick<StudioRoom, 'vertices' | 'bulges'>): Vec2[] {
  return sampleOutline(room);
}

export function roomArea(room: Pick<StudioRoom, 'vertices' | 'bulges'>): number {
  return signedArea(sampleOutline(room, 0.05));
}

export function roomBounds(room: Pick<StudioRoom, 'vertices' | 'bulges'>) {
  const bounds = boundsOf(sampleOutline(room));
  return {
    ...bounds,
    width: bounds.maxX - bounds.minX,
    depth: bounds.maxZ - bounds.minZ,
    cx: (bounds.minX + bounds.maxX) / 2,
    cz: (bounds.minZ + bounds.maxZ) / 2,
  };
}

/* ── Rectangles, presets and the default window ──────────────────────────── */

export function rectangleVertices(width: number, depth: number): Vec2[] {
  const w = round2(width / 2);
  const d = round2(depth / 2);
  return [
    { x: -w, z: -d },
    { x: w, z: -d },
    { x: w, z: d },
    { x: -w, z: d },
  ];
}

/** The window every v1 room had: centred on the left wall (wall 4). */
export function defaultWindow(depth: number, height: number): WallOpening {
  const sill = 0.85;
  const head = Math.min(height - 0.3, 2.25);
  return {
    id: 'o1',
    edge: 3,
    t: 0.5,
    width: round2(Math.min(1.8, depth * 0.45)),
    height: round2(head - sill),
    sill,
    kind: 'window',
  };
}

export function rectangleRoom(
  width: number,
  depth: number,
  height: number,
  openings: WallOpening[] = [defaultWindow(depth, height)],
): StudioRoom {
  return { vertices: rectangleVertices(width, depth), bulges: [0, 0, 0, 0], height, openings };
}

/** Width and depth when the room is an axis-aligned rectangle centred on the origin. */
export function rectangleSize(room: StudioRoom): { width: number; depth: number } | null {
  if (room.vertices.length !== 4 || room.bulges.some((bulge) => bulge !== 0)) return null;
  const [a, b, c, d] = room.vertices as [Vec2, Vec2, Vec2, Vec2];
  const square =
    a.z === b.z && c.z === d.z && b.x === c.x && a.x === d.x && a.x === -b.x && a.z === -d.z;
  return square && b.x > 0 && d.z > 0 ? { width: round2(b.x * 2), depth: round2(d.z * 2) } : null;
}

export const SHAPE_PRESETS = [
  { id: 'rectangle', label: 'Rectangle' },
  { id: 'l-shape', label: 'L-shape' },
  { id: 'bay', label: 'Curved bay' },
  { id: 'pentagon', label: 'Pentagon' },
  { id: 'hexagon', label: 'Hexagon' },
] as const;

export type ShapePresetId = (typeof SHAPE_PRESETS)[number]['id'];

const snap = (value: number, step = 0.05) => round2(Math.round(value / step) * step);

function regular(count: number, width: number, depth: number): Vec2[] {
  return Array.from({ length: count }, (_, k) => {
    const angle = -Math.PI / 2 + (k * 2 * Math.PI) / count;
    return { x: snap((Math.cos(angle) * width) / 2), z: snap((Math.sin(angle) * depth) / 2) };
  });
}

/** A preset outline fitted to `width` × `depth`, with one window on its left-most wall. */
export function presetRoom(
  preset: ShapePresetId,
  width: number,
  depth: number,
  height: number,
): StudioRoom {
  let vertices: Vec2[];
  let bulges: number[] | undefined;
  switch (preset) {
    case 'l-shape': {
      const w = width / 2;
      const d = depth / 2;
      vertices = [
        { x: -w, z: -d },
        { x: w, z: -d },
        { x: w, z: snap(d * 0.1) },
        { x: snap(w * 0.1), z: snap(d * 0.1) },
        { x: snap(w * 0.1), z: d },
        { x: -w, z: d },
      ].map((p) => ({ x: round2(p.x), z: round2(p.z) }));
      break;
    }
    case 'bay':
      vertices = rectangleVertices(width, depth);
      bulges = [0, 0, round2(Math.min(1, width * 0.2)), 0];
      break;
    case 'pentagon':
      vertices = regular(5, width, depth);
      break;
    case 'hexagon':
      vertices = regular(6, width, depth);
      break;
    default:
      return rectangleRoom(width, depth, height);
  }
  const room: StudioRoom = {
    vertices,
    bulges: bulges ?? vertices.map(() => 0),
    height,
    openings: [],
  };
  return addOpeningToRoom(room, leftMostEdge(room), 'window', 'o1').room ?? room;
}

function leftMostEdge(room: StudioRoom): number {
  let best = 0;
  let bestScore = Infinity;
  roomEdges(room).forEach((edge, index) => {
    const frame = edge.at(0.5);
    const score = frame.n.x * 10 - edge.length * 0.01;
    if (score < bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

/* ── Validation ──────────────────────────────────────────────────────────── */

export function openingSpan(edge: Edge, opening: WallOpening): Span {
  const centre = opening.t * edge.length;
  return {
    start: centre - opening.width / 2,
    end: centre + opening.width / 2,
    sill: opening.sill,
    head: opening.sill + opening.height,
  };
}

const metres = (value: number) => `${value.toFixed(2)} m`;

/** Why an opening cannot exist in this room, or null when it fits. */
export function openingProblem(
  room: StudioRoom,
  opening: WallOpening,
  edges: readonly Edge[] = roomEdges(room),
): string | null {
  const name = openingName(opening);
  const edge = edges[opening.edge];
  if (!edge || !Number.isInteger(opening.edge)) return `${name} is on a wall that doesn't exist.`;
  const values = [opening.t, opening.width, opening.height, opening.sill];
  if (values.some((value) => !Number.isFinite(value))) return `${name} has an invalid size.`;
  if (opening.width < OPENING_LIMITS.width.min - 1e-9)
    return `${name}s must be at least ${metres(OPENING_LIMITS.width.min)} wide.`;
  if (opening.width > OPENING_LIMITS.width.max + 1e-9)
    return `${name}s can be at most ${metres(OPENING_LIMITS.width.max)} wide.`;
  const minHeight =
    opening.kind === 'door' ? OPENING_LIMITS.doorHeight.min : OPENING_LIMITS.height.min;
  if (opening.height < minHeight - 1e-9)
    return `${name}s must be at least ${metres(minHeight)} tall.`;
  if (opening.kind === 'door' && opening.sill !== 0) return 'Doors start at the floor.';
  if (opening.sill < 0) return `${name} can't start below the floor.`;
  const maxHead = room.height - OPENING_LIMITS.lintel;
  if (opening.sill + opening.height > maxHead + 1e-9)
    return `${name} is too tall: keep its top below ${metres(maxHead)} for this ceiling.`;
  const span = openingSpan(edge, opening);
  const margin = OPENING_LIMITS.endMargin;
  if (span.start < margin - 1e-9 || span.end > edge.length - margin + 1e-9)
    return `${name} doesn't fit on ${wallName(opening.edge)} (${metres(edge.length)} long).`;
  return null;
}

/** Checks every opening, including overlaps on the same wall. */
export function openingsProblem(room: StudioRoom, edges = roomEdges(room)): string | null {
  for (const opening of room.openings) {
    const problem = openingProblem(room, opening, edges);
    if (problem) return problem;
  }
  const byEdge = new Map<number, Array<{ opening: WallOpening; span: Span }>>();
  for (const opening of room.openings) {
    const list = byEdge.get(opening.edge) ?? [];
    list.push({ opening, span: openingSpan(edges[opening.edge]!, opening) });
    byEdge.set(opening.edge, list);
  }
  for (const [edge, list] of byEdge) {
    list.sort((a, b) => a.span.start - b.span.start);
    for (let i = 1; i < list.length; i += 1) {
      if (list[i]!.span.start < list[i - 1]!.span.end + OPENING_LIMITS.gap - 1e-9)
        return `Openings on ${wallName(edge)} would overlap: keep at least ${metres(OPENING_LIMITS.gap)} of wall between them.`;
    }
  }
  return null;
}

/** Why the room is invalid, or null. Messages are written for visitors. */
export function validateRoom(room: StudioRoom): string | null {
  const { vertices, bulges } = room;
  if (vertices.length < SHAPE_LIMITS.vertices.min) return 'A room needs at least 3 corners.';
  if (vertices.length > SHAPE_LIMITS.vertices.max)
    return `A room can have at most ${SHAPE_LIMITS.vertices.max} corners.`;
  if (bulges.length !== vertices.length) return 'Every wall needs a curve value.';
  if (vertices.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.z)))
    return 'A corner has an invalid position.';
  if (!Number.isFinite(room.height) || room.height < ROOM_LIMITS.height.min - 1e-9)
    return `Ceilings must be at least ${metres(ROOM_LIMITS.height.min)} high.`;
  if (room.height > ROOM_LIMITS.height.max + 1e-9)
    return `Ceilings can be at most ${metres(ROOM_LIMITS.height.max)} high.`;
  const edges = roomEdges(room);
  for (const [index, edge] of edges.entries()) {
    if (edge.chord < SHAPE_LIMITS.edge.min - 1e-9)
      return `${wallName(index)} would be shorter than ${metres(SHAPE_LIMITS.edge.min)}.`;
    if (edge.chord > SHAPE_LIMITS.edge.max + 1e-9)
      return `${wallName(index)} would be longer than ${metres(SHAPE_LIMITS.edge.max)}.`;
    if (!Number.isFinite(bulges[index]) || Math.abs(bulges[index]!) > maxBulge(edge.chord) + 1e-9)
      return `${wallName(index)} can curve at most ${metres(maxBulge(edge.chord))}.`;
  }
  const outline = sampleOutline(room);
  if (!isSimplePolygon(outline)) return 'Walls would cross or touch each other.';
  const area = signedArea(outline);
  if (area <= 0) return 'Walls would cross or touch each other.';
  if (area < SHAPE_LIMITS.area.min)
    return `The floor would be smaller than ${SHAPE_LIMITS.area.min} m².`;
  if (area > SHAPE_LIMITS.area.max)
    return `The floor would be larger than ${SHAPE_LIMITS.area.max} m².`;
  const bounds = boundsOf(outline);
  if (
    bounds.maxX - bounds.minX > SHAPE_LIMITS.span + 1e-9 ||
    bounds.maxZ - bounds.minZ > SHAPE_LIMITS.span + 1e-9
  )
    return `The room would be more than ${SHAPE_LIMITS.span} m across.`;
  return openingsProblem(room, edges);
}

/* ── Edits: each returns a valid room or the reason it was refused ───────── */

export type RoomEdit =
  { room: StudioRoom; error?: undefined } | { room?: undefined; error: string };

function checked(room: StudioRoom): RoomEdit {
  const error = validateRoom(room);
  return error ? { error } : { room };
}

export function moveVertex(room: StudioRoom, index: number, point: Vec2): RoomEdit {
  if (!room.vertices[index]) return { error: 'That corner no longer exists.' };
  const vertices = room.vertices.map((vertex, i) =>
    i === index ? { x: round2(point.x), z: round2(point.z) } : vertex,
  );
  return checked({ ...room, vertices });
}

export function setBulge(room: StudioRoom, edge: number, bulge: number): RoomEdit {
  const current = roomEdges(room)[edge];
  if (!current) return { error: 'That wall no longer exists.' };
  const limit = maxBulge(current.chord);
  const value = round2(Math.max(-limit, Math.min(limit, bulge)));
  if (value === room.bulges[edge]) return { room };
  return checked({ ...room, bulges: room.bulges.map((b, i) => (i === edge ? value : b)) });
}

/** Splits a wall at its midpoint (on the curve), keeping its openings in place. */
export function insertVertex(room: StudioRoom, edgeIndex: number): RoomEdit {
  const edges = roomEdges(room);
  const edge = edges[edgeIndex];
  if (!edge) return { error: 'That wall no longer exists.' };
  if (room.vertices.length >= SHAPE_LIMITS.vertices.max)
    return { error: `A room can have at most ${SHAPE_LIMITS.vertices.max} corners.` };
  const mid = edge.at(0.5).p;
  const half = edge.length / 2;
  const openings: WallOpening[] = [];
  for (const opening of room.openings) {
    if (opening.edge < edgeIndex) openings.push(opening);
    else if (opening.edge > edgeIndex) openings.push({ ...opening, edge: opening.edge + 1 });
    else {
      const span = openingSpan(edge, opening);
      const centre = opening.t * edge.length;
      if (span.end <= half) openings.push({ ...opening, t: round4(centre / half) });
      else if (span.start >= half)
        openings.push({ ...opening, edge: edgeIndex + 1, t: round4((centre - half) / half) });
      else
        return {
          error: `There's an opening in the middle of ${wallName(edgeIndex)}: move it before adding a corner there.`,
        };
    }
  }
  // Both halves stay on the same circle: sagitta of half the arc.
  let halfBulge = 0;
  if (edge.curved) {
    const s = Math.abs(edge.bulge);
    const radius = (edge.chord * edge.chord) / (8 * s) + s / 2;
    const phi = 4 * Math.atan((2 * s) / edge.chord);
    halfBulge = Math.sign(edge.bulge) * radius * (1 - Math.cos(phi / 4));
  }
  const vertices = [...room.vertices];
  vertices.splice(edgeIndex + 1, 0, { x: round2(mid.x), z: round2(mid.z) });
  const bulges = [...room.bulges];
  bulges.splice(edgeIndex, 1, round2(halfBulge), round2(halfBulge));
  return checked({ ...room, vertices, bulges, openings });
}

/**
 * Removes a corner, joining its two walls into one straight wall. Openings on
 * those walls are re-placed on the new wall where they fit; the rest are
 * dropped (the result reports how many).
 */
export function deleteVertex(room: StudioRoom, index: number): RoomEdit & { dropped?: number } {
  const n = room.vertices.length;
  if (!room.vertices[index]) return { error: 'That corner no longer exists.' };
  if (n <= SHAPE_LIMITS.vertices.min) return { error: 'A room needs at least 3 corners.' };
  const edges = roomEdges(room);
  const before = (index - 1 + n) % n;
  const vertices = room.vertices.filter((_, i) => i !== index);
  const bulges = room.bulges.filter((_, i) => i !== index);
  // Edge `before` now runs from vertex `before` to the vertex after `index`.
  const mergedIndex = index === 0 ? n - 2 : before;
  bulges[mergedIndex] = 0;
  const merged = makeEdge(vertices[mergedIndex]!, vertices[(mergedIndex + 1) % (n - 1)]!, 0);
  const openings: WallOpening[] = [];
  let dropped = 0;
  for (const opening of room.openings) {
    if (opening.edge === before || opening.edge === index) {
      const frame = edges[opening.edge]!.at(opening.t);
      const dx = merged.b.x - merged.a.x;
      const dz = merged.b.z - merged.a.z;
      const t =
        ((frame.p.x - merged.a.x) * dx + (frame.p.z - merged.a.z) * dz) / (dx * dx + dz * dz);
      openings.push({ ...opening, edge: mergedIndex, t: round4(t) });
    } else {
      const shifted = opening.edge > index ? opening.edge - 1 : opening.edge;
      openings.push({ ...opening, edge: shifted });
    }
  }
  const draft: StudioRoom = { ...room, vertices, bulges, openings: [] };
  const draftEdges = roomEdges(draft);
  for (const opening of openings) {
    const candidate = { ...draft, openings: [...draft.openings, opening] };
    if (openingsProblem(candidate, draftEdges)) dropped += 1;
    else draft.openings.push(opening);
  }
  const result = checked(draft);
  return result.room ? { room: result.room, dropped } : result;
}

export function nextOpeningId(room: StudioRoom): string {
  const max = room.openings.reduce(
    (highest, opening) => Math.max(highest, Number(opening.id.replace(/\D/g, '')) || 0),
    0,
  );
  return `o${max + 1}`;
}

/** Adds a window or door with default proportions at the first free spot on a wall. */
export function addOpeningToRoom(
  room: StudioRoom,
  edgeIndex: number,
  kind: OpeningKind,
  id = nextOpeningId(room),
): RoomEdit & { opening?: WallOpening } {
  const edges = roomEdges(room);
  const edge = edges[edgeIndex];
  if (!edge) return { error: 'That wall no longer exists.' };
  const defaults = OPENING_DEFAULTS[kind];
  const height = Math.min(defaults.height, room.height - OPENING_LIMITS.lintel - defaults.sill);
  const usable = edge.length - OPENING_LIMITS.endMargin * 2;
  const width = round2(Math.min(defaults.width, usable));
  const minHeight = kind === 'door' ? OPENING_LIMITS.doorHeight.min : OPENING_LIMITS.height.min;
  if (width < OPENING_LIMITS.width.min || height < minHeight)
    return { error: `${wallName(edgeIndex)} is too short for a ${kind}.` };
  const base = { id, edge: edgeIndex, width, height: round2(height), sill: defaults.sill, kind };
  for (let step = 0; step <= 40; step += 1) {
    const offset = Math.ceil(step / 2) * 0.1 * (step % 2 ? 1 : -1);
    const centre = edge.length / 2 + offset;
    if (
      centre - width / 2 < OPENING_LIMITS.endMargin ||
      centre + width / 2 > edge.length - OPENING_LIMITS.endMargin
    )
      continue;
    const opening: WallOpening = { ...base, t: round4(centre / edge.length) };
    const candidate = { ...room, openings: [...room.openings, opening] };
    if (!openingsProblem(candidate, edges)) return { room: candidate, opening };
  }
  return { error: `There's no free space for a ${kind} on ${wallName(edgeIndex)}.` };
}

export type OpeningPatch = Partial<
  Pick<WallOpening, 't' | 'width' | 'height' | 'sill' | 'kind' | 'edge'>
>;

export function updateOpening(room: StudioRoom, id: string, patch: OpeningPatch): RoomEdit {
  const current = room.openings.find((opening) => opening.id === id);
  if (!current) return { error: 'That opening no longer exists.' };
  const next: WallOpening = { ...current, ...patch };
  if (patch.kind && patch.kind !== current.kind) {
    const defaults = OPENING_DEFAULTS[patch.kind];
    next.sill = defaults.sill;
    next.height = round2(
      Math.min(defaults.height, room.height - OPENING_LIMITS.lintel - defaults.sill),
    );
    if (patch.kind === 'door') next.width = Math.max(next.width, 0.7);
  }
  for (const key of ['width', 'height', 'sill'] as const) next[key] = round2(next[key]);
  next.t = round4(Math.max(0, Math.min(1, next.t)));
  return checked({
    ...room,
    openings: room.openings.map((opening) => (opening.id === id ? next : opening)),
  });
}

export function removeOpening(room: StudioRoom, id: string): StudioRoom {
  return { ...room, openings: room.openings.filter((opening) => opening.id !== id) };
}

/**
 * Makes openings fit a changed room: lowers heads under the ceiling, shrinks
 * and slides openings to stay on their wall, and drops the ones that cannot.
 */
export function fitOpenings(room: StudioRoom): {
  room: StudioRoom;
  dropped: number;
  adjusted: number;
} {
  const edges = roomEdges(room);
  const kept: WallOpening[] = [];
  let dropped = 0;
  let adjusted = 0;
  const ordered = [...room.openings].sort((a, b) => a.edge - b.edge || a.t - b.t);
  for (const original of ordered) {
    const edge = edges[original.edge];
    if (!edge) {
      dropped += 1;
      continue;
    }
    const opening = { ...original };
    const maxHead = room.height - OPENING_LIMITS.lintel;
    if (opening.sill + opening.height > maxHead) {
      opening.sill =
        opening.kind === 'door'
          ? 0
          : round2(Math.max(0, Math.min(opening.sill, maxHead - opening.height)));
      opening.height = round2(Math.min(opening.height, maxHead - opening.sill));
    }
    const margin = OPENING_LIMITS.endMargin;
    const usable = edge.length - margin * 2;
    if (opening.width > usable) opening.width = Math.floor(usable * 100) / 100;
    const centre = Math.min(
      Math.max(opening.t * edge.length, margin + opening.width / 2),
      edge.length - margin - opening.width / 2,
    );
    opening.t = round4(centre / edge.length);
    const candidate = { ...room, openings: [...kept, opening] };
    if (openingsProblem(candidate, edges)) {
      dropped += 1;
      continue;
    }
    if (
      opening.t !== original.t ||
      opening.width !== original.width ||
      opening.height !== original.height ||
      opening.sill !== original.sill
    )
      adjusted += 1;
    kept.push(opening);
  }
  const order = new Map(room.openings.map((opening, index) => [opening.id, index]));
  kept.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { room: { ...room, openings: kept }, dropped, adjusted };
}

/** Lowest ceiling that keeps every opening (with its lintel). */
export function minimumHeightForOpenings(room: StudioRoom): number {
  return room.openings.reduce<number>(
    (lowest, opening) => Math.max(lowest, opening.sill + opening.height + OPENING_LIMITS.lintel),
    ROOM_LIMITS.height.min,
  );
}
