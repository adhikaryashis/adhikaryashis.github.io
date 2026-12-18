import { z } from 'zod';
import { idSchema, isoDateSchema, repoPathSchema, sha256Schema, versionSchema } from './common.ts';

/**
 * Asset record — tracks one environment version through the production
 * lifecycle. Stored at assets/manifests/<id>.asset.json (committed, public repo:
 * repo-relative paths only). Mutated only via the lifecycle state machine.
 */

export const ASSET_STATES = [
  'source',
  'exported',
  'optimized',
  'validated',
  'approved',
  'published',
  'needs-changes',
  'rejected',
] as const;
export const assetStateSchema = z.enum(ASSET_STATES);
export type AssetState = z.infer<typeof assetStateSchema>;

export const fileRecordSchema = z.object({
  path: repoPathSchema,
  sha256: sha256Schema,
  bytes: z.number().int().nonnegative(),
});
export type FileRecord = z.infer<typeof fileRecordSchema>;

export const approvalSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']),
  reviewer: z.string().min(1).nullable(),
  at: isoDateSchema.nullable(),
  notes: z.string().default(''),
  /** Checksum of the optimized high-tier file the approval applies to. */
  checksum: sha256Schema.nullable(),
});
export type Approval = z.infer<typeof approvalSchema>;

export const PENDING_APPROVAL: Approval = {
  status: 'pending',
  reviewer: null,
  at: null,
  notes: '',
  checksum: null,
};

export const historyEntrySchema = z.object({
  at: isoDateSchema,
  actor: z.string().min(1),
  event: z.string().min(1),
  from: assetStateSchema,
  to: assetStateSchema,
  notes: z.string().default(''),
  checksum: sha256Schema.nullable().default(null),
});
export type HistoryEntry = z.infer<typeof historyEntrySchema>;

export const validationSummarySchema = z.object({
  status: z.enum(['passed', 'passed-with-warnings', 'failed']),
  errors: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative(),
  report: repoPathSchema,
  at: isoDateSchema,
  /** Checksum of the high-tier file that was validated. */
  checksum: sha256Schema,
});
export type ValidationSummary = z.infer<typeof validationSummarySchema>;

export const assetRecordSchema = z.object({
  schemaVersion: z.literal(1),
  assetId: idSchema,
  version: versionSchema,
  kind: z.enum(['gallery', 'hero']),
  state: assetStateSchema,
  source: z.object({
    blendFile: repoPathSchema,
    scene: z.string().min(1),
    definition: repoPathSchema,
  }),
  exported: fileRecordSchema.nullable().default(null),
  optimized: z
    .object({
      high: fileRecordSchema,
      mobile: fileRecordSchema,
      /** Adaptive extra tiers: light = LOD2 / 1K, ultra = LOD0 / 4K hero textures. */
      light: fileRecordSchema.nullable().default(null),
      ultra: fileRecordSchema.nullable().default(null),
      ktx2: z.boolean(),
      geometryCompression: z.enum(['meshopt', 'draco', 'none']),
    })
    .nullable()
    .default(null),
  posters: z.array(z.object({ presetId: z.string(), file: fileRecordSchema })).default([]),
  validation: validationSummarySchema.nullable().default(null),
  approvals: z.object({
    technical: approvalSchema,
    visual: approvalSchema,
  }),
  published: z
    .object({
      version: versionSchema,
      at: isoDateSchema,
      publicDir: z.string().regex(/^\/environments\/[a-z0-9-]+\/\d+\.\d+\.\d+\/$/),
    })
    .nullable()
    .default(null),
  history: z.array(historyEntrySchema).default([]),
});
export type AssetRecord = z.infer<typeof assetRecordSchema>;
export type AssetRecordInput = z.input<typeof assetRecordSchema>;

export function createAssetRecord(input: {
  assetId: string;
  version: string;
  kind: 'gallery' | 'hero';
  blendFile: string;
  scene: string;
  definition: string;
}): AssetRecord {
  return assetRecordSchema.parse({
    schemaVersion: 1,
    assetId: input.assetId,
    version: input.version,
    kind: input.kind,
    state: 'source',
    source: { blendFile: input.blendFile, scene: input.scene, definition: input.definition },
    approvals: { technical: PENDING_APPROVAL, visual: PENDING_APPROVAL },
  });
}
