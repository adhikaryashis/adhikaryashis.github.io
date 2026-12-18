import { LIGHTING_PRESET_IDS, type LightingPresetId } from '@studio/asset-schema/lighting-ids';
import { CUSTOM_ITEM_TYPE, furniture, MAX_ITEMS, ROOM_SURFACES } from './catalog';
import {
  cleanName,
  customTextureIdOf,
  isCustomId,
  modelSizeProblem,
  type CustomModelRef,
} from './custom';
import { fitsInRoom, nearestFit, pieceShape } from './geometry';
import {
  fitOpenings,
  openingsProblem,
  rectangleRoom,
  roomEdges,
  roomOutline,
  ROOM_LIMITS,
  SHAPE_LIMITS,
  validateRoom,
  type StudioRoom,
  type WallOpening,
} from './room';
import {
  defaultMaterials,
  isAllowedMaterial,
  type MaterialIndex,
  type StudioDesign,
  type StudioItem,
} from './state';

/**
 * Share-link and autosave format: compact positional JSON, base64url-encoded.
 *
 * v2 (current):
 *   { v: 2, p: [[x, z], …], b?: [bulge per wall], h: height,
 *     o?: [[wall, t, width, height, sill, 'w' | 'd'], …],
 *     f: floor, w: walls, l: lighting,
 *     i: [[type, x, z, rot, {slot: material}, [id, name, w, d, h]?], …],
 *     t?: {textureId: name} }
 * v1 (migrated on read): { v: 1, r: [w, d, h], f, w, l, i } — a rectangle with
 * one fixed window centred on the left wall.
 *
 * Custom textures and models are referenced by id with their name (and a
 * model's size); the files themselves never enter a link. Decoding is
 * defensive (hand-validated, no zod on the client): unknown pieces are
 * dropped, invalid materials fall back to defaults, invalid rooms fall back to
 * the given design's room, invalid openings are dropped and pieces are moved
 * inside the room.
 */

export const DESIGN_VERSION = 2;
export const SHARE_HASH_KEY = 'design';

type EncodedItem =
  | [string, number, number, number, Record<string, string>]
  | [
      string,
      number,
      number,
      number,
      Record<string, string>,
      [string, string, number, number, number],
    ];

type Encoded = {
  v: number;
  p: Array<[number, number]>;
  b?: number[];
  h: number;
  o?: Array<[number, number, number, number, number, 'w' | 'd']>;
  f: string;
  w: string;
  l: string;
  i: EncodedItem[];
  t?: Record<string, string>;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const round4 = (value: number) => Math.round(value * 10000) / 10000;

/** Texture ids a design refers to (floor, walls, every slot). */
export function referencedTextureIds(design: StudioDesign): string[] {
  const ids = new Set<string>();
  for (const material of [
    design.floor,
    design.walls,
    ...design.items.flatMap((item) => Object.values(item.materials)),
  ]) {
    const id = customTextureIdOf(material);
    if (id) ids.add(id);
  }
  return [...ids];
}

/** Model references a design uses, one per model id. */
export function referencedModels(design: StudioDesign): CustomModelRef[] {
  const models = new Map<string, CustomModelRef>();
  for (const item of design.items) if (item.custom) models.set(item.custom.id, item.custom);
  return [...models.values()];
}

export function toEncoded(design: StudioDesign): Encoded {
  const { room } = design;
  const encoded: Encoded = {
    v: DESIGN_VERSION,
    p: room.vertices.map((p) => [round2(p.x), round2(p.z)]),
    h: room.height,
    f: design.floor,
    w: design.walls,
    l: design.lighting,
    i: design.items.map((item): EncodedItem => {
      const base: [string, number, number, number, Record<string, string>] = [
        item.type,
        round3(item.x),
        round3(item.z),
        item.rotation,
        item.materials,
      ];
      if (!item.custom) return base;
      const { id, name, width, depth, height } = item.custom;
      return [...base, [id, name, width, depth, height]];
    }),
  };
  if (room.bulges.some((bulge) => bulge !== 0)) encoded.b = room.bulges.map(round2);
  if (room.openings.length > 0)
    encoded.o = room.openings.map((o) => [
      o.edge,
      round4(o.t),
      round2(o.width),
      round2(o.height),
      round2(o.sill),
      o.kind === 'door' ? 'd' : 'w',
    ]);
  const textures = referencedTextureIds(design);
  if (textures.length > 0)
    encoded.t = Object.fromEntries(
      textures.map((id) => [id, design.textureNames[id] ?? 'Custom texture']),
    );
  return encoded;
}

function base64UrlEncode(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): string {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

export function encodeDesign(design: StudioDesign): string {
  return base64UrlEncode(JSON.stringify(toEncoded(design)));
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const clampTo = (value: unknown, limits: { min: number; max: number }, fallback: number) =>
  isFiniteNumber(value) ? Math.min(limits.max, Math.max(limits.min, round2(value))) : fallback;

function decodeRoomV2(data: Partial<Encoded>, fallback: StudioRoom): StudioRoom {
  const height = clampTo(data.h, ROOM_LIMITS.height, fallback.height);
  const points = Array.isArray(data.p) ? data.p.slice(0, SHAPE_LIMITS.vertices.max + 1) : [];
  const vertices = points.flatMap((point) =>
    Array.isArray(point) && isFiniteNumber(point[0]) && isFiniteNumber(point[1])
      ? [{ x: round2(point[0]), z: round2(point[1]) }]
      : [],
  );
  const bulges = vertices.map((_, i) => {
    const value = Array.isArray(data.b) ? data.b[i] : 0;
    return isFiniteNumber(value) ? round2(value) : 0;
  });
  const shell: StudioRoom = { vertices, bulges, height, openings: [] };
  if (vertices.length !== points.length || validateRoom(shell))
    return fitOpenings({ ...fallback, height }).room;
  const edges = roomEdges(shell);
  const openings: WallOpening[] = [];
  for (const entry of Array.isArray(data.o) ? data.o.slice(0, 64) : []) {
    if (!Array.isArray(entry)) continue;
    const [edge, t, width, openingHeight, sill, kind] = entry as unknown[];
    if (![edge, t, width, openingHeight, sill].every(isFiniteNumber)) continue;
    const opening: WallOpening = {
      id: `o${openings.length + 1}`,
      edge: edge as number,
      t: round4(t as number),
      width: round2(width as number),
      height: round2(openingHeight as number),
      sill: kind === 'd' ? 0 : round2(sill as number),
      kind: kind === 'd' ? 'door' : 'window',
    };
    if (!openingsProblem({ ...shell, openings: [...openings, opening] }, edges))
      openings.push(opening);
  }
  return { ...shell, openings };
}

function decodeModelRef(value: unknown): CustomModelRef | null {
  if (!Array.isArray(value)) return null;
  const [id, name, width, depth, height] = value as unknown[];
  if (!isCustomId(id) || ![width, depth, height].every(isFiniteNumber)) return null;
  const dimensions = {
    width: round3(width as number),
    depth: round3(depth as number),
    height: round3(height as number),
  };
  if (modelSizeProblem(dimensions)) return null;
  return {
    id,
    name: cleanName(typeof name === 'string' ? name : '', 'Custom model'),
    ...dimensions,
  };
}

/** Parses an encoded design object (already JSON-decoded). Returns null when unusable. */
export function fromEncoded(
  raw: unknown,
  index: MaterialIndex,
  fallback: StudioDesign,
): StudioDesign | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Partial<Encoded> & { r?: unknown };
  let room: StudioRoom;
  if (data.v === 1) {
    const [w, d, h] = Array.isArray(data.r) ? (data.r as unknown[]) : [];
    const width = clampTo(w, ROOM_LIMITS.width, 5.4);
    const depth = clampTo(d, ROOM_LIMITS.depth, 4.4);
    const height = clampTo(h, ROOM_LIMITS.height, fallback.room.height);
    room = rectangleRoom(width, depth, height);
  } else if (data.v === DESIGN_VERSION) {
    room = decodeRoomV2(data, fallback.room);
  } else return null;

  const accepts = (families: readonly string[], value: unknown): value is string =>
    typeof value === 'string' &&
    (customTextureIdOf(value) !== null ||
      isAllowedMaterial(index, families as Parameters<typeof isAllowedMaterial>[1], value));
  const surface = (id: 'floor' | 'walls', value: unknown) => {
    const spec = ROOM_SURFACES.find((candidate) => candidate.id === id);
    return spec && accepts(spec.families, value) ? value : fallback[id];
  };
  const lighting = (LIGHTING_PRESET_IDS as readonly string[]).includes(data.l as string)
    ? (data.l as LightingPresetId)
    : fallback.lighting;

  const polygon = roomOutline(room);
  const items: StudioItem[] = [];
  for (const entry of Array.isArray(data.i) ? data.i.slice(0, MAX_ITEMS) : []) {
    if (!Array.isArray(entry)) continue;
    const [type, x, z, rotation, materials, customRef] = entry as unknown[];
    let item: Omit<StudioItem, 'x' | 'z' | 'rotation'>;
    if (type === CUSTOM_ITEM_TYPE) {
      const custom = decodeModelRef(customRef);
      if (!custom) continue;
      item = { uid: `i${items.length + 1}`, type: CUSTOM_ITEM_TYPE, materials: {}, custom };
    } else {
      const definition = typeof type === 'string' ? furniture(type) : undefined;
      if (!definition) continue;
      const chosen =
        materials && typeof materials === 'object' ? (materials as Record<string, unknown>) : {};
      const resolved = defaultMaterials(definition.type);
      for (const slot of definition.slots) {
        const value = chosen[slot.id];
        if (accepts(slot.families, value)) resolved[slot.id] = value;
      }
      item = { uid: `i${items.length + 1}`, type: definition.type, materials: resolved };
    }
    const shape = pieceShape(item)!;
    const wanted = {
      x: isFiniteNumber(x) ? x : 0,
      z: isFiniteNumber(z) ? z : 0,
      rotation: isFiniteNumber(rotation) ? ((Math.round(rotation) % 360) + 360) % 360 : 0,
    };
    const placement = fitsInRoom(shape, wanted, polygon)
      ? { ...wanted, x: round3(wanted.x), z: round3(wanted.z) }
      : nearestFit(shape, wanted, polygon);
    items.push({ ...item, ...placement });
  }

  const design: StudioDesign = {
    room,
    floor: surface('floor', data.f),
    walls: surface('walls', data.w),
    lighting,
    items,
    textureNames: {},
  };
  const names = data.t && typeof data.t === 'object' ? (data.t as Record<string, unknown>) : {};
  for (const id of referencedTextureIds(design)) {
    const name = names[id];
    design.textureNames[id] = cleanName(typeof name === 'string' ? name : '', 'Custom texture');
  }
  return design;
}

export function decodeDesign(
  value: string,
  index: MaterialIndex,
  fallback: StudioDesign,
): StudioDesign | null {
  try {
    return fromEncoded(JSON.parse(base64UrlDecode(value)), index, fallback);
  } catch {
    return null;
  }
}

/** Reads `#design=…` from a URL hash. */
export function designFromHash(
  hash: string,
  index: MaterialIndex,
  fallback: StudioDesign,
): StudioDesign | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const value = params.get(SHARE_HASH_KEY);
  return value ? decodeDesign(value, index, fallback) : null;
}
