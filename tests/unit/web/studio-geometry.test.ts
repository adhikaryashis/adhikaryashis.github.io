import { describe, expect, it } from 'vitest';
import { materials } from '@/content/materials';
import { furniture } from '@/features/studio/logic/catalog';
import {
  cleanName,
  CUSTOM_LIMITS,
  customTextureIdOf,
  detectUnit,
  glbJson,
  gltfExtensions,
  gltfExternalUris,
  modelDimensions,
  modelFormatOf,
  modelSizeProblem,
  storageProblem,
} from '@/features/studio/logic/custom';
import {
  clampToRoom,
  facingAwayFrom,
  findFreePlacement,
  fitsInRoom,
  footprintBox,
  boxesOverlap,
  pieceShape,
} from '@/features/studio/logic/geometry';
import {
  footprintCorners,
  footprintInside,
  isSimplePolygon,
  makeEdge,
  pointInPolygon,
  sampleEdge,
  sampleOutline,
  signedArea,
  wallPanels,
  type Vec2,
} from '@/features/studio/logic/polygon';
import {
  addOpeningToRoom,
  defaultWindow,
  deleteVertex,
  fitOpenings,
  insertVertex,
  moveVertex,
  presetRoom,
  rectangleRoom,
  rectangleSize,
  roomArea,
  roomEdges,
  setBulge,
  SHAPE_PRESETS,
  updateOpening,
  validateRoom,
  type StudioRoom,
} from '@/features/studio/logic/room';
import { decodeDesign, encodeDesign } from '@/features/studio/logic/serialize';
import {
  createInitialState,
  createStudioReducer,
  EMPTY_DESIGN,
  type MaterialIndex,
  type StudioDesign,
  type StudioState,
} from '@/features/studio/logic/state';
import { summarizeDesign } from '@/features/studio/logic/summary';
import { STUDIO_TEMPLATES, studioTemplate } from '@/features/studio/logic/templates';

const index: MaterialIndex = new Map(materials.map((material) => [material.id, material.category]));
const reduce = createStudioReducer(index);
const run = (state: StudioState, ...actions: Parameters<typeof reduce>[1][]) =>
  actions.reduce(reduce, state);
const label = (id: string) => materials.find((material) => material.id === id)?.label ?? id;

const square = (size: number): Vec2[] => [
  { x: -size / 2, z: -size / 2 },
  { x: size / 2, z: -size / 2 },
  { x: size / 2, z: size / 2 },
  { x: -size / 2, z: size / 2 },
];

/** A pentagon room (5 × 5 m box) with no openings. */
const pentagon = (): StudioRoom => ({ ...presetRoom('pentagon', 6, 6, 2.8), openings: [] });

const toBase64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('polygons', () => {
  it('measures area with a positive orientation for room outlines', () => {
    expect(signedArea(square(4))).toBeCloseTo(16);
    expect(signedArea([...square(4)].reverse())).toBeCloseTo(-16);
  });

  it('detects self-intersections, touching walls and fold-backs', () => {
    expect(isSimplePolygon(square(4))).toBe(true);
    const bowtie = [
      { x: 0, z: 0 },
      { x: 2, z: 2 },
      { x: 2, z: 0 },
      { x: 0, z: 2 },
    ];
    expect(isSimplePolygon(bowtie)).toBe(false);
    // A vertex touching a non-adjacent wall.
    const touching = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 4, z: 4 },
      { x: 2, z: 0 },
      { x: 0, z: 4 },
    ];
    expect(isSimplePolygon(touching)).toBe(false);
    const foldBack = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 2, z: 0 },
    ];
    expect(isSimplePolygon(foldBack)).toBe(false);
  });

  it('tests points inside polygons, counting the boundary as inside', () => {
    const room = square(4);
    expect(pointInPolygon({ x: 0, z: 0 }, room)).toBe(true);
    expect(pointInPolygon({ x: 2, z: 0 }, room)).toBe(true);
    expect(pointInPolygon({ x: 2.01, z: 0 }, room)).toBe(false);
  });

  it('samples a curved wall through its offset midpoint, with the arc length of a circle', () => {
    // A semicircle on a 4 m chord: radius 2, length 2π.
    const edge = makeEdge({ x: -2, z: 0 }, { x: 2, z: 0 }, 2);
    expect(edge.curved).toBe(true);
    expect(edge.length).toBeCloseTo(2 * Math.PI, 5);
    const mid = edge.at(0.5);
    // Outward normal of a left-to-right edge is −z; the curve bulges that way.
    expect(mid.p.x).toBeCloseTo(0);
    expect(mid.p.z).toBeCloseTo(-2);
    expect(mid.n.z).toBeCloseTo(-1);
    const points = sampleEdge(edge);
    expect(points[0]).toEqual({ x: -2, z: 0 });
    expect(points.at(-1)).toEqual({ x: 2, z: 0 });
    for (const point of points) expect(Math.hypot(point.x, point.z)).toBeCloseTo(2, 6);
    // Inward bulges curve into the room and clamp to a semicircle.
    const inward = makeEdge({ x: -2, z: 0 }, { x: 2, z: 0 }, -9);
    expect(inward.bulge).toBeCloseTo(-2);
    expect(inward.at(0.5).p.z).toBeCloseTo(2);
    expect(inward.at(0.5).n.z).toBeCloseTo(-1);
  });

  it('includes curved walls in point-in-polygon tests', () => {
    const room = { vertices: square(4), bulges: [1, 0, 0, 0] };
    const outline = sampleOutline(room);
    // Beyond the straight back wall, but inside the bulge.
    expect(pointInPolygon({ x: 0, z: -2.8 }, outline)).toBe(true);
    expect(pointInPolygon({ x: 0, z: -3.1 }, outline)).toBe(false);
    const inward = sampleOutline({ vertices: square(4), bulges: [-1, 0, 0, 0] });
    expect(pointInPolygon({ x: 0, z: -1.2 }, inward)).toBe(false);
    expect(pointInPolygon({ x: 0, z: -0.8 }, inward)).toBe(true);
  });

  it('keeps footprints inside concave rooms, rejecting ones a wall corner pokes into', () => {
    const lShape = presetRoom('l-shape', 6, 6, 2.8);
    const outline = sampleOutline(lShape);
    // The notch is the front-right quarter (x > 0.3, z > 0.3).
    expect(footprintInside(footprintCorners(1, 1, -1.5, 1.5, 0), outline)).toBe(true);
    expect(footprintInside(footprintCorners(1, 1, 1.5, 1.5, 0), outline)).toBe(false);
    // A long diagonal piece across the reflex corner at (0.3, 0.3): all four of its
    // corners are in the room's two arms, but the wall corner pokes into it.
    const diagonal = footprintCorners(3.54, 0.4, 0.25, 0.25, -45);
    for (const corner of diagonal) expect(pointInPolygon(corner, outline)).toBe(true);
    expect(footprintInside(diagonal, outline)).toBe(false);
  });
});

describe('wall panels', () => {
  it('decomposes a wall into piers, sill and head panels around openings', () => {
    const panels = wallPanels(4, 2.8, [
      { start: 1, end: 2, sill: 0.9, head: 2.1 },
      { start: 2.5, end: 3.4, sill: 0, head: 2.1 },
    ]);
    expect(panels).toEqual([
      { s0: 0, s1: 1, y0: 0, y1: 2.8 },
      { s0: 1, s1: 2, y0: 0, y1: 0.9 },
      { s0: 1, s1: 2, y0: 2.1, y1: 2.8 },
      { s0: 2, s1: 2.5, y0: 0, y1: 2.8 },
      { s0: 2.5, s1: 3.4, y0: 2.1, y1: 2.8 },
      { s0: 3.4, s1: 4, y0: 0, y1: 2.8 },
    ]);
    const area = panels.reduce((sum, p) => sum + (p.s1 - p.s0) * (p.y1 - p.y0), 0);
    expect(area).toBeCloseTo(4 * 2.8 - 1 * 1.2 - 0.9 * 2.1);
  });

  it('refuses overlapping or out-of-range openings', () => {
    expect(() =>
      wallPanels(4, 2.8, [
        { start: 1, end: 2, sill: 1, head: 2 },
        { start: 1.5, end: 2.5, sill: 1, head: 2 },
      ]),
    ).toThrow(/overlap/);
    expect(() => wallPanels(4, 2.8, [{ start: 3, end: 4.5, sill: 1, head: 2 }])).toThrow(/length/);
    expect(() => wallPanels(4, 2.8, [{ start: 1, end: 2, sill: 1, head: 3 }])).toThrow(/height/);
  });
});

describe('room validation and edits', () => {
  it('accepts the default rectangle, its migrated window and every preset', () => {
    expect(validateRoom(EMPTY_DESIGN.room)).toBeNull();
    for (const preset of SHAPE_PRESETS) {
      const room = presetRoom(preset.id, 5.4, 4.4, 2.8);
      expect(validateRoom(room), preset.id).toBeNull();
      expect(room.openings, preset.id).toHaveLength(1);
    }
  });

  it('rejects crossing walls, tiny floors, short walls and oversized rooms with a message', () => {
    const room = rectangleRoom(4, 4, 2.8, []);
    expect(moveVertex(room, 2, { x: -3, z: -3 }).error).toMatch(/cross/);
    expect(moveVertex(room, 2, { x: -1.6, z: -1.6 }).error).toMatch(/smaller|cross/);
    expect(moveVertex(room, 1, { x: -1.8, z: -2 }).error).toMatch(/shorter/);
    expect(moveVertex(room, 1, { x: 15, z: -2 }).error).toMatch(/longer|across|larger/);
    expect(moveVertex(room, 1, { x: 2.5, z: -2.5 }).room?.vertices[1]).toEqual({ x: 2.5, z: -2.5 });
  });

  it('keeps a valid room when a move would leave its openings off the wall', () => {
    const room = rectangleRoom(5, 4, 2.8);
    // The window sits on the 4 m left wall; shrinking that wall to 1 m can't keep it.
    const result = moveVertex(room, 3, { x: -2.5, z: -1 });
    expect(result.room).toBeUndefined();
    expect(result.error).toMatch(/Window doesn't fit on Wall 4/);
  });

  it('inserts a corner at a wall midpoint (on the curve) and deletes corners down to three', () => {
    const room = rectangleRoom(4, 4, 2.8, []);
    const curved = setBulge(room, 0, 1).room!;
    const split = insertVertex(curved, 0).room!;
    expect(split.vertices).toHaveLength(5);
    expect(split.vertices[1]).toEqual({ x: 0, z: -3 });
    // Both halves lie on the original circle, so the outline barely changes.
    expect(roomArea(split)).toBeCloseTo(roomArea(curved), 1);
    let shrinking = split;
    for (let i = 0; i < 2; i += 1) shrinking = deleteVertex(shrinking, 1).room!;
    expect(shrinking.vertices).toHaveLength(3);
    expect(deleteVertex(shrinking, 0).error).toMatch(/at least 3/);
  });

  it('keeps openings in place when splitting a wall, and refuses to split through one', () => {
    const room = rectangleRoom(6, 4, 2.8, []);
    const withWindow = updateOpening(addOpeningToRoom(room, 0, 'window').room!, 'o1', {
      t: 0.25,
    }).room!;
    const split = insertVertex(withWindow, 0).room!;
    expect(split.openings[0]).toMatchObject({ edge: 0, t: 0.5 });
    const centred = updateOpening(withWindow, 'o1', { t: 0.5 }).room!;
    expect(insertVertex(centred, 0).error).toMatch(/opening in the middle/);
  });

  it('limits curves to a semicircle and rejects curves that make walls cross', () => {
    const room = rectangleRoom(4, 4, 2.8, []);
    expect(setBulge(room, 0, 50).room?.bulges[0]).toBe(2);
    // Two inward semicircles meet in the middle of the room.
    const half = setBulge(room, 0, -2).room!;
    expect(setBulge(half, 2, -2).error).toMatch(/cross|touch/);
    expect(setBulge(half, 2, -1.5).room).toBeDefined();
  });

  it('adds openings without overlap, and validates position, size and height', () => {
    let room = rectangleRoom(5, 4, 2.8, []);
    for (let i = 0; i < 3; i += 1) {
      const result = addOpeningToRoom(room, 0, 'window');
      expect(result.error).toBeUndefined();
      room = result.room!;
    }
    expect(room.openings).toHaveLength(3);
    expect(addOpeningToRoom(room, 0, 'window').error).toMatch(/no free space/);
    const [first, second] = room.openings;
    expect(updateOpening(room, first!.id, { t: second!.t }).error).toMatch(/overlap/);
    expect(updateOpening(room, first!.id, { t: 0.01 }).error).toMatch(/doesn't fit/);
    expect(updateOpening(room, first!.id, { height: 2.5 }).error).toMatch(/too tall/);
    expect(updateOpening(room, first!.id, { width: 0.1 }).error).toMatch(/at least/);
    const door = addOpeningToRoom(rectangleRoom(5, 4, 2.8, []), 1, 'door').room!;
    expect(door.openings[0]).toMatchObject({ kind: 'door', sill: 0 });
    expect(updateOpening(door, 'o1', { sill: 0.5 }).error).toMatch(/floor/);
  });

  it('places openings along curved walls by arc length', () => {
    const room = setBulge(rectangleRoom(4, 4, 2.8, []), 0, 2).room!;
    const result = addOpeningToRoom(room, 0, 'window');
    expect(result.room?.openings[0]?.t).toBeCloseTo(0.5);
    // The wall is a 2π m semicircle, so a 4 m window fits where the chord is only 4 m.
    expect(updateOpening(result.room!, 'o1', { width: 4 }).room).toBeDefined();
  });

  it('fits openings to a smaller room, dropping only what cannot fit', () => {
    const big = rectangleRoom(8, 8, 3.5, [
      { id: 'o1', edge: 0, t: 0.2, width: 2, height: 2.6, sill: 0.6, kind: 'window' },
      { id: 'o2', edge: 0, t: 0.8, width: 2, height: 1, sill: 1, kind: 'window' },
    ]);
    const small = { ...big, vertices: rectangleRoom(3, 3, 2.4).vertices, height: 2.4 };
    const fitted = fitOpenings(small);
    expect(validateRoom(fitted.room)).toBeNull();
    expect(fitted.room.openings.length + fitted.dropped).toBe(2);
    expect(fitted.dropped).toBeGreaterThan(0);
    for (const opening of fitted.room.openings)
      expect(opening.sill + opening.height).toBeLessThanOrEqual(2.3 + 1e-9);
  });

  it('recognises rectangles for the width and depth controls', () => {
    expect(rectangleSize(rectangleRoom(5.4, 4.4, 2.8))).toEqual({ width: 5.4, depth: 4.4 });
    expect(rectangleSize(pentagon())).toBeNull();
  });
});

describe('furniture in polygon rooms', () => {
  const sofa = furniture('sofa')!;

  it('stops a move at the wall by binary search and slides along it', () => {
    const outline = sampleOutline(rectangleRoom(5, 4, 2.8));
    const clamped = clampToRoom(sofa, { x: 10, z: -10, rotation: 0 }, outline, {
      x: 0,
      z: 0,
      rotation: 0,
    });
    expect(clamped.x).toBeCloseTo(2.5 - 1.1, 2);
    expect(clamped.z).toBeCloseTo(-2 + 0.475, 2);
    expect(fitsInRoom(sofa, clamped, outline)).toBe(true);
  });

  it('keeps pieces inside curved and concave rooms', () => {
    const lShape = sampleOutline(presetRoom('l-shape', 6, 6, 2.8));
    const from = { x: -1.5, z: 1.5, rotation: 0 };
    const moved = clampToRoom(furniture('armchair')!, { x: 2, z: 2, rotation: 0 }, lShape, from);
    expect(fitsInRoom(furniture('armchair')!, moved, lShape)).toBe(true);
    expect(moved.x).toBeLessThan(0.31);

    const bay = sampleOutline(presetRoom('bay', 5, 4, 2.8));
    const into = clampToRoom(furniture('armchair')!, { x: 0, z: 9, rotation: 0 }, bay, {
      x: 0,
      z: 0,
      rotation: 0,
    });
    // The front wall bulges out by 1 m, so the chair passes the straight line z = 2.
    expect(into.z).toBeGreaterThan(2);
    expect(fitsInRoom(furniture('armchair')!, into, bay)).toBe(true);
  });

  it('finds the nearest valid spot when the room changes under a piece', () => {
    const outline = sampleOutline(rectangleRoom(3, 3, 2.8));
    const result = clampToRoom(sofa, { x: 3, z: 3, rotation: 0 }, outline);
    expect(fitsInRoom(sofa, result, outline)).toBe(true);
  });

  it('places new pieces without overlaps, wall pieces against a wall facing in', () => {
    const room = pentagon();
    const outline = sampleOutline(room);
    const existing: Array<{ type: string; x: number; z: number; rotation: number }> = [];
    for (const type of ['sofa', 'armchair', 'coffee-table', 'armchair', 'dining-table']) {
      const definition = furniture(type)!;
      const placement = findFreePlacement(definition, existing, room);
      expect(fitsInRoom(definition, placement, outline), type).toBe(true);
      for (const other of existing)
        expect(
          boxesOverlap(
            footprintBox(definition, placement),
            footprintBox(furniture(other.type)!, other),
          ),
          type,
        ).toBe(false);
      existing.push({ type, ...placement });
    }
    const sideboard = findFreePlacement(furniture('sideboard')!, [], room);
    expect(fitsInRoom(furniture('sideboard')!, sideboard, outline)).toBe(true);
    // Against one of the pentagon's upper walls, turned to face into the room.
    expect(sideboard.rotation).not.toBe(0);
    expect(sideboard.z).toBeLessThan(0);
  });

  it('turns pieces away from a wall', () => {
    expect(facingAwayFrom({ x: 0, z: -1 })).toBe(0);
    expect(facingAwayFrom({ x: 1, z: 0 })).toBe(90);
    expect(facingAwayFrom({ x: 0, z: 1 })).toBe(180);
    expect(facingAwayFrom({ x: -1, z: 0 })).toBe(270);
  });
});

describe('room actions in the reducer', () => {
  it('refuses invalid room edits with a notice and keeps the design and history', () => {
    const state = createInitialState();
    const next = run(state, { type: 'move-vertex', index: 2, x: -9, z: -9 });
    expect(next.design).toBe(state.design);
    expect(next.past).toHaveLength(0);
    expect(next.notice?.message).toMatch(/cross|longer|across/);
    const again = run(next, { type: 'move-vertex', index: 2, x: -9, z: -9 });
    expect(again.notice?.id).toBe(next.notice!.id + 1);
  });

  it('moves pieces back inside when a corner moves, and records one drag entry', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'armchair' });
    const uid = state.design.items[0]!.uid;
    state = run(state, { type: 'move', uid, x: 2.2, z: 1.7 });
    state = run(
      state,
      { type: 'checkpoint' },
      { type: 'move-vertex', index: 2, x: 2, z: 1.5, record: false },
      { type: 'move-vertex', index: 2, x: 1.5, z: 1, record: false },
    );
    expect(state.past).toHaveLength(3);
    const outline = sampleOutline(state.design.room);
    expect(fitsInRoom(furniture('armchair')!, state.design.items[0]!, outline)).toBe(true);
    state = run(state, { type: 'undo' });
    expect(state.design.room.vertices[2]).toEqual({ x: 2.7, z: 2.2 });
  });

  it('builds a pentagon with a curved wall, three windows and a door', () => {
    let state = run(createInitialState(), { type: 'shape-preset', preset: 'pentagon' });
    expect(state.design.room.vertices).toHaveLength(5);
    state = run(
      state,
      { type: 'set-bulge', edge: 1, bulge: 0.6 },
      { type: 'add-opening', edge: 1, kind: 'window' },
      { type: 'add-opening', edge: 0, kind: 'window' },
      { type: 'add-opening', edge: 2, kind: 'door' },
    );
    const { room } = state.design;
    expect(validateRoom(room)).toBeNull();
    expect(room.openings.filter((o) => o.kind === 'window')).toHaveLength(3);
    expect(room.openings.filter((o) => o.kind === 'door')).toHaveLength(1);
    expect(roomEdges(room)[1]!.curved).toBe(true);
  });

  it('keeps pieces apart when a new shape pushes them off the walls', () => {
    // The living room's sideboard and bookshelf both leave the back wall of a pentagon.
    for (const template of STUDIO_TEMPLATES.slice(0, 1)) {
      for (const preset of SHAPE_PRESETS) {
        const state = run(createInitialState(studioTemplate(template.id)), {
          type: 'shape-preset',
          preset: preset.id,
        });
        const outline = sampleOutline(state.design.room);
        const before = new Map(
          createInitialState(studioTemplate(template.id)).design.items.map((item) => [
            item.uid,
            item,
          ]),
        );
        const placed = state.design.items.flatMap((item) => {
          const shape = pieceShape(item);
          return shape && shape.layer === 'object' ? [{ item, shape }] : [];
        });
        for (const { item, shape } of placed) {
          expect(fitsInRoom(shape, item, outline)).toBe(true);
          const original = before.get(item.uid)!;
          if (original.x === item.x && original.z === item.z) continue;
          // A piece the shape moved never lands on top of another piece.
          for (const other of placed) {
            if (other.item === item) continue;
            expect(
              boxesOverlap(footprintBox(shape, item), footprintBox(other.shape, other.item)),
              `${template.id}/${preset.id}: ${item.type} on ${other.item.type}`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('turns any room back into a rectangle from the width control, with a notice', () => {
    let state = run(createInitialState(), { type: 'shape-preset', preset: 'hexagon' });
    state = run(state, { type: 'resize', width: 6 });
    expect(rectangleSize(state.design.room)?.width).toBe(6);
    expect(state.notice?.message).toMatch(/rectangle again/);
  });

  it('lowers openings under a lower ceiling instead of leaving them invalid', () => {
    let state = createInitialState({ ...EMPTY_DESIGN, room: rectangleRoom(5, 4, 4) });
    state = run(
      state,
      { type: 'update-opening', id: 'o1', patch: { height: 2.6, sill: 1 } },
      { type: 'resize', height: 2.4 },
    );
    expect(state.design.room.height).toBe(2.4);
    expect(validateRoom(state.design.room)).toBeNull();
    expect(state.design.room.openings).toHaveLength(1);
  });

  it('accepts own textures in any slot and forgets them when deleted', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'sofa' });
    const uid = state.design.items[0]!.uid;
    state = run(
      state,
      { type: 'set-material', uid, slot: 'upholstery', material: 'custom:abc123', label: 'Tiles' },
      { type: 'set-surface', surface: 'floor', material: 'custom:abc123', label: 'Tiles' },
      { type: 'set-surface', surface: 'walls', material: 'custom:BAD!', label: 'x' },
    );
    expect(state.design.items[0]!.materials.upholstery).toBe('custom:abc123');
    expect(state.design.floor).toBe('custom:abc123');
    expect(state.design.walls).toBe(EMPTY_DESIGN.walls);
    expect(state.design.textureNames).toEqual({ abc123: 'Tiles' });
    state = run(state, { type: 'forget-texture', id: 'abc123' });
    expect(state.design.items[0]!.materials.upholstery).toBe('boucle');
    expect(state.design.floor).toBe(EMPTY_DESIGN.floor);
    expect(state.design.textureNames).toEqual({});
  });

  it('places own models like furniture, resizes them with the unit and removes them', () => {
    let state = run(createInitialState(), {
      type: 'add-custom',
      model: { id: 'model01', name: 'Lounge chair', width: 0.8, depth: 0.9, height: 0.75 },
    });
    const item = state.design.items[0]!;
    expect(item.custom?.name).toBe('Lounge chair');
    expect(fitsInRoom(item.custom!, item, sampleOutline(state.design.room))).toBe(true);
    state = run(state, { type: 'move', uid: item.uid, x: 99, z: 0 });
    expect(state.design.items[0]!.x).toBeCloseTo(2.7 - 0.4, 2);
    state = run(state, { type: 'custom-model-size', id: 'model01', width: 2, depth: 2, height: 1 });
    expect(
      fitsInRoom(
        state.design.items[0]!.custom!,
        state.design.items[0]!,
        sampleOutline(state.design.room),
      ),
    ).toBe(true);
    state = run(state, { type: 'forget-model', id: 'model01' });
    expect(state.design.items).toHaveLength(0);
  });
});

describe('design format v2', () => {
  const designWithEverything = (): StudioDesign => {
    let state = run(
      createInitialState(),
      { type: 'shape-preset', preset: 'pentagon' },
      { type: 'set-bulge', edge: 1, bulge: 0.5 },
      { type: 'add-opening', edge: 2, kind: 'door' },
      { type: 'add', furniture: 'sofa' },
      {
        type: 'add-custom',
        model: { id: 'model01', name: 'Lamp', width: 0.4, depth: 0.4, height: 1.5 },
      },
    );
    const uid = state.design.items[0]!.uid;
    state = run(state, {
      type: 'set-material',
      uid,
      slot: 'upholstery',
      material: 'custom:tex001',
      label: 'Velvet',
    });
    return state.design;
  };

  it('round-trips polygon, curves, openings and custom references', () => {
    const design = designWithEverything();
    const decoded = decodeDesign(encodeDesign(design), index, EMPTY_DESIGN)!;
    expect(decoded.room).toEqual(design.room);
    expect(decoded.items.map(({ uid: _uid, ...rest }) => rest)).toEqual(
      design.items.map(({ uid: _uid, ...rest }) => rest),
    );
    expect(decoded.textureNames).toEqual({ tex001: 'Velvet' });
  });

  it('migrates v1 designs: a rectangle with the old fixed window on the left wall', () => {
    const v1 = {
      v: 1,
      r: [5, 4, 2.7],
      f: 'walnut',
      w: 'lime-plaster',
      l: 'morning',
      i: [['sofa', 0, 1, 180, {}]],
    };
    const design = decodeDesign(toBase64Url(v1), index, EMPTY_DESIGN)!;
    expect(rectangleSize(design.room)).toEqual({ width: 5, depth: 4 });
    expect(design.room.height).toBe(2.7);
    expect(design.room.openings).toEqual([defaultWindow(4, 2.7)]);
    expect(design.room.openings[0]).toMatchObject({ edge: 3, t: 0.5, width: 1.8, sill: 0.85 });
    expect(design.items[0]).toMatchObject({ type: 'sofa', x: 0, z: 1, rotation: 180 });
    expect(design.floor).toBe('walnut');
  });

  it('repairs hostile v2 input: invalid rooms fall back, bad openings and models are dropped', () => {
    const payload = {
      v: 2,
      p: [
        [0, 0],
        [4, 4],
        [4, 0],
        [0, 4],
      ],
      h: 99,
      o: [[0, 0.5, 1, 1, 1, 'w'], [9, 0.5, 1, 1, 1, 'w'], 'junk'],
      f: 'custom:../../etc',
      w: 'boucle',
      l: 'disco',
      i: [
        ['custom', 0, 0, 0, {}, ['model01', 'Huge', 80, 80, 80]],
        ['custom', 0, 0, 0, {}, ['bad id!', 'x', 1, 1, 1]],
        ['custom', 50, 50, 0, {}, ['model02', '<b>Stool</b>', 0.4, 0.4, 0.45]],
      ],
    };
    const design = decodeDesign(toBase64Url(payload), index, EMPTY_DESIGN)!;
    expect(validateRoom(design.room)).toBeNull();
    expect(design.room.vertices).toEqual(EMPTY_DESIGN.room.vertices);
    expect(design.room.height).toBe(4);
    expect(design.floor).toBe(EMPTY_DESIGN.floor);
    expect(design.items).toHaveLength(1);
    expect(design.items[0]!.custom?.name).toBe('bStool/b');
    expect(fitsInRoom(design.items[0]!.custom!, design.items[0]!, sampleOutline(design.room))).toBe(
      true,
    );

    const valid = { ...payload, p: square(4).map((p) => [p.x, p.z]), h: 2.8 };
    const repaired = decodeDesign(toBase64Url(valid), index, EMPTY_DESIGN)!;
    expect(repaired.room.openings).toHaveLength(1);
    expect(repaired.room.vertices).toEqual(square(4));
  });

  it('summarises the polygon, curves, openings and custom items for the enquiry', () => {
    const text = summarizeDesign(designWithEverything(), label);
    expect(text).toMatch(/Room: 5-cornered plan with 1 curved wall/);
    expect(text).toMatch(/Corners \(x, z/);
    expect(text).toMatch(/2\) \d+\.\d{2} m curved, 0\.50 m outward/);
    expect(text).toMatch(/- Window on Wall \d: /);
    expect(text).toMatch(/- Door on Wall 3: 0\.90 × 2\.10 m/);
    expect(text).toContain('Lamp (own 3D model) — 0.40 × 0.40 × 1.50 m');
    expect(text).toContain('Upholstery: Velvet (own image texture)');
    expect(text).toMatch(/files stay in my browser/);
  });
});

describe('custom file helpers', () => {
  it('detects model units from the bounding box', () => {
    expect(detectUnit([1.8, 0.8, 0.9])).toBe('m');
    expect(detectUnit([180, 80, 90])).toBe('cm');
    expect(detectUnit([1800, 800, 900])).toBe('mm');
    expect(detectUnit([1800, 800, 900], 'glb')).toBe('mm');
    expect(detectUnit([0.02, 0.01, 0.02], 'obj')).toBe('m');
    expect(detectUnit([2.2, 1, 1], 'glb')).toBe('m');
    expect(detectUnit([0, 0, 0])).toBe('m');
  });

  it('converts sizes and explains models that cannot be placed', () => {
    expect(modelDimensions([180, 80, 90], 'cm')).toEqual({ width: 1.8, height: 0.8, depth: 0.9 });
    expect(modelDimensions([10, 10, 10], 'in').width).toBeCloseTo(0.254);
    expect(modelSizeProblem({ width: 1, depth: 1, height: 1 })).toBeNull();
    expect(modelSizeProblem({ width: 30, depth: 1, height: 1 }, 'metres')).toMatch(/smaller unit/);
    expect(modelSizeProblem({ width: 1, depth: 1, height: 6 })).toMatch(/ceiling/);
    expect(modelSizeProblem({ width: 0.001, depth: 0.001, height: 0.001 })).toMatch(/larger unit/);
  });

  it('enforces the storage cap with a clear message', () => {
    expect(storageProblem(0, 1024)).toBeNull();
    expect(storageProblem(CUSTOM_LIMITS.totalBytes - 10, 100)).toMatch(/Not enough room.*Delete/);
  });

  it('reads formats, names and texture references', () => {
    expect(modelFormatOf('Chair.GLB')).toBe('glb');
    expect(modelFormatOf('chair.blend')).toBeNull();
    expect(cleanName('my_oak__floor.jpeg')).toBe('my oak floor');
    expect(cleanName('   ')).toBe('Untitled');
    expect(customTextureIdOf('custom:abc123')).toBe('abc123');
    expect(customTextureIdOf('custom:../x')).toBeNull();
    expect(customTextureIdOf('walnut')).toBeNull();
  });

  it('finds external references in glTF before any loader runs', () => {
    const json = {
      buffers: [{ uri: 'data:application/octet-stream;base64,AAAA' }, { uri: 'scene.bin' }],
      images: [{ uri: 'https://example.test/tex.png' }],
      extensionsUsed: ['KHR_draco_mesh_compression'],
    };
    expect(gltfExternalUris(json)).toEqual(['scene.bin', 'https://example.test/tex.png']);
    expect(gltfExtensions(json)).toEqual(['KHR_draco_mesh_compression']);
    // Minimal GLB: 12-byte header + JSON chunk.
    const text = new TextEncoder().encode(JSON.stringify({ asset: { version: '2.0' } }) + '  ');
    const padded = text.length + ((4 - (text.length % 4)) % 4);
    const buffer = new ArrayBuffer(20 + padded);
    const view = new DataView(buffer);
    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, buffer.byteLength, true);
    view.setUint32(12, padded, true);
    view.setUint32(16, 0x4e4f534a, true);
    new Uint8Array(buffer, 20).set(text);
    new Uint8Array(buffer, 20 + text.length).fill(0x20);
    expect(glbJson(buffer)).toEqual({ asset: { version: '2.0' } });
    expect(glbJson(new ArrayBuffer(8))).toBeNull();
  });
});
