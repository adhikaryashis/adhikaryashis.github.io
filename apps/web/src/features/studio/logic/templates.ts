import { rectangleRoom } from './room';
import { defaultMaterials, EMPTY_DESIGN, type StudioDesign } from './state';

/**
 * Starting layouts: rectangular rooms with one window centred on the left
 * wall. Positions are metres from the room centre (−Z = back wall).
 * A piece's front faces +Z at rotation 0; rotation is clockwise seen from above.
 */

type TemplateBase = Partial<Omit<StudioDesign, 'room'>> & {
  room?: { width: number; depth: number; height: number };
};

type Piece = [
  type: string,
  x: number,
  z: number,
  rotation?: number,
  materials?: Record<string, string>,
];

function build(
  id: string,
  { room, ...base }: TemplateBase,
  pieces: Piece[],
): { id: string; design: StudioDesign } {
  return {
    id,
    design: {
      ...EMPTY_DESIGN,
      ...base,
      room: room ? rectangleRoom(room.width, room.depth, room.height) : EMPTY_DESIGN.room,
      items: pieces.map(([type, x, z, rotation = 0, materials], index) => ({
        uid: `i${index + 1}`,
        type,
        x,
        z,
        rotation,
        materials: { ...defaultMaterials(type), ...materials },
      })),
    },
  };
}

export const STUDIO_TEMPLATES = [
  {
    label: 'Living room',
    ...build(
      'living',
      {
        room: { width: 5.4, depth: 4.4, height: 2.8 },
        floor: 'natural-oak',
        walls: 'lime-plaster',
        lighting: 'afternoon',
      },
      [
        ['rug', 0, 0.35],
        ['sofa', 0, 1.45, 180],
        ['coffee-table', 0, 0.35],
        ['armchair', -1.75, -0.1, 290],
        ['armchair', 1.75, -0.1, 70, { upholstery: 'boucle' }],
        ['sideboard', 0, -1.97],
        ['floor-lamp', -2.3, 1.75],
        ['plant', 2.25, -1.75],
        ['side-table', 1.55, 1.55],
      ],
    ),
  },
  {
    label: 'Bedroom',
    ...build(
      'bedroom',
      {
        room: { width: 4.6, depth: 4.4, height: 2.7 },
        floor: 'walnut',
        walls: 'lime-plaster',
        lighting: 'morning',
      },
      [
        ['rug', 0, -0.35, 0, { upholstery: 'linen' }],
        ['bed', 0, -1.1],
        ['side-table', -1.3, -1.85, 0, { top: 'natural-oak', base: 'bronze' }],
        ['side-table', 1.3, -1.85, 0, { top: 'natural-oak', base: 'bronze' }],
        ['bench', 0, 0.45, 0, { upholstery: 'linen' }],
        ['armchair', 1.55, 1.45, 135],
        ['floor-lamp', 2.0, 0.65],
        ['plant', -1.9, 1.75],
      ],
    ),
  },
  {
    label: 'Dining room',
    ...build(
      'dining',
      {
        room: { width: 5.0, depth: 4.2, height: 3.0 },
        floor: 'travertine',
        walls: 'lime-plaster',
        lighting: 'evening',
      },
      [
        ['rug', 0, 0.2, 0, { upholstery: 'linen' }],
        ['dining-table', 0, 0.2],
        ['dining-chair', -0.55, -0.55],
        ['dining-chair', 0.55, -0.55],
        ['dining-chair', -0.55, 0.95, 180],
        ['dining-chair', 0.55, 0.95, 180],
        ['dining-chair', -1.3, 0.2, 270],
        ['dining-chair', 1.3, 0.2, 90],
        ['sideboard', 0, -1.87, 0, { top: 'nero-marquina' }],
        ['floor-lamp', 2.15, -1.6],
        ['plant', -2.1, -1.65],
      ],
    ),
  },
  {
    label: 'Workspace',
    ...build(
      'workspace',
      {
        room: { width: 4.0, depth: 3.6, height: 2.8 },
        floor: 'microcement',
        walls: 'lime-plaster',
        lighting: 'afternoon',
      },
      [
        ['desk', 0, -1.45],
        ['dining-chair', 0, -0.85, 180, { frame: 'walnut' }],
        ['bookshelf', -1.4, -1.62],
        ['armchair', 1.25, 0.95, 135],
        ['side-table', 0.5, 1.35],
        ['floor-lamp', 1.65, -1.3],
        ['plant', -1.6, 1.4],
      ],
    ),
  },
  { label: 'Empty room', ...build('empty', {}, []) },
] as const;

export type StudioTemplateId = (typeof STUDIO_TEMPLATES)[number]['id'];

export function studioTemplate(id: string): StudioDesign | undefined {
  return STUDIO_TEMPLATES.find((template) => template.id === id)?.design;
}
