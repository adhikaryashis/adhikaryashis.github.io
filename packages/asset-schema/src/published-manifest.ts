import { z } from 'zod';
import { idSchema, isMachineSpecificPath, publicPathSchema, versionSchema } from './common.ts';
import {
  alternativeSchema,
  cameraViewpointSchema,
  connectionSchema,
  hotspotSchema,
  layerSchema,
  materialSlotSchema,
  orbitLimitsSchema,
} from './environment.ts';
import { environmentLightingAssetsSchema, lightingPresetIdSchema } from './lighting.ts';

/**
 * Published manifest — the ONLY asset metadata the public website reads.
 * A strict public subset: no source paths, reviewer names, notes, history or
 * approval internals. Written by `npm run asset:publish` to
 * apps/web/src/content/environments.published.json.
 */

export const publishedFileSchema = z.object({
  url: publicPathSchema,
  bytes: z.number().int().positive(),
});

export const publishedEnvironmentSchema = z.object({
  id: idSchema,
  version: versionSchema,
  kind: z.enum(['gallery', 'hero']),
  title: z.string().min(1),
  summary: z.string().min(1),
  disclosure: z.string().min(1),
  category: z.enum(['residential', 'hospitality', 'commercial', 'architectural']),
  /**
   * Quality tiers chosen at runtime by device detection: light (LOD2), mobile = balanced (LOD1),
   * high (LOD0), ultra (LOD0 + 4K hero textures). light and ultra are optional.
   */
  files: z.object({
    high: publishedFileSchema,
    mobile: publishedFileSchema,
    light: publishedFileSchema.optional(),
    ultra: publishedFileSchema.optional(),
  }),
  /** Ray-traced lightmaps baked in Cycles, applied per LYR_ layer (uv1) and blended by preset. */
  lightmaps: z
    .array(
      z.object({
        layer: z.string().min(1),
        preset: z.enum(['day', 'night']),
        url: publicPathSchema,
      }),
    )
    .default([]),
  /** Rendered fly-through loops (silent video) shown before the 3D loads. */
  media: z
    .array(
      publishedFileSchema.extend({
        kind: z.literal('flythrough'),
        type: z.enum(['video/webm', 'video/mp4']),
        width: z.number().int().positive(),
      }),
    )
    .default([]),
  dimensions: z.object({ width: z.number(), depth: z.number(), height: z.number() }),
  layers: z.array(layerSchema),
  materialSlots: z.array(materialSlotSchema),
  lighting: z.object({
    presets: z.array(lightingPresetIdSchema).min(1),
    default: lightingPresetIdSchema,
    assets: z.array(environmentLightingAssetsSchema).default([]),
  }),
  viewpoints: z.array(cameraViewpointSchema).min(1),
  defaultViewpoint: idSchema,
  orbit: orbitLimitsSchema,
  hotspots: z.array(hotspotSchema),
  alternatives: z.array(alternativeSchema),
  connections: z.array(connectionSchema),
});
export type PublishedEnvironment = z.infer<typeof publishedEnvironmentSchema>;

const FORBIDDEN_KEYS = new Set([
  'reviewer',
  'approvals',
  'history',
  'blendFile',
  'source',
  'checksum',
  'sha256',
  'notes',
]);
const FORBIDDEN_VALUE =
  /(\.blend\b|assets\/(?:blender|source|optimized|exports|renders|reports|manifests)\/|__lab|asset-lab)/i;

/** Scans any JSON-like value for internal fields or machine-specific/internal paths. */
export function findPublicLeaks(value: unknown, path: string[] = []): string[] {
  const leaks: string[] = [];
  if (typeof value === 'string') {
    if (isMachineSpecificPath(value))
      leaks.push(`Machine-specific path at ${path.join('.') || '(root)'}`);
    if (FORBIDDEN_VALUE.test(value))
      leaks.push(`Internal asset path at ${path.join('.') || '(root)'}`);
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => leaks.push(...findPublicLeaks(item, [...path, String(index)])));
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key))
        leaks.push(`Internal field "${key}" at ${[...path, key].join('.')}`);
      leaks.push(...findPublicLeaks(child, [...path, key]));
    }
  }
  return leaks;
}

export const publishedManifestSchema = z
  .object({
    schemaVersion: z.literal(1),
    environments: z.array(publishedEnvironmentSchema),
  })
  .superRefine((manifest, ctx) => {
    const ids = manifest.environments.map((e) => e.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each environment may appear once (one live version).',
      });
    }
    for (const leak of findPublicLeaks(manifest)) ctx.addIssue({ code: 'custom', message: leak });
  });
export type PublishedManifest = z.infer<typeof publishedManifestSchema>;

export const EMPTY_PUBLISHED_MANIFEST: PublishedManifest = { schemaVersion: 1, environments: [] };
