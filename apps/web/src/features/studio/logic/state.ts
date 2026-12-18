import type { LightingPresetId } from '@studio/asset-schema/lighting-ids';
import {
  CUSTOM_ITEM_TYPE,
  furniture,
  MAX_ITEMS,
  ROOM_SURFACES,
  type MaterialFamily,
} from './catalog';
import { customTextureIdOf, type CustomModelRef } from './custom';
import {
  boxesOverlap,
  clampToRoom,
  findFreePlacement,
  fitsInRoom,
  footprintBox,
  nearestFit,
  pieceShape,
  type Box,
  type Placement,
} from './geometry';
import type { Vec2 } from './polygon';
import {
  addOpeningToRoom,
  deleteVertex,
  fitOpenings,
  insertVertex,
  moveVertex,
  openingName,
  presetRoom,
  rectangleRoom,
  rectangleSize,
  rectangleVertices,
  removeOpening,
  roomBounds,
  roomOutline,
  ROOM_LIMITS,
  SHAPE_PRESETS,
  setBulge,
  updateOpening,
  validateRoom,
  wallName,
  type OpeningKind,
  type OpeningPatch,
  type RoomEdit,
  type ShapePresetId,
  type StudioRoom,
} from './room';

/** id → material family, for validating material choices. */
export type MaterialIndex = ReadonlyMap<string, MaterialFamily>;

export interface StudioItem {
  uid: string;
  type: string;
  x: number;
  z: number;
  /** Degrees, 0–359. */
  rotation: number;
  materials: Record<string, string>;
  /** Set when `type` is the custom-model type. */
  custom?: CustomModelRef;
}

export interface StudioDesign {
  room: StudioRoom;
  floor: string;
  walls: string;
  lighting: LightingPresetId;
  items: StudioItem[];
  /** Names of the visitor's own textures this design uses, by texture id. */
  textureNames: Record<string, string>;
}

export interface StudioNotice {
  /** Increases with every notice, so a repeated message is still announced. */
  id: number;
  message: string;
}

export interface StudioState {
  design: StudioDesign;
  selected: string | null;
  past: StudioDesign[];
  future: StudioDesign[];
  nextId: number;
  /** Why the last edit was refused or adjusted (not part of the design or history). */
  notice: StudioNotice | null;
}

export type StudioAction =
  | { type: 'add'; furniture: string }
  | { type: 'add-custom'; model: CustomModelRef }
  | { type: 'move'; uid: string; x: number; z: number; record?: boolean }
  | { type: 'nudge'; uid: string; dx: number; dz: number }
  | { type: 'rotate'; uid: string; delta: number }
  | { type: 'remove'; uid: string }
  | { type: 'duplicate'; uid: string }
  | { type: 'set-material'; uid: string; slot: string; material: string; label?: string }
  | { type: 'set-surface'; surface: 'floor' | 'walls'; material: string; label?: string }
  | { type: 'resize'; width?: number; depth?: number; height?: number }
  | { type: 'shape-preset'; preset: ShapePresetId }
  | { type: 'move-vertex'; index: number; x: number; z: number; record?: boolean }
  | { type: 'insert-vertex'; edge: number }
  | { type: 'delete-vertex'; index: number }
  | { type: 'set-bulge'; edge: number; bulge: number; record?: boolean }
  | { type: 'add-opening'; edge: number; kind: OpeningKind }
  | { type: 'update-opening'; id: string; patch: OpeningPatch; record?: boolean }
  | { type: 'remove-opening'; id: string }
  | { type: 'custom-model-size'; id: string; width: number; depth: number; height: number }
  | { type: 'rename-custom'; id: string; name: string }
  | { type: 'forget-texture'; id: string }
  | { type: 'forget-model'; id: string }
  | { type: 'set-lighting'; lighting: LightingPresetId }
  | { type: 'select'; uid: string | null }
  | { type: 'checkpoint' }
  | { type: 'load'; design: StudioDesign }
  | { type: 'undo' }
  | { type: 'redo' };

const HISTORY_LIMIT = 80;

export const EMPTY_DESIGN: StudioDesign = {
  room: rectangleRoom(5.4, 4.4, 2.8),
  floor: 'natural-oak',
  walls: 'lime-plaster',
  lighting: 'afternoon',
  items: [],
  textureNames: {},
};

export function createInitialState(design: StudioDesign = EMPTY_DESIGN): StudioState {
  const nextId =
    design.items.reduce((max, item) => Math.max(max, Number(item.uid.replace(/\D/g, '')) || 0), 0) +
    1;
  return { design, selected: null, past: [], future: [], nextId, notice: null };
}

const clampRange = (value: number, { min, max }: { min: number; max: number }) =>
  Math.round(Math.min(max, Math.max(min, value)) * 100) / 100;
const wrap = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

/** Default material per slot. */
export function defaultMaterials(type: string): Record<string, string> {
  const definition = furniture(type);
  return Object.fromEntries((definition?.slots ?? []).map((slot) => [slot.id, slot.default]));
}

export function isAllowedMaterial(
  index: MaterialIndex,
  families: readonly MaterialFamily[],
  material: string,
): boolean {
  const family = index.get(material);
  return family !== undefined && families.includes(family);
}

/** Catalogue materials must suit the slot; the visitor's own textures suit any slot. */
function acceptsMaterial(
  index: MaterialIndex,
  families: readonly MaterialFamily[],
  material: string,
): boolean {
  return customTextureIdOf(material) !== null || isAllowedMaterial(index, families, material);
}

/** Sampled room outline, cached per room object (rooms are immutable). */
const outlines = new WeakMap<StudioRoom, Vec2[]>();
export function outlineOf(room: StudioRoom): Vec2[] {
  let outline = outlines.get(room);
  if (!outline) {
    outline = roomOutline(room);
    outlines.set(room, outline);
  }
  return outline;
}

function withItem(
  design: StudioDesign,
  uid: string,
  update: (item: StudioItem) => StudioItem,
): StudioDesign {
  let changed = false;
  const items = design.items.map((item) => {
    if (item.uid !== uid) return item;
    const next = update(item);
    if (next !== item) changed = true;
    return next;
  });
  return changed ? { ...design, items } : design;
}

function place(
  design: StudioDesign,
  item: StudioItem,
  x: number,
  z: number,
  rotation: number,
): StudioItem {
  const shape = pieceShape(item);
  if (!shape) return item;
  const next = clampToRoom(shape, { x, z, rotation }, outlineOf(design.room), item);
  return next.x === item.x && next.z === item.z && next.rotation === item.rotation
    ? item
    : { ...item, ...next };
}

/** Moves pieces that no longer fit after a room change to the nearest spot that does. */
/**
 * Keeps every piece inside a changed room. Pieces that still fit stay put;
 * the others move to the nearest spot that fits, largest first, preferring a
 * spot that clears the pieces already placed. When a large piece has no clear
 * spot, the smaller pieces it lands on are moved out of its way (once each).
 * Rugs neither block nor are blocked.
 */
function refit(design: StudioDesign, room: StudioRoom): StudioDesign {
  const polygon = outlineOf(room);
  const items = [...design.items];
  const shapes = items.map((item) => pieceShape(item));
  const queue = items
    .map((item, i) => i)
    .filter((i) => {
      const shape = shapes[i];
      return shape !== undefined && !fitsInRoom(shape, items[i]!, polygon);
    });
  if (queue.length === 0) return { ...design, room };
  const area = (i: number) => (shapes[i] ? shapes[i].width * shapes[i].depth : 0);
  queue.sort((a, b) => area(b) - area(a));
  const boxes = new Map<number, Box>();
  items.forEach((item, i) => {
    const shape = shapes[i];
    if (shape?.layer === 'object' && !queue.includes(i)) boxes.set(i, footprintBox(shape, item));
  });
  const displaced = new Set<number>();
  while (queue.length > 0) {
    const i = queue.shift()!;
    const shape = shapes[i]!;
    const blocking = shape.layer === 'object';
    const overlapping = (candidate: Placement) =>
      [...boxes].filter(([, box]) => boxesOverlap(footprintBox(shape, candidate), box, 0.02));
    const placement = nearestFit(
      shape,
      items[i]!,
      polygon,
      blocking ? (candidate) => overlapping(candidate).length === 0 : undefined,
    );
    items[i] = { ...items[i]!, ...placement };
    if (!blocking) continue;
    for (const [other] of overlapping(placement)) {
      if (displaced.has(other) || area(other) >= area(i)) continue;
      displaced.add(other);
      boxes.delete(other);
      queue.push(other);
    }
    boxes.set(i, footprintBox(shape, placement));
  }
  return { ...design, room, items };
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

interface EditResult {
  design: StudioDesign;
  selected?: string | null;
  nextId?: number;
  notice?: string;
}

function roomEdit(design: StudioDesign, edit: RoomEdit, success?: string): EditResult {
  if (!edit.room) return { design, notice: edit.error };
  if (edit.room === design.room) return { design };
  return { design: refit(design, edit.room), notice: success };
}

/** Applies an edit to the design (no history). Returns the same design when nothing changed. */
function edit(state: StudioState, action: StudioAction, index: MaterialIndex): EditResult {
  const { design } = state;
  switch (action.type) {
    case 'add': {
      const definition = furniture(action.furniture);
      if (!definition) return { design };
      if (design.items.length >= MAX_ITEMS)
        return { design, notice: `The room holds at most ${MAX_ITEMS} pieces.` };
      const uid = `i${state.nextId}`;
      const placement = findFreePlacement(definition, design.items, design.room);
      const item: StudioItem = {
        uid,
        type: definition.type,
        ...placement,
        materials: defaultMaterials(definition.type),
      };
      return {
        design: { ...design, items: [...design.items, item] },
        selected: uid,
        nextId: state.nextId + 1,
      };
    }
    case 'add-custom': {
      if (design.items.length >= MAX_ITEMS)
        return { design, notice: `The room holds at most ${MAX_ITEMS} pieces.` };
      const uid = `i${state.nextId}`;
      const model = action.model;
      const placement = findFreePlacement(
        { width: model.width, depth: model.depth, anchor: 'free', layer: 'object' },
        design.items,
        design.room,
      );
      const item: StudioItem = {
        uid,
        type: CUSTOM_ITEM_TYPE,
        ...placement,
        materials: {},
        custom: { ...model },
      };
      return {
        design: { ...design, items: [...design.items, item] },
        selected: uid,
        nextId: state.nextId + 1,
      };
    }
    case 'move':
      return {
        design: withItem(design, action.uid, (item) =>
          place(design, item, action.x, action.z, item.rotation),
        ),
      };
    case 'nudge':
      return {
        design: withItem(design, action.uid, (item) =>
          place(design, item, item.x + action.dx, item.z + action.dz, item.rotation),
        ),
      };
    case 'rotate':
      return {
        design: withItem(design, action.uid, (item) =>
          place(design, item, item.x, item.z, wrap(item.rotation + action.delta)),
        ),
      };
    case 'remove': {
      if (!design.items.some((item) => item.uid === action.uid)) return { design };
      return {
        design: { ...design, items: design.items.filter((item) => item.uid !== action.uid) },
        selected: state.selected === action.uid ? null : state.selected,
      };
    }
    case 'duplicate': {
      const source = design.items.find((item) => item.uid === action.uid);
      const shape = source && pieceShape(source);
      if (!source || !shape) return { design };
      if (design.items.length >= MAX_ITEMS)
        return { design, notice: `The room holds at most ${MAX_ITEMS} pieces.` };
      const uid = `i${state.nextId}`;
      const placement = clampToRoom(
        shape,
        { x: source.x + 0.4, z: source.z + 0.4, rotation: source.rotation },
        outlineOf(design.room),
        source,
      );
      const copy: StudioItem = {
        ...source,
        ...placement,
        uid,
        materials: { ...source.materials },
        ...(source.custom ? { custom: { ...source.custom } } : {}),
      };
      return {
        design: { ...design, items: [...design.items, copy] },
        selected: uid,
        nextId: state.nextId + 1,
      };
    }
    case 'set-material': {
      const next = withItem(design, action.uid, (item) => {
        const slot = furniture(item.type)?.slots.find((candidate) => candidate.id === action.slot);
        if (
          !slot ||
          item.materials[slot.id] === action.material ||
          !acceptsMaterial(index, slot.families, action.material)
        )
          return item;
        return { ...item, materials: { ...item.materials, [slot.id]: action.material } };
      });
      return { design: rememberTexture(next, action.material, action.label) };
    }
    case 'set-surface': {
      const surface = ROOM_SURFACES.find((candidate) => candidate.id === action.surface);
      if (
        !surface ||
        design[action.surface] === action.material ||
        !acceptsMaterial(index, surface.families, action.material)
      )
        return { design };
      return {
        design: rememberTexture(
          { ...design, [action.surface]: action.material },
          action.material,
          action.label,
        ),
      };
    }
    case 'resize': {
      let room = design.room;
      const notes: string[] = [];
      if (action.width !== undefined || action.depth !== undefined) {
        const rectangle = rectangleSize(room);
        const bounds = roomBounds(room);
        const width = clampRange(
          action.width ?? rectangle?.width ?? bounds.width,
          ROOM_LIMITS.width,
        );
        const depth = clampRange(
          action.depth ?? rectangle?.depth ?? bounds.depth,
          ROOM_LIMITS.depth,
        );
        if (!rectangle || rectangle.width !== width || rectangle.depth !== depth) {
          room = {
            ...room,
            vertices: rectangleVertices(width, depth),
            bulges: [0, 0, 0, 0],
            openings: rectangle ? room.openings : room.openings.filter((o) => o.edge < 4),
          };
          if (!rectangle) notes.push('The room is a rectangle again. Undo to get your shape back.');
        }
      }
      if (action.height !== undefined) {
        const height = clampRange(action.height, ROOM_LIMITS.height);
        if (height !== room.height) room = { ...room, height };
      }
      if (room === design.room) return { design };
      const fitted = fitOpenings(room);
      if (fitted.dropped > 0)
        notes.push(`${plural(fitted.dropped, 'opening')} no longer fit and were removed.`);
      return roomEdit(
        design,
        validateRoom(fitted.room) ? { error: validateRoom(fitted.room)! } : { room: fitted.room },
        notes.join(' ') || undefined,
      );
    }
    case 'shape-preset': {
      const bounds = roomBounds(design.room);
      const room = presetRoom(
        action.preset,
        clampRange(bounds.width, ROOM_LIMITS.width),
        clampRange(bounds.depth, ROOM_LIMITS.depth),
        design.room.height,
      );
      const label = SHAPE_PRESETS.find((preset) => preset.id === action.preset)?.label ?? 'New';
      const error = validateRoom(room);
      return roomEdit(
        design,
        error ? { error } : { room },
        `${label} room. Openings were reset to one window; undo to go back.`,
      );
    }
    case 'move-vertex':
      return roomEdit(design, moveVertex(design.room, action.index, { x: action.x, z: action.z }));
    case 'insert-vertex':
      return roomEdit(design, insertVertex(design.room, action.edge));
    case 'delete-vertex': {
      const result = deleteVertex(design.room, action.index);
      return roomEdit(
        design,
        result,
        result.dropped
          ? `${plural(result.dropped, 'opening')} didn't fit the joined wall and were removed.`
          : undefined,
      );
    }
    case 'set-bulge':
      return roomEdit(design, setBulge(design.room, action.edge, action.bulge));
    case 'add-opening':
      return roomEdit(design, addOpeningToRoom(design.room, action.edge, action.kind));
    case 'update-opening':
      return roomEdit(design, updateOpening(design.room, action.id, action.patch));
    case 'remove-opening': {
      const opening = design.room.openings.find((candidate) => candidate.id === action.id);
      if (!opening) return { design };
      return {
        design: { ...design, room: removeOpening(design.room, action.id) },
        notice: `${openingName(opening)} removed from ${wallName(opening.edge)}.`,
      };
    }
    case 'custom-model-size': {
      if (!design.items.some((item) => item.custom?.id === action.id)) return { design };
      const polygon = outlineOf(design.room);
      const items = design.items.map((item) => {
        if (item.custom?.id !== action.id) return item;
        const custom = {
          ...item.custom,
          width: action.width,
          depth: action.depth,
          height: action.height,
        };
        const placement = fitsInRoom(custom, item, polygon)
          ? item
          : nearestFit(custom, item, polygon);
        return { ...item, x: placement.x, z: placement.z, custom };
      });
      return { design: { ...design, items } };
    }
    case 'rename-custom': {
      let changed = false;
      const items = design.items.map((item) => {
        if (item.custom?.id !== action.id || item.custom.name === action.name) return item;
        changed = true;
        return { ...item, custom: { ...item.custom, name: action.name } };
      });
      const textureNames =
        action.id in design.textureNames && design.textureNames[action.id] !== action.name
          ? { ...design.textureNames, [action.id]: action.name }
          : design.textureNames;
      if (!changed && textureNames === design.textureNames) return { design };
      return { design: { ...design, items, textureNames } };
    }
    case 'forget-texture': {
      const reference = `custom:${action.id}`;
      const uses =
        design.floor === reference ||
        design.walls === reference ||
        design.items.some((item) => Object.values(item.materials).includes(reference));
      if (!uses) return { design };
      const surfaceDefault = (id: 'floor' | 'walls') =>
        ROOM_SURFACES.find((surface) => surface.id === id)!.default;
      const items = design.items.map((item) => {
        if (!Object.values(item.materials).includes(reference)) return item;
        const defaults = defaultMaterials(item.type);
        const materials = Object.fromEntries(
          Object.entries(item.materials).map(([slot, material]) => [
            slot,
            material === reference ? (defaults[slot] ?? material) : material,
          ]),
        );
        return { ...item, materials };
      });
      const { [action.id]: _removed, ...textureNames } = design.textureNames;
      return {
        design: {
          ...design,
          floor: design.floor === reference ? surfaceDefault('floor') : design.floor,
          walls: design.walls === reference ? surfaceDefault('walls') : design.walls,
          items,
          textureNames,
        },
      };
    }
    case 'forget-model': {
      const items = design.items.filter((item) => item.custom?.id !== action.id);
      if (items.length === design.items.length) return { design };
      return {
        design: { ...design, items },
        selected: items.some((item) => item.uid === state.selected) ? state.selected : null,
      };
    }
    case 'set-lighting':
      return {
        design:
          design.lighting === action.lighting ? design : { ...design, lighting: action.lighting },
      };
    default:
      return { design };
  }
}

function rememberTexture(design: StudioDesign, material: string, label?: string): StudioDesign {
  const id = customTextureIdOf(material);
  if (!id || !label || design.textureNames[id] === label) return design;
  return { ...design, textureNames: { ...design.textureNames, [id]: label } };
}

/** Builds the reducer for a given material index (pure; history-aware). */
export function createStudioReducer(index: MaterialIndex) {
  return function studioReducer(state: StudioState, action: StudioAction): StudioState {
    switch (action.type) {
      case 'select':
        if (action.uid !== null && !state.design.items.some((item) => item.uid === action.uid))
          return state;
        return state.selected === action.uid ? state : { ...state, selected: action.uid };
      case 'checkpoint':
        return { ...state, past: [...state.past, state.design].slice(-HISTORY_LIMIT), future: [] };
      case 'undo': {
        const previous = state.past.at(-1);
        if (!previous) return state;
        return {
          ...state,
          design: previous,
          past: state.past.slice(0, -1),
          future: [state.design, ...state.future],
          selected: keepSelection(previous, state.selected),
        };
      }
      case 'redo': {
        const [next, ...rest] = state.future;
        if (!next) return state;
        return {
          ...state,
          design: next,
          past: [...state.past, state.design],
          future: rest,
          selected: keepSelection(next, state.selected),
        };
      }
      case 'load': {
        const fresh = createInitialState(action.design);
        return {
          ...fresh,
          nextId: Math.max(fresh.nextId, state.nextId),
          past: [...state.past, state.design].slice(-HISTORY_LIMIT),
        };
      }
      default: {
        const result = edit(state, action, index);
        const notice =
          result.notice === undefined
            ? state.notice
            : { id: (state.notice?.id ?? 0) + 1, message: result.notice };
        if (
          result.design === state.design &&
          result.selected === undefined &&
          notice === state.notice
        )
          return state;
        const live =
          (action.type === 'move' ||
            action.type === 'move-vertex' ||
            action.type === 'set-bulge' ||
            action.type === 'update-opening') &&
          action.record === false;
        const record = !live && result.design !== state.design;
        return {
          ...state,
          design: result.design,
          selected: result.selected === undefined ? state.selected : result.selected,
          nextId: result.nextId ?? state.nextId,
          past: record ? [...state.past, state.design].slice(-HISTORY_LIMIT) : state.past,
          future: record ? [] : state.future,
          notice,
        };
      }
    }
  };
}

function keepSelection(design: StudioDesign, selected: string | null): string | null {
  return selected && design.items.some((item) => item.uid === selected) ? selected : null;
}
