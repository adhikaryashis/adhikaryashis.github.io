import { z } from 'zod';
import { hexColorSchema, idSchema, publicPathSchema } from './common.ts';

export const MATERIAL_CATEGORIES = [
  'stone',
  'wood',
  'metal',
  'mineral',
  'textile',
  'plaster',
] as const;

/** Texture maps follow glTF conventions. ORM = occlusion (R), roughness (G), metalness (B). */
export const textureSetSchema = z.object({
  baseColor: publicPathSchema.optional(),
  normal: publicPathSchema.optional(),
  orm: publicPathSchema.optional(),
});
export type TextureSet = z.infer<typeof textureSetSchema>;

/**
 * Physically based material definition used by the runtime material library
 * (MeshPhysicalMaterial). Real PBR parameters and texture sets — never CSS filters.
 */
export const materialDefinitionSchema = z.object({
  id: idSchema,
  label: z.string().min(1),
  category: z.enum(MATERIAL_CATEGORIES),
  /** Short, factual description shown in material pickers and fallbacks. */
  description: z.string().min(1),
  /** Fallback swatch colour (also used for non-WebGL swatches). */
  swatch: hexColorSchema,
  pbr: z.object({
    color: hexColorSchema,
    roughness: z.number().min(0).max(1),
    metalness: z.number().min(0).max(1),
    normalScale: z.number().min(0).max(4).default(1),
    /** World-space texture repeat (metres per tile). */
    tileSizeMeters: z.number().positive().default(1),
    clearcoat: z.number().min(0).max(1).default(0),
    clearcoatRoughness: z.number().min(0).max(1).default(0),
    sheen: z.number().min(0).max(1).default(0),
    sheenColor: hexColorSchema.optional(),
    sheenRoughness: z.number().min(0).max(1).default(0.5),
    anisotropy: z.number().min(0).max(1).default(0),
    anisotropyRotation: z.number().default(0),
    envMapIntensity: z.number().min(0).max(4).default(1),
  }),
  /** Texture sets per quality tier. Missing tiers fall back to parameter-only shading. */
  textures: z
    .object({
      high: textureSetSchema.optional(),
      mobile: textureSetSchema.optional(),
    })
    .default({}),
});
export type MaterialDefinition = z.infer<typeof materialDefinitionSchema>;
export type MaterialDefinitionInput = z.input<typeof materialDefinitionSchema>;

export const materialLibrarySchema = z
  .array(materialDefinitionSchema)
  .superRefine((materials, ctx) => {
    const seen = new Set<string>();
    materials.forEach((material, index) => {
      if (seen.has(material.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate material id "${material.id}"`,
          path: [index, 'id'],
        });
      }
      seen.add(material.id);
    });
  });
