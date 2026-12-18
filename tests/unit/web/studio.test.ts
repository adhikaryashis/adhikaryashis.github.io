import { describe, expect, it } from 'vitest';
import { materials } from '@/content/materials';
import {
  FURNITURE,
  furniture,
  MAX_ITEMS,
  ROOM_LIMITS,
  ROOM_SURFACES,
} from '@/features/studio/logic/catalog';
import {
  boxesOverlap,
  clampToRoom,
  findFreePlacement,
  footprintBox,
  rotatedHalfExtents,
} from '@/features/studio/logic/geometry';
import { sampleOutline } from '@/features/studio/logic/polygon';
import { rectangleRoom, rectangleSize } from '@/features/studio/logic/room';
import { decodeDesign, designFromHash, encodeDesign } from '@/features/studio/logic/serialize';
import {
  createInitialState,
  createStudioReducer,
  EMPTY_DESIGN,
  type MaterialIndex,
  type StudioState,
} from '@/features/studio/logic/state';
import { summarizeDesign } from '@/features/studio/logic/summary';
import { STUDIO_TEMPLATES, studioTemplate } from '@/features/studio/logic/templates';

const index: MaterialIndex = new Map(materials.map((material) => [material.id, material.category]));
const reduce = createStudioReducer(index);
const run = (state: StudioState, ...actions: Parameters<typeof reduce>[1][]) =>
  actions.reduce(reduce, state);
const label = (id: string) => materials.find((material) => material.id === id)?.label ?? id;

describe('studio catalogue', () => {
  it('defaults every slot and surface to a material in an allowed family', () => {
    for (const definition of FURNITURE) {
      for (const slot of definition.slots) {
        expect(slot.families, `${definition.type}.${slot.id}`).toContain(index.get(slot.default));
      }
    }
    for (const surface of ROOM_SURFACES)
      expect(surface.families).toContain(index.get(surface.default));
  });

  it('has unique types and footprints that fit the smallest room', () => {
    expect(new Set(FURNITURE.map((item) => item.type)).size).toBe(FURNITURE.length);
    for (const item of FURNITURE) {
      expect(Math.max(item.width, item.depth)).toBeLessThanOrEqual(ROOM_LIMITS.width.min);
    }
  });
});

describe('studio geometry', () => {
  it('swaps extents when rotated a quarter turn', () => {
    const { hx, hz } = rotatedHalfExtents(2, 1, 90);
    expect(hx).toBeCloseTo(0.5);
    expect(hz).toBeCloseTo(1);
  });

  it('clamps pieces inside the walls, accounting for rotation', () => {
    const sofa = furniture('sofa')!;
    const outline = sampleOutline(rectangleRoom(5, 4, 2.8));
    const centre = { x: 0, z: 0, rotation: 0 };
    const clamped = clampToRoom(sofa, { x: 10, z: -10, rotation: 0 }, outline, centre);
    expect(clamped.x).toBeCloseTo(2.5 - 1.1);
    expect(clamped.z).toBeCloseTo(-2 + 0.475);
    const turned = clampToRoom(sofa, { x: 10, z: 0, rotation: 90 }, outline, {
      ...centre,
      rotation: 90,
    });
    expect(turned.x).toBeCloseTo(2.5 - 0.475);
  });

  it('places new pieces without overlapping existing ones, and wall pieces on the back wall', () => {
    const room = rectangleRoom(5, 4, 2.8);
    const first = { type: 'coffee-table', x: 0, z: 0, rotation: 0 };
    const placement = findFreePlacement(furniture('armchair')!, [first], room);
    expect(
      boxesOverlap(
        footprintBox(furniture('armchair')!, placement),
        footprintBox(furniture('coffee-table')!, first),
      ),
    ).toBe(false);
    const sideboard = findFreePlacement(furniture('sideboard')!, [], room);
    expect(sideboard.z).toBeCloseTo(-2 + 0.225);
    // Rugs sit under furniture and may overlap.
    expect(findFreePlacement(furniture('rug')!, [first], room)).toMatchObject({ x: 0, z: 0 });
  });
});

describe('studio reducer', () => {
  it('adds, selects, moves, rotates and removes pieces', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'sofa' });
    const uid = state.design.items[0]!.uid;
    expect(state.selected).toBe(uid);
    state = run(state, { type: 'move', uid, x: 99, z: 0 }, { type: 'rotate', uid, delta: 90 });
    const sofa = state.design.items[0]!;
    expect(sofa.rotation).toBe(90);
    expect(sofa.x).toBeLessThanOrEqual(5.4 / 2);
    state = run(state, { type: 'remove', uid });
    expect(state.design.items).toHaveLength(0);
    expect(state.selected).toBeNull();
  });

  it('ignores unknown furniture and stops at the item limit', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'spaceship' });
    expect(state.design.items).toHaveLength(0);
    for (let i = 0; i < MAX_ITEMS + 3; i += 1)
      state = reduce(state, { type: 'add', furniture: 'plant' });
    expect(state.design.items).toHaveLength(MAX_ITEMS);
  });

  it('accepts only materials from the slot family', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'sofa' });
    const uid = state.design.items[0]!.uid;
    state = run(state, {
      type: 'set-material',
      uid,
      slot: 'upholstery',
      material: 'carrara-marble',
    });
    expect(state.design.items[0]!.materials.upholstery).toBe('boucle');
    state = run(state, { type: 'set-material', uid, slot: 'upholstery', material: 'linen' });
    expect(state.design.items[0]!.materials.upholstery).toBe('linen');
    state = run(state, { type: 'set-surface', surface: 'floor', material: 'linen' });
    expect(state.design.floor).toBe(EMPTY_DESIGN.floor);
    state = run(state, { type: 'set-surface', surface: 'floor', material: 'travertine' });
    expect(state.design.floor).toBe('travertine');
  });

  it('re-clamps pieces when the room shrinks and limits room size', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'armchair' });
    const uid = state.design.items[0]!.uid;
    state = run(
      state,
      { type: 'move', uid, x: 2.2, z: 1.8 },
      { type: 'resize', width: 2.5, depth: 1 },
    );
    expect(rectangleSize(state.design.room)?.depth).toBe(ROOM_LIMITS.depth.min);
    expect(state.design.items[0]!.x).toBeLessThanOrEqual(2.5 / 2 - 0.85 / 2 + 1e-9);
  });

  it('undoes and redoes edits; drags record one history entry', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'armchair' });
    const uid = state.design.items[0]!.uid;
    const before = state.design.items[0]!;
    state = run(
      state,
      { type: 'checkpoint' },
      { type: 'move', uid, x: 1, z: 1, record: false },
      { type: 'move', uid, x: 1.2, z: 1.1, record: false },
    );
    expect(state.past).toHaveLength(2); // add + drag checkpoint
    state = run(state, { type: 'undo' });
    expect(state.design.items[0]).toEqual(before);
    state = run(state, { type: 'redo' });
    expect(state.design.items[0]).toMatchObject({ x: 1.2, z: 1.1 });
    state = run(state, { type: 'undo' }, { type: 'undo' });
    expect(state.design.items).toHaveLength(0);
    expect(state.selected).toBeNull();
    expect(run(state, { type: 'undo' })).toBe(state);
  });

  it('duplicates with an offset and fresh id', () => {
    let state = run(createInitialState(), { type: 'add', furniture: 'side-table' });
    const uid = state.design.items[0]!.uid;
    state = run(state, { type: 'duplicate', uid });
    expect(state.design.items).toHaveLength(2);
    expect(state.design.items[1]!.uid).not.toBe(uid);
    expect(state.selected).toBe(state.design.items[1]!.uid);
  });

  it('does not create history for no-op edits or selection', () => {
    const state = createInitialState();
    expect(run(state, { type: 'set-lighting', lighting: EMPTY_DESIGN.lighting })).toBe(state);
    expect(run(state, { type: 'select', uid: 'missing' })).toBe(state);
  });
});

describe('studio share links', () => {
  it('round-trips every template', () => {
    for (const template of STUDIO_TEMPLATES) {
      const decoded = decodeDesign(encodeDesign(template.design), index, EMPTY_DESIGN);
      expect(decoded?.items.map(({ uid: _uid, ...rest }) => rest)).toEqual(
        template.design.items.map(({ uid: _uid, ...rest }) => rest),
      );
      expect(decoded?.room).toEqual(template.design.room);
    }
  });

  it('repairs hostile or stale input instead of failing', () => {
    const payload = {
      v: 1,
      r: [999, -4, 'x'],
      f: 'not-a-material',
      w: 'boucle',
      l: 'disco',
      i: [['sofa', 50, 0, 725, { upholstery: 'bronze' }], ['unknown', 0, 0, 0, {}], 'junk'],
    };
    const encoded = btoa(JSON.stringify(payload)).replace(/=+$/, '');
    const design = decodeDesign(encoded, index, EMPTY_DESIGN)!;
    expect(rectangleSize(design.room)).toEqual({
      width: ROOM_LIMITS.width.max,
      depth: ROOM_LIMITS.depth.min,
    });
    expect(design.floor).toBe(EMPTY_DESIGN.floor);
    expect(design.walls).toBe(EMPTY_DESIGN.walls);
    expect(design.lighting).toBe(EMPTY_DESIGN.lighting);
    expect(design.items).toHaveLength(1);
    expect(design.items[0]).toMatchObject({ rotation: 5, materials: { upholstery: 'boucle' } });
  });

  it('returns null for garbage and reads the URL hash', () => {
    expect(decodeDesign('%%%', index, EMPTY_DESIGN)).toBeNull();
    expect(designFromHash('#other=1', index, EMPTY_DESIGN)).toBeNull();
    const living = studioTemplate('living')!;
    expect(
      designFromHash(`#design=${encodeDesign(living)}`, index, EMPTY_DESIGN)?.items,
    ).toHaveLength(living.items.length);
  });

  it('summarises a design for the enquiry, grouping identical pieces', () => {
    const text = summarizeDesign(
      studioTemplate('dining')!,
      label,
      'https://example.test/studio/#design=x',
    );
    expect(text).toContain('Room: 5.0 × 4.2 m');
    expect(text).toContain('6 × Dining chair');
    expect(text).toContain('Floor: Roman travertine');
    expect(text).toContain('Open the design: https://example.test/studio/#design=x');
  });
});

describe('procedural furniture parts', () => {
  it('builds every catalogue piece within its stated footprint and height', async () => {
    const { furnitureParts } = await import('@/features/studio/three/parts');
    for (const definition of FURNITURE) {
      const parts = furnitureParts(definition.type);
      expect(parts.length, definition.type).toBeGreaterThan(0);
      for (const part of parts) {
        const [sx, sy, sz] = part.size;
        const halfX =
          part.shape === 'box' ? sx / 2 : part.shape === 'cylinder' ? Math.max(sx, sz) : sx;
        const halfY = part.shape === 'box' ? sy / 2 : part.shape === 'cylinder' ? sy / 2 : sy;
        const top = part.position[1] + halfY;
        expect(top, `${definition.type} height`).toBeLessThanOrEqual(definition.height + 0.03);
        expect(part.position[1] - halfY, `${definition.type} floor`).toBeGreaterThanOrEqual(-1e-9);
        expect(Math.abs(part.position[0]) + halfX, `${definition.type} width`).toBeLessThanOrEqual(
          definition.width / 2 + 0.03,
        );
        // Every configurable part names a slot the catalogue defines.
        if (part.slot) expect(definition.slots.map((slot) => slot.id)).toContain(part.slot);
      }
    }
  });
});
