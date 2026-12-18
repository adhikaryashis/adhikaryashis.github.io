/**
 * Texture calibration: shifts each sourced map so its MEAN matches the material library's
 * physical parameters, while keeping the texture's detail (variation around the mean):
 *   baseColor: mean × pbr.color (tint) ≈ swatch   (computed in linear light)
 *   orm.G:     mean roughness = pbr.roughness
 * With calibrated maps, glTF factors stay 1 (factor × texture = library value on average).
 * Idempotent: a calibrated map has a zero offset. Also runnable standalone:
 *   node automation/src/sourcing/calibrate.ts   (re-calibrates assets/source/textures and updates LICENSES.json hashes)
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { materialLibrarySchema, type MaterialDefinition } from '@studio/asset-schema';

export const CALIBRATION_NOTE =
  'Resized/packed to baseColor.jpg, normal.jpg, orm.jpg; base colour and roughness means calibrated to assets/materials/library.json (automation/src/sourcing/calibrate.ts).';

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

export function hexToRgb255(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
}

/** Target mean (sRGB 0–255) of a base-colour map so that map × tint ≈ swatch. */
export function baseColorTarget(swatch: string, tint: string): [number, number, number] {
  const s = hexToRgb255(swatch);
  const t = hexToRgb255(tint);
  return s.map((value, i) => {
    const linear = Math.min(
      1,
      srgbToLinear(value / 255) / Math.max(1e-4, srgbToLinear(t[i]! / 255)),
    );
    return Math.round(linearToSrgb(linear) * 255);
  }) as [number, number, number];
}

/** Per-channel offsets (sRGB 0–255) moving `mean` onto `target`; |offset| < 1 counts as calibrated. */
export function channelOffsets(mean: number[], target: number[]): number[] {
  return target.map((value, i) => {
    const offset = value - (mean[i] ?? value);
    return Math.abs(offset) < 1 ? 0 : Math.round(offset);
  });
}

async function means(file: string): Promise<number[]> {
  const stats = await sharp(await readFile(file)).stats();
  return stats.channels.slice(0, 3).map((c) => c.mean);
}

async function applyOffsets(
  file: string,
  offsets: number[],
  quality: number,
  dataMap: boolean,
): Promise<boolean> {
  if (offsets.every((o) => o === 0)) return false;
  const output = await sharp(await readFile(file))
    .removeAlpha()
    .linear([1, 1, 1], offsets)
    .jpeg(dataMap ? { quality, chromaSubsampling: '4:4:4' } : { quality, mozjpeg: true })
    .toBuffer();
  await writeFile(file, output);
  return true;
}

export interface CalibrationResult {
  material: string;
  changed: string[];
}

export async function calibrateMaterial(
  dir: string,
  definition: MaterialDefinition,
): Promise<CalibrationResult> {
  const changed: string[] = [];
  const baseColor = path.join(dir, 'baseColor.jpg');
  if (existsSync(baseColor)) {
    const target = baseColorTarget(definition.swatch, definition.pbr.color);
    if (await applyOffsets(baseColor, channelOffsets(await means(baseColor), target), 90, false))
      changed.push(baseColor);
  }
  const orm = path.join(dir, 'orm.jpg');
  if (existsSync(orm)) {
    const mean = await means(orm);
    const target = [mean[0]!, definition.pbr.roughness * 255, definition.pbr.metalness * 255];
    if (await applyOffsets(orm, channelOffsets(mean, target), 95, true)) changed.push(orm);
  }
  return { material: definition.id, changed };
}

export async function loadLibrary(root: string): Promise<MaterialDefinition[]> {
  return materialLibrarySchema.parse(
    JSON.parse(await readFile(path.join(root, 'assets/materials/library.json'), 'utf8')),
  );
}

if (import.meta.main) {
  const { REPO_ROOT } = await import('../pipeline/paths.ts');
  const { fileRecord, readJson, writeJsonAtomic } = await import('../pipeline/files.ts');
  const { licensesFileSchema } = await import('./sources.ts');
  const library = await loadLibrary(REPO_ROOT);
  const licensesFile = path.join(REPO_ROOT, 'assets/source/LICENSES.json');
  const licenses = licensesFileSchema.parse(await readJson(licensesFile));
  for (const definition of library) {
    const dir = path.join(REPO_ROOT, 'assets/source/textures', definition.id);
    if (!existsSync(dir)) continue;
    const result = await calibrateMaterial(dir, definition);
    console.log(
      `${definition.id}: ${result.changed.length ? `calibrated ${result.changed.map((f) => path.basename(f)).join(', ')}` : 'already calibrated'}`,
    );
    const record = licenses.assets.find(
      (a) => a.material === definition.id && a.kind === 'texture',
    );
    if (record) {
      record.files = await Promise.all(
        record.files.map(async (f) => fileRecord(path.join(REPO_ROOT, ...f.path.split('/')))),
      );
      record.derivation = CALIBRATION_NOTE;
    }
  }
  await writeJsonAtomic(licensesFile, licensesFileSchema.parse(licenses));
}
