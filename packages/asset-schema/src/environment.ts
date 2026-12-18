import { z } from 'zod';
import { idSchema, vec3Schema, versionSchema } from './common.ts';
import { LAYER_IDS } from './naming.ts';
import { lightingPresetIdSchema } from './lighting.ts';
import { assetBudgetsSchema } from './budgets.ts';

/**
 * Environment definition — the single source of truth for one interactive
 * interior. Read by the Blender scene builder (bpy), the asset validator, the
 * publishing CLI (to derive the public manifest) and the Asset Laboratory.
 * Lives at assets/environments/<id>/environment.json.
 */

export const cameraViewpointSchema = z.object({
  id: idSchema,
  label: z.string().min(1),
  position: vec3Schema,
  target: vec3Schema,
  /** Full-frame equivalent focal length (mm). Converted to vertical FOV at runtime. */
  focalLengthMm: z.number().min(10).max(200).default(28),
});
export type CameraViewpoint = z.infer<typeof cameraViewpointSchema>;

export const orbitLimitsSchema = z.object({
  target: vec3Schema,
  minDistance: z.number().positive(),
  maxDistance: z.number().positive(),
  minPolarDeg: z.number().min(0).max(180).default(20),
  maxPolarDeg: z.number().min(0).max(180).default(88),
  /** Axis-aligned box the camera position is clamped to (stay inside the room). */
  bounds: z.object({ min: vec3Schema, max: vec3Schema }),
});

export const materialSlotSchema = z.object({
  /** Slot id — matches the `<slot>` in Blender material names MAT_<slot>__<variant>. */
  id: idSchema,
  label: z.string().min(1),
  /** Material library ids offered for this slot. The first is the authored default. */
  options: z.array(idSchema).min(1),
  default: idSchema,
});
export type MaterialSlot = z.infer<typeof materialSlotSchema>;

export const hotspotSchema = z.object({
  id: idSchema,
  title: z.string().min(1),
  description: z.string().min(1),
  /** Empty object named HOT_<id> in the scene; position is the fallback anchor. */
  position: vec3Schema,
  /** Material slot this hotspot explains (opens the picker when activated). */
  materialSlot: idSchema.optional(),
  /** Viewpoint to fly to when focused. */
  viewpoint: idSchema.optional(),
});
export type Hotspot = z.infer<typeof hotspotSchema>;

export const layerSchema = z.object({
  id: z.enum(LAYER_IDS),
  label: z.string().min(1),
  /** World-space offset (metres) applied in the fully exploded state. */
  explodeOffset: vec3Schema,
  /** Order in which layers separate (0 first). */
  order: z.number().int().min(0),
});

export const alternativeSchema = z.object({
  id: idSchema,
  label: z.string().min(1),
  description: z.string().min(1),
  /** Node names hidden in this alternative. */
  hide: z.array(z.string()).default([]),
  /** Node names shown in this alternative (hidden otherwise). */
  show: z.array(z.string()).default([]),
  /** Material slot → material id overrides. */
  materials: z.record(idSchema, idSchema).default({}),
});

export const connectionSchema = z.object({
  /** Target environment id; the doorway node is DOOR_<target>. */
  target: idSchema,
  label: z.string().min(1),
  /** Camera path (world space) from this room through the doorway. */
  path: z.array(vec3Schema).min(2),
  /** Where the camera lands in the target environment. */
  arrival: z.object({ position: vec3Schema, target: vec3Schema }),
});

export const ENVIRONMENT_KINDS = ['gallery', 'hero'] as const;

export const environmentDefinitionSchema = z
  .object({
    id: idSchema,
    kind: z.enum(ENVIRONMENT_KINDS),
    version: versionSchema,
    title: z.string().min(1),
    summary: z.string().min(1),
    /** Honest disclosure shown with the environment. */
    disclosure: z.string().min(1),
    category: z.enum(['residential', 'hospitality', 'commercial', 'architectural']),
    blender: z.object({
      /** Scene inside the single studio project file (SCN_<id>). */
      scene: z.string().regex(/^SCN_[a-z0-9-]+$/),
    }),
    /** Approximate interior dimensions (metres) — used for scale validation. */
    dimensions: z.object({
      width: z.number().positive(),
      depth: z.number().positive(),
      height: z.number().positive(),
    }),
    layers: z.array(layerSchema).default([]),
    materialSlots: z.array(materialSlotSchema).default([]),
    lighting: z.object({
      presets: z.array(lightingPresetIdSchema).min(1),
      default: lightingPresetIdSchema,
    }),
    viewpoints: z.array(cameraViewpointSchema).min(1),
    defaultViewpoint: idSchema,
    orbit: orbitLimitsSchema,
    hotspots: z.array(hotspotSchema).default([]),
    alternatives: z.array(alternativeSchema).default([]),
    connections: z.array(connectionSchema).default([]),
    budgets: assetBudgetsSchema.optional(),
  })
  .superRefine((env, ctx) => {
    const viewpointIds = new Set(env.viewpoints.map((v) => v.id));
    if (!viewpointIds.has(env.defaultViewpoint)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultViewpoint'],
        message: `Unknown viewpoint "${env.defaultViewpoint}"`,
      });
    }
    if (!env.lighting.presets.includes(env.lighting.default)) {
      ctx.addIssue({
        code: 'custom',
        path: ['lighting', 'default'],
        message: 'Default lighting preset must be listed in presets',
      });
    }
    env.materialSlots.forEach((slot, index) => {
      if (!slot.options.includes(slot.default)) {
        ctx.addIssue({
          code: 'custom',
          path: ['materialSlots', index, 'default'],
          message: `Default "${slot.default}" is not an option`,
        });
      }
    });
    const slotIds = new Set(env.materialSlots.map((s) => s.id));
    env.hotspots.forEach((hotspot, index) => {
      if (hotspot.materialSlot && !slotIds.has(hotspot.materialSlot)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hotspots', index, 'materialSlot'],
          message: `Unknown slot "${hotspot.materialSlot}"`,
        });
      }
      if (hotspot.viewpoint && !viewpointIds.has(hotspot.viewpoint)) {
        ctx.addIssue({
          code: 'custom',
          path: ['hotspots', index, 'viewpoint'],
          message: `Unknown viewpoint "${hotspot.viewpoint}"`,
        });
      }
    });
    const layerIds = env.layers.map((l) => l.id);
    if (new Set(layerIds).size !== layerIds.length) {
      ctx.addIssue({ code: 'custom', path: ['layers'], message: 'Duplicate layer ids' });
    }
    if (`SCN_${env.id}` !== env.blender.scene) {
      ctx.addIssue({
        code: 'custom',
        path: ['blender', 'scene'],
        message: `Scene must be named SCN_${env.id}`,
      });
    }
  });

export type EnvironmentDefinition = z.infer<typeof environmentDefinitionSchema>;
export type EnvironmentDefinitionInput = z.input<typeof environmentDefinitionSchema>;
