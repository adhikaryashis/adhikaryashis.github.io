import { environmentDefinitionSchema, type EnvironmentDefinition } from '@studio/asset-schema';

/** Environment definition matching tests/support/fixtures (buildValidRoom). */
export function roomEnvironment(
  overrides: Partial<EnvironmentDefinition> = {},
): EnvironmentDefinition {
  return environmentDefinitionSchema.parse({
    id: 'valid-room',
    kind: 'gallery',
    version: '1.0.0',
    title: 'Valid room',
    summary: 'Fixture room.',
    disclosure: 'Test fixture.',
    category: 'residential',
    blender: { scene: 'SCN_valid-room' },
    dimensions: { width: 6, depth: 5, height: 3 },
    layers: [
      { id: 'floor', label: 'Floor', explodeOffset: [0, -1, 0], order: 0 },
      { id: 'walls', label: 'Walls', explodeOffset: [0, 0, 0], order: 1 },
      { id: 'furniture', label: 'Furniture', explodeOffset: [0, 1, 0], order: 2 },
    ],
    materialSlots: [
      { id: 'floor', label: 'Floor', options: ['travertine'], default: 'travertine' },
    ],
    lighting: { presets: ['afternoon', 'night'], default: 'afternoon' },
    viewpoints: [{ id: 'overview', label: 'Overview', position: [0, 1.6, 4], target: [0, 1, 0] }],
    defaultViewpoint: 'overview',
    orbit: {
      target: [0, 1, 0],
      minDistance: 1,
      maxDistance: 5,
      bounds: { min: [-3, 0.5, -2.5], max: [3, 2.8, 2.5] },
    },
    hotspots: [{ id: 'sofa', title: 'Sofa', description: 'A sofa.', position: [0, 1, -1.5] }],
    alternatives: [],
    connections: [
      {
        target: 'other-room',
        label: 'Next',
        path: [
          [0, 1.6, 0],
          [3, 1.6, 0],
        ],
        arrival: { position: [0, 1.6, 0], target: [0, 1, -1] },
      },
    ],
    ...overrides,
  });
}
