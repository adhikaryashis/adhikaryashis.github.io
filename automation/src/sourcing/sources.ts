import { z } from 'zod';
import { idSchema, isoDateSchema, repoPathSchema, sha256Schema } from '@studio/asset-schema';

/**
 * CC0 sourcing contracts. Only CC0 providers are allowed; every downloaded file
 * is recorded with provenance in assets/source/LICENSES.json.
 */

export const PROVIDERS = {
  polyhaven: {
    name: 'Poly Haven',
    license: 'CC0-1.0',
    licenseUrl: 'https://polyhaven.com/license',
    assetUrl: (id: string) => `https://polyhaven.com/a/${id}`,
  },
  ambientcg: {
    name: 'ambientCG',
    license: 'CC0-1.0',
    licenseUrl: 'https://docs.ambientcg.com/license/',
    assetUrl: (id: string) => `https://ambientcg.com/view?id=${id}`,
  },
} as const;
export type ProviderId = keyof typeof PROVIDERS;

export const TEXTURE_MAPS = ['baseColor', 'normal', 'orm'] as const;
export type TextureMap = (typeof TEXTURE_MAPS)[number];

export const sourceEntrySchema = z.object({
  material: idSchema,
  provider: z.enum(['polyhaven', 'ambientcg']),
  assetId: z.string().regex(/^[A-Za-z0-9_-]+$/),
  maps: z.array(z.enum(TEXTURE_MAPS)).default([...TEXTURE_MAPS]),
  /** Constant metalness written to ORM.b when the source has no metalness map. */
  metalness: z.number().min(0).max(1).default(0),
  /** Alpha-masked sets (leaf cards): baseColor.png carries the opacity map in its alpha channel. */
  alpha: z.boolean().default(false),
});
export type SourceEntry = z.infer<typeof sourceEntrySchema>;

export const hdriEntrySchema = z.object({
  preset: idSchema,
  provider: z.literal('polyhaven'),
  assetId: z.string().regex(/^[A-Za-z0-9_-]+$/),
});
export type HdriEntry = z.infer<typeof hdriEntrySchema>;

/** A Poly Haven CC0 model (glTF + external textures) stored under assets/source/models/<key>/. */
export const modelEntrySchema = z.object({
  key: idSchema,
  provider: z.literal('polyhaven'),
  assetId: z.string().regex(/^[A-Za-z0-9_-]+$/),
  resolution: z.enum(['1k', '2k']).default('1k'),
});
export type ModelEntry = z.infer<typeof modelEntrySchema>;

export const sourcesFileSchema = z.object({
  resolution: z.enum(['1k', '2k']).default('2k'),
  sources: z.array(sourceEntrySchema).min(1),
  hdris: z.array(hdriEntrySchema).default([]),
  models: z.array(modelEntrySchema).default([]),
});

export const licenseRecordSchema = z.object({
  /** Record key: material id, hdri-<preset> for HDRIs, or model-<key> for models. */
  material: idSchema,
  kind: z.enum(['texture', 'hdri', 'model']).default('texture'),
  provider: z.string().min(1),
  assetId: z.string().min(1),
  title: z.string().min(1),
  authors: z.array(z.string()),
  license: z.literal('CC0-1.0'),
  licenseUrl: z.string().url(),
  sourceUrl: z.string().url(),
  /** How the licence was verified for this asset. */
  verification: z.string().min(1),
  retrievedAt: isoDateSchema,
  downloads: z.array(z.object({ url: z.string().url(), bytes: z.number().int().nonnegative() })),
  files: z.array(
    z.object({ path: repoPathSchema, sha256: sha256Schema, bytes: z.number().int().nonnegative() }),
  ),
  /** How the stored files were derived from the downloads (resizing, packing, calibration). */
  derivation: z.string().optional(),
});
export type LicenseRecord = z.infer<typeof licenseRecordSchema>;

export const licensesFileSchema = z.object({
  schemaVersion: z.literal(1),
  policy: z.string(),
  assets: z.array(licenseRecordSchema),
});
export type LicensesFile = z.infer<typeof licensesFileSchema>;

interface PolyHavenFile {
  url: string;
  size: number;
  md5?: string;
}
export type PolyHavenFiles = Record<
  string,
  Record<string, Record<string, PolyHavenFile | undefined> | undefined> | undefined
>;

export interface PlannedDownload {
  role: 'baseColor' | 'normal' | 'arm' | 'zip' | 'hdri' | 'model';
  resolution?: string;
  /** Model files: path relative to the model folder (the .gltf, its .bin and textures/). */
  relativePath?: string;
  url: string;
  bytes: number;
  md5?: string;
}

/** Picks Diffuse (jpg), OpenGL normal (png, falls back to jpg) and ARM (jpg) at a resolution. */
export function planPolyHavenDownloads(
  files: PolyHavenFiles,
  resolution: string,
  maps: readonly TextureMap[],
): PlannedDownload[] {
  const pick = (key: string, formats: string[]): PolyHavenFile => {
    const byRes = files[key]?.[resolution];
    for (const format of formats) {
      const file = byRes?.[format];
      if (file?.url) return file;
    }
    throw new Error(`Poly Haven asset has no ${key} map at ${resolution}`);
  };
  const plan: PlannedDownload[] = [];
  if (maps.includes('baseColor')) {
    const f = pick('Diffuse', ['jpg', 'png']);
    plan.push({ role: 'baseColor', url: f.url, bytes: f.size, md5: f.md5 });
  }
  if (maps.includes('normal')) {
    const f = pick('nor_gl', ['png', 'jpg']);
    plan.push({ role: 'normal', url: f.url, bytes: f.size, md5: f.md5 });
  }
  if (maps.includes('orm')) {
    const f = pick('arm', ['jpg', 'png']);
    plan.push({ role: 'arm', url: f.url, bytes: f.size, md5: f.md5 });
  }
  return plan;
}

/** HDRI resolutions kept locally: 2k for Cycles posters, 1k for runtime IBL. */
export const HDRI_RESOLUTIONS = ['2k', '1k'] as const;

/** Picks the Radiance .hdr files of a Poly Haven HDRI at each resolution. */
export function planPolyHavenHdri(files: PolyHavenFiles): PlannedDownload[] {
  return HDRI_RESOLUTIONS.map((resolution) => {
    const file = files['hdri']?.[resolution]?.['hdr'];
    if (!file?.url) throw new Error(`Poly Haven HDRI has no .hdr at ${resolution}`);
    return { role: 'hdri' as const, resolution, url: file.url, bytes: file.size, md5: file.md5 };
  });
}

interface PolyHavenGltfFile extends PolyHavenFile {
  include?: Record<string, PolyHavenFile>;
}

/** Safe relative path inside a model folder: no absolute paths, drive letters or '..'. */
export function isSafeRelativePath(value: string): boolean {
  if (!value || value.startsWith('/') || value.includes('\\') || /^[A-Za-z]:/.test(value))
    return false;
  return value.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

/**
 * Picks a Poly Haven model's glTF at a resolution plus every file it includes
 * (the .bin buffer and its textures), keeping their relative paths.
 */
export function planPolyHavenModel(
  files: PolyHavenFiles,
  assetId: string,
  resolution: string,
): PlannedDownload[] {
  const gltf = files['gltf']?.[resolution]?.['gltf'] as PolyHavenGltfFile | undefined;
  if (!gltf?.url) throw new Error(`Poly Haven model ${assetId} has no glTF at ${resolution}`);
  const plan: PlannedDownload[] = [
    {
      role: 'model',
      resolution,
      relativePath: `${assetId}.gltf`,
      url: gltf.url,
      bytes: gltf.size,
      md5: gltf.md5,
    },
  ];
  for (const [relativePath, file] of Object.entries(gltf.include ?? {})) {
    if (!isSafeRelativePath(relativePath))
      throw new Error(`Unsafe include path ${relativePath} in ${assetId}`);
    plan.push({
      role: 'model',
      resolution,
      relativePath,
      url: file.url,
      bytes: file.size,
      md5: file.md5,
    });
  }
  for (const item of plan) {
    if (!/^https:\/\/dl\.polyhaven\.org\//.test(item.url))
      throw new Error(`Unexpected Poly Haven download host: ${item.url}`);
  }
  return plan;
}

export interface AmbientCgDownload {
  attribute: string;
  downloadLink: string;
  size: number;
}

export function planAmbientCgDownload(
  downloads: AmbientCgDownload[],
  resolution: string,
): PlannedDownload {
  const attribute = `${resolution.toUpperCase()}-JPG`;
  const match = downloads.find((d) => d.attribute === attribute);
  if (!match) throw new Error(`ambientCG asset has no ${attribute} download`);
  if (!/^https:\/\/ambientcg\.com\//.test(match.downloadLink))
    throw new Error('Unexpected ambientCG download host');
  return { role: 'zip', url: match.downloadLink, bytes: match.size };
}

/** Maps ambientCG zip entry names to PBR roles (OpenGL normals only). */
export function classifyAmbientCgEntry(
  name: string,
): 'color' | 'normal' | 'roughness' | 'ao' | 'metalness' | 'opacity' | null {
  const base = name.split('/').pop() ?? name;
  if (!/\.(jpe?g|png)$/i.test(base)) return null;
  if (/_Color\./i.test(base)) return 'color';
  if (/_NormalGL\./i.test(base)) return 'normal';
  if (/_Roughness\./i.test(base)) return 'roughness';
  if (/_AmbientOcclusion\./i.test(base)) return 'ao';
  if (/_Metalness\./i.test(base)) return 'metalness';
  if (/_Opacity\./i.test(base)) return 'opacity';
  return null;
}

/** Largest power of two ≤ value (and ≤ max). */
export function floorPowerOfTwo(value: number, max = 2048): number {
  let size = 1;
  while (size * 2 <= value && size * 2 <= max) size *= 2;
  return size;
}
