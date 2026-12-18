import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyLifecycleEvent,
  createAssetRecord,
  publishedManifestSchema,
  type AssetRecord,
} from '@studio/asset-schema';
import { sha256 } from '../../../automation/src/pipeline/files.ts';
import {
  PUBLISHED_MANIFEST,
  checkPublish,
  mergeManifest,
  publicDir,
  publicFolder,
  publishEnvironment,
  publishedEntry,
} from '../../../automation/src/publish/publish.ts';
import { roomEnvironment } from './env-fixture.ts';

const env = roomEnvironment();
const at = '2026-12-16T10:00:00.000Z';
const HIGH = new Uint8Array([1, 2, 3]);
const MOBILE = new Uint8Array([4, 5]);
const POSTER = new Uint8Array([9, 9]);
const file = (p: string, data: Uint8Array) => ({
  path: p,
  sha256: sha256(data),
  bytes: data.byteLength,
});

function record(stage: 'validated' | 'approved'): AssetRecord {
  let r = createAssetRecord({
    assetId: env.id,
    version: env.version,
    kind: 'gallery',
    blendFile: 'assets/blender/studio.blend',
    scene: env.blender.scene,
    definition: 'assets/environments/valid-room/environment.json',
  });
  r = applyLifecycleEvent(r, {
    type: 'export',
    actor: 'automation',
    at,
    file: file('assets/exports/valid-room/1.0.0/valid-room.glb', HIGH),
  });
  r = applyLifecycleEvent(r, {
    type: 'optimize',
    actor: 'automation',
    at,
    high: file('assets/optimized/valid-room/1.0.0/high.glb', HIGH),
    mobile: file('assets/optimized/valid-room/1.0.0/mobile.glb', MOBILE),
    ktx2: true,
    geometryCompression: 'meshopt',
  });
  r = applyLifecycleEvent(r, {
    type: 'validate',
    actor: 'automation',
    at,
    summary: {
      status: 'passed',
      errors: 0,
      warnings: 0,
      report: 'assets/reports/valid-room/1.0.0/validation.json',
      at,
      checksum: sha256(HIGH),
    },
  });
  r = {
    ...r,
    posters: [
      {
        presetId: 'afternoon',
        file: file('assets/renders/valid-room/1.0.0/afternoon.jpg', POSTER),
      },
    ],
  };
  if (stage === 'approved') {
    r = applyLifecycleEvent(r, {
      type: 'approve',
      actor: 'Jane Reviewer',
      at,
      scope: 'both',
      checksum: sha256(HIGH),
      evidence: ['assets/renders/valid-room/1.0.0/afternoon.jpg'],
    });
  }
  return r;
}

const roots: string[] = [];
function tmpRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), 'studio-publish-'));
  roots.push(root);
  for (const [rel, data] of [
    ['assets/optimized/valid-room/1.0.0/high.glb', HIGH],
    ['assets/optimized/valid-room/1.0.0/mobile.glb', MOBILE],
    ['assets/renders/valid-room/1.0.0/afternoon.jpg', POSTER],
  ] as const) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), data);
  }
  return root;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('publish checks', () => {
  it('derives immutable public locations', () => {
    expect(publicDir('a', '1.0.0')).toBe('/environments/a/1.0.0/');
    expect(publicFolder('a', '1.0.0')).toBe('apps/web/public/environments/a/1.0.0');
  });

  it('refuses unapproved records', () => {
    const result = checkPublish(record('validated'), env, {
      highSha256: sha256(HIGH),
      mobileSha256: sha256(MOBILE),
      targetExists: false,
    });
    expect(result.ok).toBe(false);
    expect(result.reasons.join(' ')).toMatch(/Technical approval missing/);
  });

  it('refuses checksum drift, existing targets and version mismatches', () => {
    const approved = record('approved');
    expect(
      checkPublish(approved, env, {
        highSha256: sha256(HIGH),
        mobileSha256: sha256(MOBILE),
        targetExists: false,
      }).ok,
    ).toBe(true);
    const drift = checkPublish(approved, env, {
      highSha256: 'f'.repeat(64),
      mobileSha256: null,
      targetExists: true,
    });
    expect(drift.reasons).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/high.glb/),
        expect.stringMatching(/mobile.glb/),
        expect.stringMatching(/immutable/),
      ]),
    );
    expect(
      checkPublish(
        approved,
        { id: env.id, version: '2.0.0' },
        { highSha256: sha256(HIGH), mobileSha256: sha256(MOBILE), targetExists: false },
      ).ok,
    ).toBe(false);
  });

  it('builds a public-only manifest entry and merges one live version per id', () => {
    const entry = publishedEntry(env, { highBytes: 3, mobileBytes: 2 }, [
      { presetId: 'afternoon', file: 'assets/renders/valid-room/1.0.0/afternoon.jpg' },
    ]);
    expect(entry.files.high.url).toBe('/environments/valid-room/1.0.0/high.glb');
    expect(entry.lighting.assets.find((a) => a.presetId === 'afternoon')?.poster).toBe(
      '/environments/valid-room/1.0.0/afternoon.jpg',
    );
    expect(entry.lighting.assets.find((a) => a.presetId === 'night')?.poster).toBeNull();
    const merged = mergeManifest(mergeManifest({ schemaVersion: 1, environments: [] }, entry), {
      ...entry,
      title: 'Renamed',
    });
    expect(merged.environments).toHaveLength(1);
    expect(merged.environments[0]!.title).toBe('Renamed');
    expect(JSON.stringify(merged)).not.toMatch(/assets\/|sha256|reviewer/);
  });
});

describe('publishEnvironment (temporary repository)', () => {
  it('copies files into the immutable folder and writes the manifest', async () => {
    const root = tmpRoot();
    const result = await publishEnvironment(record('approved'), env, root);
    expect(result.copied).toEqual([
      'apps/web/public/environments/valid-room/1.0.0/high.glb',
      'apps/web/public/environments/valid-room/1.0.0/mobile.glb',
      'apps/web/public/environments/valid-room/1.0.0/afternoon.jpg',
    ]);
    const manifest = publishedManifestSchema.parse(
      JSON.parse(readFileSync(path.join(root, PUBLISHED_MANIFEST), 'utf8')),
    );
    expect(manifest.environments.map((e) => e.id)).toEqual(['valid-room']);
    await expect(publishEnvironment(record('approved'), env, root)).rejects.toThrow(/immutable/);
  });

  it('refuses unapproved assets without writing anything', async () => {
    const root = tmpRoot();
    await expect(publishEnvironment(record('validated'), env, root)).rejects.toThrow(
      /Refusing to publish/,
    );
    expect(existsSync(path.join(root, 'apps'))).toBe(false);
  });

  it('skips posters whose checksum no longer matches', async () => {
    const root = tmpRoot();
    writeFileSync(
      path.join(root, 'assets/renders/valid-room/1.0.0/afternoon.jpg'),
      new Uint8Array([0]),
    );
    const result = await publishEnvironment(record('approved'), env, root);
    expect(result.copied).toHaveLength(2);
    expect(result.entry.lighting.assets.every((a) => a.poster === null)).toBe(true);
  });
});
