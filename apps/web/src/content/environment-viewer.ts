import { z } from 'zod';
import type { EnvironmentDefinition } from '@studio/asset-schema';
import diningGalleryLayout from '../../../../assets/environments/dining-gallery/layout.json';
import hospitalityLoungeLayout from '../../../../assets/environments/hospitality-lounge/layout.json';
import livingPavilionLayout from '../../../../assets/environments/living-pavilion/layout.json';
import type { EnvironmentLayout, ViewerEnvironment } from '@/features/gallery/viewer/types';
import { withBasePath } from '@/lib/base-path';
import { publishedEnvironment } from './environments';
import { renderMaterials } from './material-library';

/**
 * Server-side builder for the gallery viewer island's props.
 *
 * The real-time preview is generated from `assets/environments/<id>/layout.json`,
 * the same template the Blender scene is built from, so the preview and the
 * approved Blender export describe the same room. Published (owner-approved)
 * GLBs are referenced only through the published manifest.
 */

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

type SimpleParam = number | string | boolean | number[];

function isSimpleParam(value: unknown): value is SimpleParam {
  return (
    typeof value === 'number' ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (Array.isArray(value) && value.every((entry) => typeof entry === 'number'))
  );
}

function simpleParams(params: Record<string, unknown>): Record<string, SimpleParam> {
  return Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, SimpleParam] =>
      isSimpleParam(entry[1]),
    ),
  );
}

const layoutSchema = z.object({
  shell: z
    .object({
      wallThickness: z.number().positive().default(0.25),
      floorThickness: z.number().positive().default(0.2),
      materials: z.record(z.string(), z.string()).default({}),
      openings: z
        .array(
          z.object({
            wall: z.enum(['north', 'south', 'east', 'west']),
            type: z.enum(['window', 'door']),
            center: z.number(),
            width: z.number().positive(),
            sill: z.number().min(0).default(0),
            head: z.number().positive(),
            panes: z.number().int().min(1).default(1),
          }),
        )
        .default([]),
    })
    .optional(),
  items: z.array(
    z.object({
      id: z.string().min(1),
      kind: z.string().min(1),
      layer: z.string().min(1),
      position: vec3,
      size: vec3,
      rotation: z.number().default(0),
      slot: z.string().optional(),
      slots: z.record(z.string(), z.string()).optional(),
      // Blender-side params can be any JSON; the preview keeps only the simple values it reads.
      params: z.record(z.string(), z.unknown()).default({}),
      light: z.object({ power: z.number(), kelvin: z.number() }).optional(),
      exterior: z.boolean().default(false),
    }),
  ),
});

const LAYOUTS: Record<string, unknown> = {
  'living-pavilion': livingPavilionLayout,
  'dining-gallery': diningGalleryLayout,
  'hospitality-lounge': hospitalityLoungeLayout,
};

/** Fixed (non-swappable) slots that render with a library material (mirrors LIBRARY_FIXED_SLOTS in the viewer). */
const LIBRARY_FIXED_SLOTS: Record<string, string> = { paving: 'travertine' };

export function environmentLayout(id: string): EnvironmentLayout {
  const raw = LAYOUTS[id];
  if (!raw) return { shell: null, items: [] };
  const parsed = layoutSchema.parse(raw);
  return {
    shell: parsed.shell ?? null,
    items: parsed.items.map((item) => ({
      id: item.id,
      kind: item.kind,
      layer: item.layer,
      position: item.position,
      size: item.size,
      rotation: item.rotation,
      slots: item.slots ?? { body: item.slot ?? 'walls' },
      params: simpleParams(item.params),
      ...(item.light ? { light: item.light } : {}),
      exterior: item.exterior,
    })),
  };
}

const file = (entry: { url: string; bytes: number }) => ({
  url: withBasePath(entry.url),
  bytes: entry.bytes,
});

export function viewerEnvironment(environment: EnvironmentDefinition): ViewerEnvironment {
  const published = publishedEnvironment(environment.id);
  const needed = new Set<string>(Object.values(LIBRARY_FIXED_SLOTS));
  for (const slot of environment.materialSlots) {
    needed.add(slot.default);
    for (const option of slot.options) needed.add(option);
  }
  for (const alternative of environment.alternatives) {
    for (const id of Object.values(alternative.materials)) needed.add(id);
  }

  return {
    id: environment.id,
    title: environment.title,
    dimensions: environment.dimensions,
    layers: environment.layers.map((layer) => ({ ...layer })),
    materialSlots: environment.materialSlots.map(({ id, label, options, default: initial }) => ({
      id,
      label,
      options,
      default: initial,
    })),
    lighting: { presets: environment.lighting.presets, default: environment.lighting.default },
    viewpoints: environment.viewpoints,
    defaultViewpoint: environment.defaultViewpoint,
    orbit: environment.orbit,
    hotspots: environment.hotspots,
    alternatives: environment.alternatives.map(({ id, label, description, materials }) => ({
      id,
      label,
      description,
      materials,
    })),
    layout: environmentLayout(environment.id),
    glb: published
      ? {
          balanced: file(published.files.mobile),
          high: file(published.files.high),
          ...(published.files.light ? { light: file(published.files.light) } : {}),
          ...(published.files.ultra ? { ultra: file(published.files.ultra) } : {}),
        }
      : null,
    lightmaps: (published?.lightmaps ?? []).map((map) => ({ ...map, url: withBasePath(map.url) })),
    media: (published?.media ?? []).map(({ url, type, width, bytes }) => ({
      url: withBasePath(url),
      type,
      width,
      bytes,
    })),
    materials: renderMaterials().filter((material) => needed.has(material.id)),
  };
}
