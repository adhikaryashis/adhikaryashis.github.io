import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectDocument } from '@studio/asset-inspection';
import {
  buildCorruptGlb,
  buildFixtureBinaries,
  createFixtureIO,
  DOCUMENT_FIXTURES,
  writeFixtures,
} from '../../support/fixtures/generate.ts';

describe('fixture GLBs', () => {
  const tmp = mkdtempSync(path.join(tmpdir(), 'studio-fixtures-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));

  it('writes every fixture under 100 KB', async () => {
    const written = await writeFixtures(tmp);
    expect(written.map((w) => w.file).sort()).toEqual(
      [...Object.keys(DOCUMENT_FIXTURES).map((n) => `${n}.glb`), 'corrupt.glb'].sort(),
    );
    for (const { file, bytes } of written) {
      expect(bytes).toBeLessThan(100 * 1024);
      expect(readFileSync(path.join(tmp, file)).byteLength).toBe(bytes);
    }
  });

  it('round-trips each document fixture through GLB with identical inspection results', async () => {
    const io = createFixtureIO();
    const binaries = await buildFixtureBinaries();
    for (const [name, build] of Object.entries(DOCUMENT_FIXTURES)) {
      const fromGlb = inspectDocument(await io.readBinary(binaries[`${name}.glb`]!));
      const inMemory = inspectDocument(build());
      expect(fromGlb.geometry, name).toEqual(inMemory.geometry);
      expect(fromGlb.materials, name).toEqual(inMemory.materials);
      expect(fromGlb.lods, name).toEqual(inMemory.lods);
      expect(
        fromGlb.textures.items.map((t) => [t.name, t.width, t.height, t.bytes]),
        name,
      ).toEqual(inMemory.textures.items.map((t) => [t.name, t.width, t.height, t.bytes]));
    }
  });

  it('keeps corrupt.glb unreadable', async () => {
    await expect(createFixtureIO().readBinary(buildCorruptGlb())).rejects.toThrow();
  });
});
