import { materialCatalogEntrySchema, type MaterialCatalogEntry } from './schema';

/**
 * Web-facing material catalogue. Ids, labels, descriptions and swatches mirror
 * `assets/materials/library.json` (the 3D material library) so the 2D site and
 * the 3D environments always describe the same finish the same way — a unit
 * test asserts the two stay in sync.
 */
export const materials: readonly MaterialCatalogEntry[] = materialCatalogEntrySchema.array().parse([
  {
    id: 'travertine',
    label: 'Roman travertine',
    category: 'stone',
    description:
      'Honed, filled travertine with warm horizontal banding — calm and tactile underfoot.',
    character: 'Warm · porous · banded',
    swatch: '#d9ccb6',
    vein: '#c2b296',
    pattern: 'veined',
  },
  {
    id: 'carrara-marble',
    label: 'Carrara marble',
    category: 'stone',
    description:
      'Soft grey-veined white marble with a polished finish and a light lacquer-like sheen.',
    character: 'Cool · luminous · veined',
    swatch: '#e9e7e2',
    vein: '#a9a7a3',
    pattern: 'veined',
  },
  {
    id: 'nero-marquina',
    label: 'Nero Marquina marble',
    category: 'stone',
    description: 'Deep black marble with fine white veining, honed to a low sheen.',
    character: 'Dark · graphic · honed',
    swatch: '#232220',
    vein: '#d8d4cc',
    pattern: 'veined',
  },
  {
    id: 'natural-oak',
    label: 'Natural oak',
    category: 'wood',
    description: 'Rift-cut European oak with a matt oil finish and a straight, quiet grain.',
    character: 'Light · straight-grained · matt',
    swatch: '#b8936a',
    vein: '#9c7853',
    pattern: 'grain',
  },
  {
    id: 'walnut',
    label: 'American walnut',
    category: 'wood',
    description: 'Dark, chocolate-toned walnut veneer with a satin lacquer.',
    character: 'Deep · figured · satin',
    swatch: '#5b3f2c',
    vein: '#412c1f',
    pattern: 'grain',
  },
  {
    id: 'microcement',
    label: 'Microcement',
    category: 'mineral',
    description: 'Seamless, hand-trowelled mineral finish in a warm grey.',
    character: 'Seamless · mineral · soft',
    swatch: '#a7a39b',
    vein: '#938f87',
    pattern: 'speckle',
  },
  {
    id: 'lime-plaster',
    label: 'Lime plaster',
    category: 'plaster',
    description: 'Breathable lime plaster with a soft, cloudy movement and matt finish.',
    character: 'Breathable · clouded · matt',
    swatch: '#e6e0d6',
    vein: '#d3cbbd',
    pattern: 'cloud',
  },
  {
    id: 'boucle',
    label: 'Wool bouclé',
    category: 'textile',
    description: 'Looped wool bouclé in natural ivory — soft sheen, deep texture.',
    character: 'Looped · soft · ivory',
    swatch: '#e8e1d4',
    vein: '#d2c8b6',
    pattern: 'weave',
  },
  {
    id: 'linen',
    label: 'Washed linen',
    category: 'textile',
    description: 'Heavy washed linen in a warm stone tone with a relaxed weave.',
    character: 'Relaxed · woven · warm',
    swatch: '#c9bda8',
    vein: '#b3a68f',
    pattern: 'weave',
  },
  {
    id: 'brushed-brass',
    label: 'Brushed brass',
    category: 'metal',
    description: 'Satin-brushed solid brass with a directional grain and warm reflections.',
    character: 'Warm · directional · satin',
    swatch: '#b8955a',
    vein: '#d4b67c',
    pattern: 'brushed',
  },
  {
    id: 'bronze',
    label: 'Patinated bronze',
    category: 'metal',
    description: 'Dark, hand-patinated bronze — deep brown with warm highlights.',
    character: 'Patinated · deep · warm',
    swatch: '#5a4632',
    vein: '#7d6347',
    pattern: 'brushed',
  },
]);

export function materialById(id: string): MaterialCatalogEntry | undefined {
  return materials.find((material) => material.id === id);
}

export const MATERIAL_FAMILIES = [
  {
    id: 'stone',
    label: 'Natural stone',
    description: 'Travertine, marbles and limestones — honed, filled, polished or brushed.',
  },
  {
    id: 'wood',
    label: 'Timber',
    description: 'Solid and veneered hardwoods with oiled, lacquered and smoked finishes.',
  },
  {
    id: 'mineral',
    label: 'Mineral surfaces',
    description: 'Seamless microcement, terrazzo and composite surfaces.',
  },
  {
    id: 'plaster',
    label: 'Plaster & paint',
    description: 'Breathable lime plasters, limewash and specialist wall finishes.',
  },
  {
    id: 'textile',
    label: 'Textiles',
    description: 'Upholstery, drapery and rugs — wools, linens, bouclés and velvets.',
  },
  {
    id: 'metal',
    label: 'Metals',
    description: 'Brass, bronze and blackened steel for hardware, trims and lighting.',
  },
] as const satisfies ReadonlyArray<{
  id: MaterialCatalogEntry['category'];
  label: string;
  description: string;
}>;

/** Catalogue entries grouped by family, in display order; empty families are dropped. */
export function materialsByFamily() {
  return MATERIAL_FAMILIES.map((family) => ({
    family,
    materials: materials.filter((material) => material.category === family.id),
  })).filter((group) => group.materials.length > 0);
}
