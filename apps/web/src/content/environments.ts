import {
  environmentDefinitionSchema,
  publishedManifestSchema,
  type EnvironmentDefinition,
  type LightingPresetId,
  type PublishedEnvironment,
} from '@studio/asset-schema';
import diningGallery from '../../../../assets/environments/dining-gallery/environment.json';
import heroPortal from '../../../../assets/environments/hero-portal/environment.json';
import hospitalityLounge from '../../../../assets/environments/hospitality-lounge/environment.json';
import livingPavilion from '../../../../assets/environments/living-pavilion/environment.json';
// Aliased so E2E builds can point the viewer at fixture GLBs (see next.config.ts).
import publishedJson from '@published-environments';
import { materialById } from './materials';
import { withBasePath } from '@/lib/base-path';

/**
 * Environment content for the public site (server-side only).
 *
 * - Display copy and the non-WebGL experience come from the environment
 *   definitions in `assets/environments/<id>/environment.json` (the pipeline's
 *   single source of truth). Only fields rendered below reach the HTML.
 * - Interactive 3D is offered ONLY for environments present in the published
 *   manifest, which `npm run asset:publish` writes after owner approval.
 */

const definitions: readonly EnvironmentDefinition[] = [
  heroPortal,
  livingPavilion,
  diningGallery,
  hospitalityLounge,
].map((raw) => environmentDefinitionSchema.parse(raw));

const published = publishedManifestSchema.parse(publishedJson);

export const galleryEnvironments = definitions.filter(
  (environment) => environment.kind === 'gallery',
);

export function environmentById(id: string): EnvironmentDefinition | undefined {
  return definitions.find((environment) => environment.id === id);
}

export function publishedEnvironment(id: string): PublishedEnvironment | undefined {
  return published.environments.find((environment) => environment.id === id);
}

/** Rendered fly-through loops for an environment (base path applied), or none. */
export function flythroughSources(id: string) {
  return (publishedEnvironment(id)?.media ?? []).map(({ url, type, width }) => ({
    url: withBasePath(url),
    type,
    width,
  }));
}

export type EnvironmentStatus = 'published' | 'in-review';

export function environmentStatus(id: string): EnvironmentStatus {
  return publishedEnvironment(id) ? 'published' : 'in-review';
}

/**
 * Palette for generated posters, ordered by the plate's roles
 * [floor, accent/joinery, walls, textile, metal] from each slot's default material.
 */
const PLATE_ROLE_SLOTS = [
  ['floor'],
  ['joinery', 'stone'],
  ['walls'],
  ['upholstery'],
  ['metal'],
] as const;
const FALLBACK_ROLE_COLOURS = ['#d9ccb6', '#b8936a', '#e6e0d6', '#c9bda8', '#b8955a'] as const;

export function environmentPalette(environment: EnvironmentDefinition): string[] {
  return PLATE_ROLE_SLOTS.map((slotIds, role) => {
    const slot = environment.materialSlots.find((candidate) =>
      (slotIds as readonly string[]).includes(candidate.id),
    );
    return (slot && materialById(slot.default)?.swatch) ?? FALLBACK_ROLE_COLOURS[role] ?? '#cccccc';
  });
}

export const LIGHTING_LABELS: Record<LightingPresetId, { label: string; time: string }> = {
  morning: { label: 'Morning', time: '08:00' },
  afternoon: { label: 'Afternoon', time: '14:00' },
  'golden-hour': { label: 'Golden hour', time: '18:30' },
  evening: { label: 'Evening', time: '20:30' },
  night: { label: 'Night', time: '23:00' },
};
