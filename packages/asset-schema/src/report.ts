import { z } from 'zod';
import {
  idSchema,
  isoDateSchema,
  qualityTierSchema,
  repoPathSchema,
  sha256Schema,
  versionSchema,
} from './common.ts';

/**
 * Quality report — produced by `npm run asset:report` and the Asset Laboratory.
 * Machine-readable JSON (this schema) + a human-readable Markdown rendering.
 * Estimates are always labelled as estimates; measurements state their device.
 */

export const severitySchema = z.enum(['error', 'warning', 'info']);
export type Severity = z.infer<typeof severitySchema>;

export const issueSchema = z.object({
  severity: severitySchema,
  code: z.string().regex(/^[A-Z0-9_]+$/),
  message: z.string().min(1),
  /** Node, material or texture the issue concerns. */
  subject: z.string().optional(),
});
export type Issue = z.infer<typeof issueSchema>;

export const geometryStatsSchema = z.object({
  scenes: z.number().int().nonnegative(),
  nodes: z.number().int().nonnegative(),
  meshes: z.number().int().nonnegative(),
  primitives: z.number().int().nonnegative(),
  vertices: z.number().int().nonnegative(),
  triangles: z.number().int().nonnegative(),
  instancedNodes: z.number().int().nonnegative(),
  /** Estimate: one draw call per rendered primitive instance (before batching). */
  drawCallsEstimate: z.number().int().nonnegative(),
  hierarchyDepth: z.number().int().nonnegative(),
  bounds: z.object({
    min: z.tuple([z.number(), z.number(), z.number()]),
    max: z.tuple([z.number(), z.number(), z.number()]),
    size: z.tuple([z.number(), z.number(), z.number()]),
  }),
  layers: z.record(z.string(), z.object({ nodes: z.number().int(), triangles: z.number().int() })),
  cameras: z.array(z.string()),
  lights: z.array(z.string()),
  hotspots: z.array(z.string()),
  doors: z.array(z.string()),
});
export type GeometryStats = z.infer<typeof geometryStatsSchema>;

export const materialStatSchema = z.object({
  name: z.string(),
  model: z.enum(['metallic-roughness', 'unlit', 'specular-glossiness']),
  baseColor: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  roughness: z.number(),
  metalness: z.number(),
  textures: z.array(z.string()),
  missingTextures: z.array(z.string()),
  extensions: z.array(z.string()),
  slot: z.string().nullable(),
  variant: z.string().nullable(),
  usedByPrimitives: z.number().int().nonnegative(),
});
export type MaterialStat = z.infer<typeof materialStatSchema>;

export const TEXTURE_COMPRESSIONS = [
  'ktx2-etc1s',
  'ktx2-uastc',
  'ktx2-other',
  'webp',
  'png',
  'jpeg',
  'avif',
  'unknown',
] as const;

export const textureStatSchema = z.object({
  name: z.string(),
  mimeType: z.string(),
  width: z.number().int().nonnegative(),
  height: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  /** Estimated GPU memory incl. mip chain — an ESTIMATE, not a measurement. */
  estimatedGpuBytes: z.number().int().nonnegative(),
  compression: z.enum(TEXTURE_COMPRESSIONS),
  powerOfTwo: z.boolean(),
  /** Material slots using the texture: "<material>.<channel>" */
  usage: z.array(z.string()),
});
export type TextureStat = z.infer<typeof textureStatSchema>;

export const budgetCheckSchema = z.object({
  metric: z.string(),
  value: z.number(),
  limit: z.number(),
  status: z.enum(['ok', 'warn', 'fail']),
  unit: z.string(),
});
export type BudgetCheck = z.infer<typeof budgetCheckSchema>;

export const measuredPerformanceSchema = z.object({
  loadMs: z.number().nonnegative(),
  avgFrameMs: z.number().nonnegative(),
  p95FrameMs: z.number().nonnegative(),
  drawCalls: z.number().int().nonnegative(),
  triangles: z.number().int().nonnegative(),
  /** Free-text description of the measuring device/browser. */
  device: z.string().min(1),
});

export const qualityReportSchema = z.object({
  reportSchemaVersion: z.literal(1),
  generatedAt: isoDateSchema,
  generator: z.string().min(1),
  asset: z.object({
    id: idSchema,
    version: versionSchema,
    tier: qualityTierSchema,
    file: repoPathSchema,
    sha256: sha256Schema,
    bytes: z.number().int().nonnegative(),
  }),
  validation: z.object({
    status: z.enum(['passed', 'passed-with-warnings', 'failed']),
    issues: z.array(issueSchema),
    khronos: z
      .object({
        errors: z.number().int(),
        warnings: z.number().int(),
        infos: z.number().int(),
        hints: z.number().int(),
      })
      .nullable(),
  }),
  geometry: geometryStatsSchema,
  materials: z.object({
    count: z.number().int(),
    items: z.array(materialStatSchema),
    unsupportedFeatures: z.array(z.string()),
  }),
  textures: z.object({
    count: z.number().int(),
    items: z.array(textureStatSchema),
    totalBytes: z.number().int(),
    totalEstimatedGpuBytes: z.number().int(),
  }),
  lods: z.object({
    levels: z.array(
      z.object({ level: z.number().int(), nodes: z.number().int(), triangles: z.number().int() }),
    ),
    missingLevels: z.array(z.number().int()),
  }),
  performance: z.object({
    fileBytes: z.number().int(),
    geometryBytes: z.number().int(),
    textureBytes: z.number().int(),
    materialCount: z.number().int(),
    /** 0–100 relative complexity (higher = heavier); heuristic. */
    complexityScore: z.number().min(0).max(100),
    measured: measuredPerformanceSchema.nullable(),
  }),
  budget: z.object({ tier: qualityTierSchema, checks: z.array(budgetCheckSchema) }),
  recommendations: z.array(z.object({ severity: severitySchema, message: z.string() })),
  screenshots: z.array(repoPathSchema),
  approval: z.object({
    technical: z.enum(['pending', 'approved', 'rejected']),
    visual: z.enum(['pending', 'approved', 'rejected']),
  }),
});
export type QualityReport = z.infer<typeof qualityReportSchema>;
