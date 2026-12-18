/**
 * Publishing an APPROVED environment version (owner-only: `npm run asset:publish`).
 *
 * Refuses unless: the record is "approved" with technical AND visual approval of the current
 * optimized checksum, the files on disk still match the recorded checksums, and the immutable
 * target folder apps/web/public/environments/<id>/<version>/ does not exist yet.
 * Then copies high.glb / mobile.glb (+ posters) and updates
 * apps/web/src/content/environments.published.json (public subset only).
 */
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  EMPTY_PUBLISHED_MANIFEST,
  publishReadiness,
  publishedManifestSchema,
  type AssetRecord,
  type EnvironmentDefinition,
  type PublishedEnvironment,
  type PublishedManifest,
} from '@studio/asset-schema';
import { readJson, sha256File, writeJsonAtomic } from '../pipeline/files.ts';
import { REPO_ROOT, fromRepoPath } from '../pipeline/paths.ts';

export const PUBLISHED_MANIFEST = 'apps/web/src/content/environments.published.json';

export function publicDir(id: string, version: string): string {
  return `/environments/${id}/${version}/`;
}

export function publicFolder(id: string, version: string): string {
  return `apps/web/public/environments/${id}/${version}`;
}

export interface PublishCheck {
  ok: boolean;
  reasons: string[];
}

/** Every reason publishing must be refused (pure: inputs are already-read facts). */
export function checkPublish(
  record: AssetRecord,
  env: Pick<EnvironmentDefinition, 'id' | 'version'>,
  facts: { highSha256: string | null; mobileSha256: string | null; targetExists: boolean },
): PublishCheck {
  const reasons = [...publishReadiness(record).reasons];
  if (record.assetId !== env.id || record.version !== env.version) {
    reasons.push(
      `Record ${record.assetId}@${record.version} does not match environment.json ${env.id}@${env.version}.`,
    );
  }
  if (record.optimized) {
    if (facts.highSha256 !== record.optimized.high.sha256)
      reasons.push('high.glb on disk does not match the approved checksum.');
    if (facts.mobileSha256 !== record.optimized.mobile.sha256)
      reasons.push('mobile.glb on disk does not match the recorded checksum.');
  }
  if (facts.targetExists)
    reasons.push(
      `${publicFolder(env.id, env.version)}/ already exists; published versions are immutable (bump the version).`,
    );
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}

/** Public manifest entry: the strict public subset of the environment definition. */
export function publishedEntry(
  env: EnvironmentDefinition,
  files: { highBytes: number; mobileBytes: number; lightBytes?: number; ultraBytes?: number },
  posters: Array<{ presetId: string; file: string }>,
  media: Array<{
    file: string;
    bytes: number;
    type: 'video/webm' | 'video/mp4';
    width: number;
  }> = [],
  lightmaps: string[] = [],
): PublishedEnvironment {
  const dir = publicDir(env.id, env.version);
  return {
    id: env.id,
    version: env.version,
    kind: env.kind,
    title: env.title,
    summary: env.summary,
    disclosure: env.disclosure,
    category: env.category,
    files: {
      high: { url: `${dir}high.glb`, bytes: files.highBytes },
      mobile: { url: `${dir}mobile.glb`, bytes: files.mobileBytes },
      ...(files.lightBytes ? { light: { url: `${dir}light.glb`, bytes: files.lightBytes } } : {}),
      ...(files.ultraBytes ? { ultra: { url: `${dir}ultra.glb`, bytes: files.ultraBytes } } : {}),
    },
    lightmaps: lightmaps.flatMap((name) => {
      const match = /^([a-z0-9-]+)-(day|night)\.(ktx2|webp)$/.exec(name);
      return match
        ? [
            {
              layer: match[1]!,
              preset: match[2] as 'day' | 'night',
              url: `${dir}lightmaps/${name}`,
            },
          ]
        : [];
    }),
    media: media.map((item) => ({
      kind: 'flythrough' as const,
      url: `${dir}${path.posix.basename(item.file)}`,
      bytes: item.bytes,
      type: item.type,
      width: item.width,
    })),
    dimensions: env.dimensions,
    layers: env.layers,
    materialSlots: env.materialSlots,
    lighting: {
      presets: env.lighting.presets,
      default: env.lighting.default,
      assets: env.lighting.presets.map((presetId) => {
        const poster = posters.find((p) => p.presetId === presetId);
        return {
          presetId,
          hdr: null,
          lightmap: null,
          poster: poster ? `${dir}${path.posix.basename(poster.file)}` : null,
        };
      }),
    },
    viewpoints: env.viewpoints,
    defaultViewpoint: env.defaultViewpoint,
    orbit: env.orbit,
    hotspots: env.hotspots,
    alternatives: env.alternatives,
    connections: env.connections,
  };
}

/** Replaces (or adds) the environment's single live entry; validates the result (incl. leak scan). */
export function mergeManifest(
  manifest: PublishedManifest,
  entry: PublishedEnvironment,
): PublishedManifest {
  const environments = [...manifest.environments.filter((e) => e.id !== entry.id), entry].sort(
    (a, b) => a.id.localeCompare(b.id),
  );
  return publishedManifestSchema.parse({ schemaVersion: 1, environments });
}

export interface PublishResult {
  folder: string;
  copied: string[];
  manifest: string;
  entry: PublishedEnvironment;
}

export async function publishEnvironment(
  record: AssetRecord,
  env: EnvironmentDefinition,
  root: string = REPO_ROOT,
): Promise<PublishResult> {
  const folder = publicFolder(env.id, env.version);
  const target = fromRepoPath(folder, root);
  const high = record.optimized ? fromRepoPath(record.optimized.high.path, root) : null;
  const mobile = record.optimized ? fromRepoPath(record.optimized.mobile.path, root) : null;
  const check = checkPublish(record, env, {
    highSha256: high && existsSync(high) ? await sha256File(high) : null,
    mobileSha256: mobile && existsSync(mobile) ? await sha256File(mobile) : null,
    targetExists: existsSync(target),
  });
  if (!check.ok || !high || !mobile || !record.optimized) {
    throw new Error(
      `Refusing to publish ${env.id}@${env.version}:\n- ${check.reasons.join('\n- ')}`,
    );
  }
  await mkdir(target, { recursive: true });
  const copied: string[] = [];
  await copyFile(high, path.join(target, 'high.glb'));
  copied.push(`${folder}/high.glb`);
  await copyFile(mobile, path.join(target, 'mobile.glb'));
  copied.push(`${folder}/mobile.glb`);
  // Optional adaptive tiers: copied only when the file on disk matches its recorded checksum.
  const extraBytes: { lightBytes?: number; ultraBytes?: number } = {};
  for (const tier of ['light', 'ultra'] as const) {
    const fileRecord = record.optimized[tier];
    if (!fileRecord) continue;
    const source = fromRepoPath(fileRecord.path, root);
    if (!existsSync(source) || (await sha256File(source)) !== fileRecord.sha256) continue;
    await copyFile(source, path.join(target, `${tier}.glb`));
    copied.push(`${folder}/${tier}.glb`);
    extraBytes[`${tier}Bytes`] = fileRecord.bytes;
  }
  const media = await copyFlythroughs(env, target, folder, copied, root);
  // Baked lightmaps live next to the optimized GLBs; the GLB's extras name them by layer.
  const lightmapDir = path.join(path.dirname(high), 'lightmaps');
  const lightmaps: string[] = [];
  if (existsSync(lightmapDir)) {
    await mkdir(path.join(target, 'lightmaps'), { recursive: true });
    for (const name of (await readdir(lightmapDir)).sort()) {
      if (!/\.(ktx2|webp)$/.test(name)) continue;
      await copyFile(path.join(lightmapDir, name), path.join(target, 'lightmaps', name));
      copied.push(`${folder}/lightmaps/${name}`);
      lightmaps.push(name);
    }
  }
  const posters: Array<{ presetId: string; file: string }> = [];
  for (const poster of record.posters) {
    const source = fromRepoPath(poster.file.path, root);
    if (!existsSync(source) || (await sha256File(source)) !== poster.file.sha256) continue;
    const name = path.posix.basename(poster.file.path);
    await copyFile(source, path.join(target, name));
    copied.push(`${folder}/${name}`);
    posters.push({ presetId: poster.presetId, file: poster.file.path });
  }
  const manifestFile = fromRepoPath(PUBLISHED_MANIFEST, root);
  const current = existsSync(manifestFile)
    ? publishedManifestSchema.parse(await readJson(manifestFile))
    : EMPTY_PUBLISHED_MANIFEST;
  const entry = publishedEntry(
    env,
    {
      highBytes: record.optimized.high.bytes,
      mobileBytes: record.optimized.mobile.bytes,
      ...extraBytes,
    },
    posters,
    media,
    lightmaps,
  );
  await writeJsonAtomic(manifestFile, mergeManifest(current, entry));
  return { folder, copied, manifest: PUBLISHED_MANIFEST, entry };
}

const FLYTHROUGH = /^flythrough-(\d+)\.(webm|mp4)$/;

/** Copies the rendered fly-through loops (assets/renders/<id>/<version>/flythrough-<h>.<ext>). */
async function copyFlythroughs(
  env: EnvironmentDefinition,
  target: string,
  folder: string,
  copied: string[],
  root: string,
): Promise<
  Array<{ file: string; bytes: number; type: 'video/webm' | 'video/mp4'; width: number }>
> {
  const dir = fromRepoPath(`assets/renders/${env.id}/${env.version}`, root);
  if (!existsSync(dir)) return [];
  const media: Array<{
    file: string;
    bytes: number;
    type: 'video/webm' | 'video/mp4';
    width: number;
  }> = [];
  for (const name of (await readdir(dir)).sort()) {
    const match = FLYTHROUGH.exec(name);
    if (!match) continue;
    const source = path.join(dir, name);
    await copyFile(source, path.join(target, name));
    copied.push(`${folder}/${name}`);
    const height = Number(match[1]);
    media.push({
      file: name,
      bytes: (await stat(source)).size,
      type: match[2] === 'webm' ? 'video/webm' : 'video/mp4',
      width: Math.round((height * 16) / 9),
    });
  }
  return media;
}
