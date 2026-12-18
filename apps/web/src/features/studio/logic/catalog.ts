/**
 * Custom Studio furniture catalogue. Every piece is parametric and procedural
 * (built from primitives in the browser) — illustrative of a type, never a
 * specific product. Dimensions are metres; origin at the floor, footprint centre.
 */

export type MaterialFamily = 'stone' | 'wood' | 'metal' | 'mineral' | 'textile' | 'plaster';

export type FurnitureCategory = 'seating' | 'tables' | 'storage' | 'beds' | 'lighting' | 'decor';

export interface MaterialSlot {
  id: string;
  label: string;
  families: readonly MaterialFamily[];
  default: string;
}

export interface FurnitureDefinition {
  type: string;
  label: string;
  category: FurnitureCategory;
  width: number;
  depth: number;
  height: number;
  /** Wall pieces are placed against the back wall when added. */
  anchor: 'wall' | 'free';
  /** Floor-level pieces (rugs) may overlap others. */
  layer: 'floor' | 'object';
  slots: readonly MaterialSlot[];
  /** Emits light in evening/night presets. */
  emitsLight?: boolean;
}

const upholstery = (fallback = 'linen'): MaterialSlot => ({
  id: 'upholstery',
  label: 'Upholstery',
  families: ['textile'],
  default: fallback,
});
const timber = (id = 'frame', label = 'Frame', fallback = 'natural-oak'): MaterialSlot => ({
  id,
  label,
  families: ['wood', 'metal'],
  default: fallback,
});
const top = (fallback = 'travertine'): MaterialSlot => ({
  id: 'top',
  label: 'Top',
  families: ['stone', 'wood', 'mineral'],
  default: fallback,
});
const metal = (id = 'base', label = 'Base', fallback = 'bronze'): MaterialSlot => ({
  id,
  label,
  families: ['metal', 'wood'],
  default: fallback,
});

export const FURNITURE: readonly FurnitureDefinition[] = [
  {
    type: 'sofa',
    label: 'Sofa',
    category: 'seating',
    width: 2.2,
    depth: 0.95,
    height: 0.78,
    anchor: 'free',
    layer: 'object',
    slots: [upholstery('boucle'), timber('legs', 'Legs', 'walnut')],
  },
  {
    type: 'armchair',
    label: 'Armchair',
    category: 'seating',
    width: 0.85,
    depth: 0.85,
    height: 0.78,
    anchor: 'free',
    layer: 'object',
    slots: [upholstery('linen'), timber('legs', 'Legs', 'natural-oak')],
  },
  {
    type: 'dining-chair',
    label: 'Dining chair',
    category: 'seating',
    width: 0.5,
    depth: 0.54,
    height: 0.82,
    anchor: 'free',
    layer: 'object',
    slots: [timber('frame', 'Frame', 'natural-oak'), upholstery('linen')],
  },
  {
    type: 'bench',
    label: 'Bench',
    category: 'seating',
    width: 1.4,
    depth: 0.42,
    height: 0.45,
    anchor: 'free',
    layer: 'object',
    slots: [timber('frame', 'Frame', 'walnut'), upholstery('boucle')],
  },
  {
    type: 'coffee-table',
    label: 'Coffee table',
    category: 'tables',
    width: 1.2,
    depth: 0.65,
    height: 0.36,
    anchor: 'free',
    layer: 'object',
    slots: [top('travertine'), metal('base', 'Base', 'bronze')],
  },
  {
    type: 'side-table',
    label: 'Side table',
    category: 'tables',
    width: 0.5,
    depth: 0.5,
    height: 0.52,
    anchor: 'free',
    layer: 'object',
    slots: [top('nero-marquina'), metal('base', 'Base', 'brushed-brass')],
  },
  {
    type: 'dining-table',
    label: 'Dining table',
    category: 'tables',
    width: 2.0,
    depth: 0.95,
    height: 0.75,
    anchor: 'free',
    layer: 'object',
    slots: [top('natural-oak'), timber('legs', 'Legs', 'natural-oak')],
  },
  {
    type: 'desk',
    label: 'Desk',
    category: 'tables',
    width: 1.4,
    depth: 0.7,
    height: 0.75,
    anchor: 'wall',
    layer: 'object',
    slots: [top('walnut'), metal('legs', 'Legs', 'bronze')],
  },
  {
    type: 'sideboard',
    label: 'Sideboard',
    category: 'storage',
    width: 1.8,
    depth: 0.45,
    height: 0.76,
    anchor: 'wall',
    layer: 'object',
    slots: [timber('body', 'Body', 'walnut'), top('carrara-marble')],
  },
  {
    type: 'bookshelf',
    label: 'Bookshelf',
    category: 'storage',
    width: 1.0,
    depth: 0.36,
    height: 1.9,
    anchor: 'wall',
    layer: 'object',
    slots: [timber('body', 'Body', 'natural-oak')],
  },
  {
    type: 'bed',
    label: 'Double bed',
    category: 'beds',
    width: 1.8,
    depth: 2.15,
    height: 1.05,
    anchor: 'wall',
    layer: 'object',
    slots: [timber('frame', 'Frame', 'walnut'), upholstery('linen')],
  },
  {
    type: 'floor-lamp',
    label: 'Floor lamp',
    category: 'lighting',
    width: 0.42,
    depth: 0.42,
    height: 1.6,
    anchor: 'free',
    layer: 'object',
    emitsLight: true,
    slots: [metal('stand', 'Stand', 'brushed-brass'), upholstery('linen')],
  },
  {
    type: 'rug',
    label: 'Rug',
    category: 'decor',
    width: 2.4,
    depth: 1.7,
    height: 0.015,
    anchor: 'free',
    layer: 'floor',
    slots: [upholstery('boucle')],
  },
  {
    type: 'plant',
    label: 'Plant',
    category: 'decor',
    width: 0.55,
    depth: 0.55,
    height: 1.3,
    anchor: 'free',
    layer: 'object',
    slots: [
      {
        id: 'pot',
        label: 'Planter',
        families: ['stone', 'mineral', 'metal'],
        default: 'microcement',
      },
    ],
  },
];

export const CATEGORY_LABELS: Readonly<Record<FurnitureCategory, string>> = {
  seating: 'Seating',
  tables: 'Tables',
  storage: 'Storage',
  beds: 'Beds',
  lighting: 'Lighting',
  decor: 'Rugs & decor',
};

const BY_TYPE = new Map(FURNITURE.map((definition) => [definition.type, definition]));

export function furniture(type: string): FurnitureDefinition | undefined {
  return BY_TYPE.get(type);
}

export function furnitureByCategory() {
  return (Object.keys(CATEGORY_LABELS) as FurnitureCategory[])
    .map((category) => ({
      category,
      label: CATEGORY_LABELS[category],
      items: FURNITURE.filter((item) => item.category === category),
    }))
    .filter((group) => group.items.length > 0);
}

export interface RoomSurface {
  id: 'floor' | 'walls';
  label: string;
  families: readonly MaterialFamily[];
  default: string;
}

export const ROOM_SURFACES: readonly RoomSurface[] = [
  { id: 'floor', label: 'Floor', families: ['wood', 'stone', 'mineral'], default: 'natural-oak' },
  {
    id: 'walls',
    label: 'Walls',
    families: ['plaster', 'mineral', 'wood', 'stone'],
    default: 'lime-plaster',
  },
];

export { ROOM_LIMITS } from './room';

/** Item type of a visitor's own 3D model (its name and size travel on the item). */
export const CUSTOM_ITEM_TYPE = 'custom';

export const MAX_ITEMS = 60;
