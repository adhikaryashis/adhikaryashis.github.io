/**
 * npm run asset:source [-- --material <id|hdri-<preset>|model-<key>>] [--force]
 *
 * Downloads the CC0 texture sets, HDRIs and models listed in assets/materials/sources.json:
 *   textures → assets/source/textures/<material>/{baseColor,normal,orm}.jpg
 *              (alpha sets: baseColor.png with the opacity map in its alpha channel)
 *   HDRIs    → assets/source/hdri/<preset>/{2k,1k}.hdr
 *   models   → assets/source/models/<key>/<assetId>.gltf (+ .bin and textures/, Poly Haven glTF)
 * and records provenance in assets/source/LICENSES.json. Only CC0 providers are accepted.
 */
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { unzipSync } from 'fflate';
import { fileRecord, readJson, writeJsonAtomic } from '../pipeline/files.ts';
import { REPO_ROOT } from '../pipeline/paths.ts';
import { fetchBytes, fetchJson } from './http.ts';
import { CALIBRATION_NOTE, calibrateMaterial, loadLibrary } from './calibrate.ts';
import { packBaseColor, packBaseColorAlpha, packDataMap, packOrmChannels } from './pack.ts';
import {
  PROVIDERS,
  classifyAmbientCgEntry,
  licensesFileSchema,
  planAmbientCgDownload,
  planPolyHavenDownloads,
  planPolyHavenHdri,
  planPolyHavenModel,
  sourcesFileSchema,
  type AmbientCgDownload,
  type HdriEntry,
  type LicenseRecord,
  type LicensesFile,
  type ModelEntry,
  type PolyHavenFiles,
  type SourceEntry,
} from './sources.ts';

const SOURCES = path.join(REPO_ROOT, 'assets/materials/sources.json');
const LICENSES = path.join(REPO_ROOT, 'assets/source/LICENSES.json');
const TEXTURE_ROOT = path.join(REPO_ROOT, 'assets/source/textures');
const HDRI_ROOT = path.join(REPO_ROOT, 'assets/source/hdri');
const MODEL_ROOT = path.join(REPO_ROOT, 'assets/source/models');

const POLICY =
  'Only CC0-1.0 assets are accepted. Each entry records the provider, asset page, licence URL, verification method, retrieval date and SHA-256 of every derived file.';

interface Sourced {
  title: string;
  authors: string[];
  downloads: Array<{ url: string; bytes: number }>;
  written: string[];
}

async function save(dir: string, name: string, data: Buffer): Promise<string> {
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, name);
  await writeFile(file, data);
  return file;
}

interface PolyHavenInfo {
  name: string;
  authors?: Record<string, string>;
}

const polyHavenInfo = (id: string) =>
  fetchJson<PolyHavenInfo>(`https://api.polyhaven.com/info/${id}`);
const polyHavenFiles = (id: string) =>
  fetchJson<PolyHavenFiles>(`https://api.polyhaven.com/files/${id}`);

async function sourcePolyHaven(
  entry: SourceEntry,
  resolution: string,
  outDir: string,
): Promise<Sourced> {
  const [info, files] = await Promise.all([
    polyHavenInfo(entry.assetId),
    polyHavenFiles(entry.assetId),
  ]);
  const plan = planPolyHavenDownloads(files, resolution, entry.maps);
  const written: string[] = [];
  for (const item of plan) {
    const bytes = await fetchBytes(item.url);
    if (item.role === 'baseColor')
      written.push(await save(outDir, 'baseColor.jpg', await packBaseColor(bytes)));
    if (item.role === 'normal')
      written.push(await save(outDir, 'normal.jpg', await packDataMap(bytes)));
    if (item.role === 'arm') written.push(await save(outDir, 'orm.jpg', await packDataMap(bytes)));
  }
  return {
    title: info.name,
    authors: Object.keys(info.authors ?? {}),
    downloads: plan.map((p) => ({ url: p.url, bytes: p.bytes })),
    written,
  };
}

interface AmbientCgResponse {
  foundAssets: Array<{
    assetId: string;
    displayName?: string;
    downloadFolders: {
      default: { downloadFiletypeCategories: { zip: { downloads: AmbientCgDownload[] } } };
    };
  }>;
}

async function sourceAmbientCg(
  entry: SourceEntry,
  resolution: string,
  outDir: string,
): Promise<Sourced> {
  const response = await fetchJson<AmbientCgResponse>(
    `https://ambientcg.com/api/v2/full_json?id=${encodeURIComponent(entry.assetId)}&include=downloadData,displayData`,
  );
  const asset = response.foundAssets.find((a) => a.assetId === entry.assetId);
  if (!asset) throw new Error(`ambientCG asset ${entry.assetId} not found`);
  const plan = planAmbientCgDownload(
    asset.downloadFolders.default.downloadFiletypeCategories.zip.downloads,
    resolution,
  );
  const zip = unzipSync(await fetchBytes(plan.url));
  const maps: Partial<
    Record<'color' | 'normal' | 'roughness' | 'ao' | 'metalness' | 'opacity', Uint8Array>
  > = {};
  for (const [name, data] of Object.entries(zip)) {
    const role = classifyAmbientCgEntry(name);
    if (role) maps[role] = data;
  }
  const written: string[] = [];
  if (entry.maps.includes('baseColor')) {
    if (!maps.color) throw new Error(`${entry.assetId}: no colour map`);
    if (entry.alpha) {
      if (!maps.opacity) throw new Error(`${entry.assetId}: no opacity map`);
      written.push(
        await save(outDir, 'baseColor.png', await packBaseColorAlpha(maps.color, maps.opacity)),
      );
    } else {
      written.push(await save(outDir, 'baseColor.jpg', await packBaseColor(maps.color)));
    }
  }
  if (entry.maps.includes('normal')) {
    if (!maps.normal) throw new Error(`${entry.assetId}: no OpenGL normal map`);
    written.push(await save(outDir, 'normal.jpg', await packDataMap(maps.normal)));
  }
  if (entry.maps.includes('orm')) {
    if (!maps.roughness) throw new Error(`${entry.assetId}: no roughness map`);
    const orm = await packOrmChannels(
      { ao: maps.ao ?? null, roughness: maps.roughness, metalness: maps.metalness ?? null },
      { metalness: entry.metalness },
    );
    written.push(await save(outDir, 'orm.jpg', orm));
  }
  return {
    title: asset.displayName ?? entry.assetId,
    authors: ['ambientCG'],
    downloads: [{ url: plan.url, bytes: plan.bytes }],
    written,
  };
}

async function sourceHdri(entry: HdriEntry): Promise<Sourced> {
  const [info, files] = await Promise.all([
    polyHavenInfo(entry.assetId),
    polyHavenFiles(entry.assetId),
  ]);
  const plan = planPolyHavenHdri(files);
  const written: string[] = [];
  for (const item of plan) {
    const bytes = await fetchBytes(item.url);
    if (bytes.length !== item.bytes)
      throw new Error(`${item.url}: expected ${item.bytes} bytes, got ${bytes.length}`);
    written.push(
      await save(path.join(HDRI_ROOT, entry.preset), `${item.resolution}.hdr`, Buffer.from(bytes)),
    );
  }
  return {
    title: info.name,
    authors: Object.keys(info.authors ?? {}),
    downloads: plan.map((p) => ({ url: p.url, bytes: p.bytes })),
    written,
  };
}

async function sourceModel(entry: ModelEntry): Promise<Sourced> {
  const [info, files] = await Promise.all([
    polyHavenInfo(entry.assetId),
    polyHavenFiles(entry.assetId),
  ]);
  const plan = planPolyHavenModel(files, entry.assetId, entry.resolution);
  const dir = path.join(MODEL_ROOT, entry.key);
  const written: string[] = [];
  for (const item of plan) {
    const bytes = await fetchBytes(item.url);
    if (bytes.length !== item.bytes)
      throw new Error(`${item.url}: expected ${item.bytes} bytes, got ${bytes.length}`);
    const relative = item.relativePath ?? path.basename(item.url);
    written.push(
      await save(
        path.join(dir, path.dirname(relative)),
        path.basename(relative),
        Buffer.from(bytes),
      ),
    );
  }
  return {
    title: info.name,
    authors: Object.keys(info.authors ?? {}),
    downloads: plan.map((p) => ({ url: p.url, bytes: p.bytes })),
    written,
  };
}

function licenseRecord(
  key: string,
  kind: 'texture' | 'hdri' | 'model',
  providerId: keyof typeof PROVIDERS,
  assetId: string,
  result: Sourced,
  files: LicenseRecord['files'],
): LicenseRecord {
  const provider = PROVIDERS[providerId];
  return {
    material: key,
    kind,
    provider: provider.name,
    assetId,
    title: result.title,
    authors: result.authors,
    license: provider.license,
    licenseUrl: provider.licenseUrl,
    sourceUrl: provider.assetUrl(assetId),
    verification: `Resolved through the official ${provider.name} API; ${provider.name} publishes every asset under CC0-1.0 (${provider.licenseUrl}).`,
    retrievedAt: new Date().toISOString(),
    downloads: result.downloads,
    files,
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { material: { type: 'string' }, force: { type: 'boolean', default: false } },
  });
  const config = sourcesFileSchema.parse(await readJson(SOURCES));
  const library = await loadLibrary(REPO_ROOT);
  const existing: LicensesFile = existsSync(LICENSES)
    ? licensesFileSchema.parse(await readJson(LICENSES))
    : { schemaVersion: 1, policy: POLICY, assets: [] };
  const records = new Map(existing.assets.map((a) => [a.material, a]));
  const failures: string[] = [];

  const jobs: Array<{
    key: string;
    dir: string;
    label: string;
    run: () => Promise<LicenseRecord>;
  }> = [
    ...config.sources.map((entry) => ({
      key: entry.material,
      dir: path.join(TEXTURE_ROOT, entry.material),
      label: `${PROVIDERS[entry.provider].name} ${entry.assetId}`,
      run: async () => {
        const dir = path.join(TEXTURE_ROOT, entry.material);
        const result =
          entry.provider === 'polyhaven'
            ? await sourcePolyHaven(entry, config.resolution, dir)
            : await sourceAmbientCg(entry, config.resolution, dir);
        const definition = library.find((m) => m.id === entry.material);
        if (definition) await calibrateMaterial(dir, definition);
        const files = await Promise.all(result.written.map((file) => fileRecord(file)));
        return {
          ...licenseRecord(entry.material, 'texture', entry.provider, entry.assetId, result, files),
          derivation: CALIBRATION_NOTE,
        };
      },
    })),
    ...config.hdris.map((entry) => ({
      key: `hdri-${entry.preset}`,
      dir: path.join(HDRI_ROOT, entry.preset),
      label: `Poly Haven ${entry.assetId}`,
      run: async () => {
        const result = await sourceHdri(entry);
        const files = await Promise.all(result.written.map((file) => fileRecord(file)));
        return licenseRecord(
          `hdri-${entry.preset}`,
          'hdri',
          'polyhaven',
          entry.assetId,
          result,
          files,
        );
      },
    })),
    ...config.models.map((entry) => ({
      key: `model-${entry.key}`,
      dir: path.join(MODEL_ROOT, entry.key),
      label: `Poly Haven model ${entry.assetId} (${entry.resolution})`,
      run: async () => {
        const result = await sourceModel(entry);
        const files = await Promise.all(result.written.map((file) => fileRecord(file)));
        return {
          ...licenseRecord(
            `model-${entry.key}`,
            'model',
            'polyhaven',
            entry.assetId,
            result,
            files,
          ),
          derivation: `Poly Haven glTF at ${entry.resolution}, stored unmodified. The Blender build imports it, decimates it to the studio triangle budget and scales it to the layout size.`,
        };
      },
    })),
  ];

  for (const job of jobs) {
    if (values.material && values.material !== job.key) continue;
    if (records.has(job.key) && !values.force && existsSync(job.dir)) {
      console.log(`✓ ${job.key} (already sourced — use --force to refresh)`);
      continue;
    }
    console.log(`↓ ${job.key} ← ${job.label}`);
    try {
      records.set(job.key, await job.run());
      await writeJsonAtomic(
        LICENSES,
        licensesFileSchema.parse({
          schemaVersion: 1,
          policy: POLICY,
          assets: [...records.values()],
        }),
      );
    } catch (error) {
      failures.push(`${job.key}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(`✗ ${job.key}: ${String(error)}`);
    }
  }

  const total = [...records.values()].flatMap((r) => r.files).reduce((sum, f) => sum + f.bytes, 0);
  console.log(`Sources: ${records.size} records, ${(total / 1024 / 1024).toFixed(1)} MiB`);
  if (failures.length) {
    console.error(`${failures.length} source(s) failed:\n  ${failures.join('\n  ')}`);
    process.exitCode = 1;
  }
}

await main();
