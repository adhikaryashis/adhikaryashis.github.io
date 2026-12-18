import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectDocument } from '@studio/asset-inspection';
import {
  createIO,
  instanceWithinParents,
  optimizeTier,
  processTextures,
  tagLod,
} from '../../../automation/src/optimize/optimize.ts';
import { BASE_PLANS } from '../../../automation/src/optimize/plan.ts';
import { DOCUMENT_FIXTURES } from '../../support/fixtures/generate.ts';

const work = mkdtempSync(path.join(tmpdir(), 'studio-opt-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe('optimisation', () => {
  it('instances shared meshes inside their layer parent', () => {
    const doc = DOCUMENT_FIXTURES['valid-room']();
    expect(instanceWithinParents(doc)).toBe(1);
    const furniture = doc
      .getRoot()
      .listNodes()
      .find((n) => n.getName() === 'LYR_furniture')!;
    const batch = furniture.listChildren().find((n) => n.getExtension('EXT_mesh_gpu_instancing'));
    expect(batch?.getName()).toBe('Chair_instances');
    expect(
      doc
        .getRoot()
        .listNodes()
        .some((n) => n.getName() === 'Chair_A'),
    ).toBe(false);
    expect(instanceWithinParents(DOCUMENT_FIXTURES['missing-texture']())).toBe(0);
  });

  it('tags mesh names with the LOD level', () => {
    const doc = DOCUMENT_FIXTURES['valid-room']();
    tagLod(doc, 1);
    tagLod(doc, 2);
    expect(
      doc
        .getRoot()
        .listMeshes()
        .every((m) => /_LOD2$/.test(m.getName()) && !/_LOD1_/.test(m.getName())),
    ).toBe(true);
  });

  it('falls back to WebP when no ktx CLI is available', async () => {
    const doc = DOCUMENT_FIXTURES['valid-room']();
    const outcome = await processTextures(doc, BASE_PLANS.mobile, null, path.join(work, 'tex'));
    expect(outcome).toEqual({ ktx2: 0, webp: 1, failures: [] });
    expect(doc.getRoot().listTextures()[0]!.getMimeType()).toBe('image/webp');
    expect(
      doc
        .getRoot()
        .listExtensionsUsed()
        .map((e) => e.extensionName),
    ).toContain('EXT_texture_webp');
  });

  it('records KTX failures and still falls back', async () => {
    const doc = DOCUMENT_FIXTURES['valid-room']();
    const outcome = await processTextures(
      doc,
      BASE_PLANS.high,
      path.join(work, 'no-such-ktx.exe'),
      path.join(work, 'tex2'),
    );
    expect(outcome.ktx2).toBe(0);
    expect(outcome.webp).toBe(1);
    expect(outcome.failures).toHaveLength(1);
  });

  it('runs the whole tier chain (keeps marker nodes, meshopt-compresses)', async () => {
    const io = await createIO();
    const source = await io.writeBinary(DOCUMENT_FIXTURES['valid-room']());
    const out = await optimizeTier(io, source, BASE_PLANS.mobile, null, path.join(work, 'tier'));
    const doc = await io.readBinary(out.bytes);
    const names = doc
      .getRoot()
      .listNodes()
      .map((n) => n.getName());
    expect(names).toEqual(
      expect.arrayContaining([
        'CAM_overview',
        'HOT_sofa',
        'DOOR_other-room',
        'LYR_floor',
        'LGT_pendant_table',
      ]),
    );
    expect(
      doc
        .getRoot()
        .listExtensionsUsed()
        .map((e) => e.extensionName),
    ).toEqual(
      expect.arrayContaining([
        'EXT_meshopt_compression',
        'EXT_mesh_gpu_instancing',
        'KHR_mesh_quantization',
      ]),
    );
    // The fixture's single-colour texture is folded into a material factor by prune().
    expect(doc.getRoot().listTextures()).toHaveLength(0);
    expect(inspectDocument(doc).lods.levels.map((l) => l.level)).toEqual([1]);
    expect(out.instancedBatches).toBe(1);
  });
});
