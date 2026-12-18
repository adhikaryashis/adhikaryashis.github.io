/**
 * glTF optimisation (gltf-transform 4.5): dedup, prune (keeping empty marker nodes such as
 * HOT_/DOOR_/LYR_), weld, layer-preserving GPU instancing, simplify (LOD1 ≈ 50 %, LOD2 ≈ 20 %),
 * per-tier texture resizing with KTX2 (KTX-Software `ktx` CLI) or a WebP fallback, and meshopt
 * compression with quantization.
 *
 *   ultra.glb  = LOD0 (full geometry, 4K hero textures)
 *   high.glb   = LOD0 (full geometry, high-tier textures)
 *   mobile.glb = LOD1 (simplified ≈ 50 %, balanced textures)
 *   light.glb  = LOD2 (≈ 20 %, 1K textures; first view while a richer tier streams)
 */
import { execFile } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { NodeIO, type Document, type Node, type Texture } from '@gltf-transform/core';
import {
  ALL_EXTENSIONS,
  EXTMeshGPUInstancing,
  EXTTextureWebP,
  KHRTextureBasisu,
} from '@gltf-transform/extensions';
import { dedup, listTextureSlots, meshopt, prune, simplify, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import type { TierBudget } from '@studio/asset-schema';
import {
  resolveRole,
  targetSize,
  ktxArgs,
  ktxLightmapArgs,
  type TextureRole,
  type TierPlan,
} from './plan.ts';

const run = promisify(execFile);

/**
 * Encodes run three at a time. Each ktx encode uses 4 threads (plan.ts), so this fills a
 * 12-thread CPU while keeping peak RAM to about three decoded textures.
 */
const ENCODE_CONCURRENCY = 3;

/** Runs fn over items with at most limit calls in flight; resolves when all have settled. */
export async function mapLimit<T>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const index = next++;
      await fn(items[index] as T, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export async function createIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
}

/**
 * Like gltf-transform's instance(), but batches stay inside their parent node (LYR_<layer>)
 * so exploded views keep working. Only parents with an identity world transform are batched.
 */
export function instanceWithinParents(doc: Document, min = 2): number {
  const extension = doc.createExtension(EXTMeshGPUInstancing);
  let batches = 0;
  for (const scene of doc.getRoot().listScenes()) {
    const groups = new Map<string, { parent: Node; nodes: Node[] }>();
    scene.traverse((node) => {
      const mesh = node.getMesh();
      const parent = node.getParentNode();
      if (
        !mesh ||
        !parent ||
        node.listChildren().length ||
        node.getExtension('EXT_mesh_gpu_instancing')
      )
        return;
      if (!isIdentity(parent.getWorldMatrix())) return;
      const key = `${doc.getRoot().listMeshes().indexOf(mesh)}:${doc.getRoot().listNodes().indexOf(parent)}`;
      const group = groups.get(key) ?? { parent, nodes: [] };
      group.nodes.push(node);
      groups.set(key, group);
    });
    for (const { parent, nodes } of groups.values()) {
      if (nodes.length < min) continue;
      const mesh = nodes[0]!.getMesh()!;
      const count = nodes.length;
      const buffer = doc.getRoot().listBuffers()[0];
      const translation = doc
        .createAccessor()
        .setType('VEC3')
        .setArray(new Float32Array(count * 3));
      const rotation = doc
        .createAccessor()
        .setType('VEC4')
        .setArray(new Float32Array(count * 4));
      const scale = doc
        .createAccessor()
        .setType('VEC3')
        .setArray(new Float32Array(count * 3));
      if (buffer) [translation, rotation, scale].forEach((a) => a.setBuffer(buffer));
      nodes.forEach((node, i) => {
        translation.setElement(i, node.getTranslation());
        rotation.setElement(i, node.getRotation());
        scale.setElement(i, node.getScale());
      });
      const batch = extension
        .createInstancedMesh()
        .setAttribute('TRANSLATION', translation)
        .setAttribute('ROTATION', rotation)
        .setAttribute('SCALE', scale);
      const batchNode = doc
        .createNode(`${mesh.getName() || 'mesh'}_instances`)
        .setMesh(mesh)
        .setExtension('EXT_mesh_gpu_instancing', batch);
      parent.addChild(batchNode);
      for (const node of nodes) node.dispose();
      batches++;
    }
  }
  if (batches === 0) extension.dispose();
  return batches;
}

function isIdentity(matrix: ArrayLike<number>): boolean {
  for (let i = 0; i < 16; i++) {
    const expected = i % 5 === 0 ? 1 : 0;
    if (Math.abs(matrix[i]! - expected) > 1e-6) return false;
  }
  return true;
}

export interface TextureOutcome {
  ktx2: number;
  webp: number;
  failures: string[];
}

function textureRole(texture: Texture): TextureRole {
  return resolveRole(listTextureSlots(texture));
}

/** Resizes every texture for the tier and encodes it as KTX2 (ktx CLI) or WebP (fallback). */
export async function processTextures(
  doc: Document,
  plan: TierPlan,
  ktx: string | null,
  workDir: string,
): Promise<TextureOutcome> {
  const outcome: TextureOutcome = { ktx2: 0, webp: 0, failures: [] };
  await mkdir(workDir, { recursive: true });
  const textures = doc.getRoot().listTextures();
  await mapLimit(textures, ENCODE_CONCURRENCY, async (texture, index) => {
    const image = texture.getImage();
    if (!image || image.byteLength === 0) return;
    const role = textureRole(texture);
    const meta = await sharp(image).metadata();
    const [width, height] = targetSize(meta.width ?? 1, meta.height ?? 1, plan.maxSize[role]);
    const resized = sharp(image).resize(width, height, { fit: 'fill', kernel: 'lanczos3' });
    if (ktx) {
      const input = path.join(workDir, `t${index}.png`);
      const output = path.join(workDir, `t${index}.ktx2`);
      await writeFile(input, await resized.clone().png().toBuffer());
      try {
        await run(ktx, ktxArgs(role, input, output), {
          windowsHide: true,
          maxBuffer: 16 * 1024 * 1024,
        });
        texture.setImage(new Uint8Array(await readFile(output))).setMimeType('image/ktx2');
        texture.setURI(texture.getURI().replace(/\.(png|jpe?g|webp)$/i, '.ktx2'));
        outcome.ktx2++;
        return;
      } catch (error) {
        outcome.failures.push(
          `${texture.getName() || `texture-${index}`}: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`,
        );
      }
    }
    const webp = await resized.webp({ quality: role === 'color' ? 85 : 92, effort: 5 }).toBuffer();
    texture.setImage(new Uint8Array(webp)).setMimeType('image/webp');
    texture.setURI(texture.getURI().replace(/\.(png|jpe?g)$/i, '.webp'));
    outcome.webp++;
  });
  outcome.failures.sort();
  if (outcome.ktx2 > 0) doc.createExtension(KHRTextureBasisu).setRequired(true);
  if (outcome.webp > 0) doc.createExtension(EXTTextureWebP).setRequired(true);
  return outcome;
}

const SRGB_LUT = (() => {
  const lut = new Uint8Array(65536);
  for (let i = 0; i < lut.length; i++) {
    const v = i / 65535;
    const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    lut[i] = Math.round(Math.min(1, Math.max(0, srgb)) * 255);
  }
  return lut;
})();

/** 16-bit linear samples (native-endian buffer) → 8-bit sRGB-encoded samples. */
export function linearToSrgb8(linear16: Buffer): Buffer {
  const samples = new Uint16Array(linear16.buffer, linear16.byteOffset, linear16.byteLength / 2);
  const out = Buffer.alloc(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = SRGB_LUT[samples[i] as number] as number;
  return out;
}

const LIGHTMAP = /^([a-z0-9-]+)-(day|night)\.png$/;

/**
 * Converts the baked ray-traced lightmaps (exports/<id>/<v>/lightmaps/<layer>-<preset>.png,
 * 16-bit linear) into sRGB-encoded 8-bit GPU-compressed files next to the optimized GLBs. Returns the written file names.
 */
export async function convertLightmaps(
  sourceDir: string,
  outDir: string,
  ktx: string | null,
  maxEdge: number,
  workDir: string,
): Promise<string[]> {
  let names: string[];
  try {
    names = (await readdir(sourceDir)).filter((name) => LIGHTMAP.test(name)).sort();
  } catch {
    return [];
  }
  await mkdir(outDir, { recursive: true });
  await mkdir(workDir, { recursive: true });
  const written: string[] = [];
  await mapLimit(names, ENCODE_CONCURRENCY, async (name) => {
    const source = path.join(sourceDir, name);
    const meta = await sharp(source).metadata();
    const [width, height] = targetSize(meta.width ?? 1, meta.height ?? 1, maxEdge);
    // Resize in linear 16-bit, then apply the sRGB curve once while quantising to 8 bits.
    const { data, info } = await sharp(source)
      .resize(width, height, { fit: 'fill', kernel: 'lanczos3' })
      .toColourspace('rgb16')
      .raw({ depth: 'ushort' })
      .toBuffer({ resolveWithObject: true });
    const encoded = sharp(linearToSrgb8(data), {
      raw: { width: info.width, height: info.height, channels: info.channels },
    });
    const base = name.replace(/\.png$/, '');
    if (ktx) {
      const input = path.join(workDir, `${base}.png`);
      await writeFile(input, await encoded.clone().png().toBuffer());
      try {
        await run(ktx, ktxLightmapArgs(input, path.join(outDir, `${base}.ktx2`)), {
          windowsHide: true,
          maxBuffer: 16 * 1024 * 1024,
        });
        written.push(`${base}.ktx2`);
        return;
      } catch {
        // fall through to WebP
      }
    }
    await writeFile(
      path.join(outDir, `${base}.webp`),
      await encoded.webp({ quality: 92, effort: 5 }).toBuffer(),
    );
    written.push(`${base}.webp`);
  });
  return written.sort();
}

/** Appends _LOD<n> to mesh names (node names stay untouched for the runtime). */
export function tagLod(doc: Document, level: number): void {
  for (const mesh of doc.getRoot().listMeshes()) {
    const base = mesh.getName().replace(/_LOD[0-2]$/, '') || 'mesh';
    mesh.setName(`${base}_LOD${level}`);
  }
}

export interface TierOutput {
  bytes: Uint8Array;
  textures: TextureOutcome;
  instancedBatches: number;
}

/** Runs the whole chain for one tier on a fresh copy of the exported GLB. */
export async function optimizeTier(
  io: NodeIO,
  source: Uint8Array,
  plan: TierPlan,
  ktx: string | null,
  workDir: string,
): Promise<TierOutput> {
  const doc = await io.readBinary(source);
  if (plan.dropNormalMaps) {
    for (const material of doc.getRoot().listMaterials()) material.setNormalTexture(null);
  }
  await doc.transform(
    dedup(),
    // keepAttributes: TEXCOORD_1 carries the baked-lightmap UVs, which no material references.
    prune({ keepLeaves: true, keepAttributes: true, keepSolidTextures: false }),
    weld(),
  );
  if (plan.simplifyRatio < 1) {
    await doc.transform(
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: plan.simplifyRatio,
        error: plan.simplifyError ?? 0.002,
        lockBorder: true,
      }),
    );
  }
  const instancedBatches = instanceWithinParents(doc);
  tagLod(doc, plan.lodLevel);
  const textures = await processTextures(doc, plan, ktx, workDir);
  await doc.transform(
    prune({ keepLeaves: true, keepAttributes: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const bytes = await io.writeBinary(doc);
  return { bytes, textures, instancedBatches };
}

export async function cleanWorkDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

export type { TierBudget };
