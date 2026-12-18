import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_ENVIRONMENT_BUDGETS,
  DEFAULT_HERO_BUDGETS,
  materialDefinitionSchema,
} from '@studio/asset-schema';
import {
  baseColorTarget,
  calibrateMaterial,
  channelOffsets,
  hexToRgb255,
} from '../../../automation/src/sourcing/calibrate.ts';
import {
  budgetsFor,
  listEnvironmentIds,
  loadRecord,
  resolveEnvIds,
  saveRecord,
} from '../../../automation/src/pipeline/records.ts';
import { roomEnvironment } from './env-fixture.ts';

const dirs: string[] = [];
const tmp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-cal-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('texture calibration', () => {
  it('computes base-colour targets that cancel the tint', () => {
    expect(hexToRgb255('#ff8000')).toEqual([255, 128, 0]);
    expect(baseColorTarget('#808080', '#ffffff')).toEqual([128, 128, 128]);
    const target = baseColorTarget('#808080', '#808080');
    expect(target.every((c) => c === 255)).toBe(true);
    expect(channelOffsets([100, 200.4, 50], [120, 200, 40])).toEqual([20, 0, -10]);
  });

  it('shifts map means onto the library values and is idempotent', async () => {
    const dir = tmp();
    const raw = Buffer.alloc(16 * 16 * 3, 0);
    for (let i = 0; i < raw.length; i += 3) raw.set([100, 100, 100], i);
    await sharp(raw, { raw: { width: 16, height: 16, channels: 3 } })
      .jpeg({ quality: 100 })
      .toFile(path.join(dir, 'baseColor.jpg'));
    const orm = Buffer.alloc(16 * 16 * 3, 0);
    for (let i = 0; i < orm.length; i += 3) orm.set([255, 20, 0], i);
    await sharp(orm, { raw: { width: 16, height: 16, channels: 3 } })
      .jpeg({ quality: 100 })
      .toFile(path.join(dir, 'orm.jpg'));
    const definition = materialDefinitionSchema.parse({
      id: 'test',
      label: 'Test',
      category: 'stone',
      description: 'x',
      swatch: '#c8c8c8',
      pbr: { color: '#ffffff', roughness: 0.6, metalness: 0 },
    });
    const first = await calibrateMaterial(dir, definition);
    expect(first.changed.map((f) => path.basename(f))).toEqual(['baseColor.jpg', 'orm.jpg']);
    const stats = await sharp(path.join(dir, 'orm.jpg')).stats();
    expect(stats.channels[1]!.mean).toBeCloseTo(153, -1);
    expect((await calibrateMaterial(dir, definition)).changed).toEqual([]);
  });
});

describe('records', () => {
  it('chooses hero or gallery budgets unless the environment overrides them', () => {
    expect(budgetsFor({ kind: 'hero' })).toBe(DEFAULT_HERO_BUDGETS);
    expect(budgetsFor({ kind: 'gallery' })).toBe(DEFAULT_ENVIRONMENT_BUDGETS);
    expect(budgetsFor({ kind: 'gallery', budgets: DEFAULT_HERO_BUDGETS })).toBe(
      DEFAULT_HERO_BUDGETS,
    );
  });

  it('lists and resolves environments, and round-trips records', async () => {
    const root = tmp();
    mkdirSync(path.join(root, 'assets/environments/valid-room'), { recursive: true });
    mkdirSync(path.join(root, 'assets/environments/empty-folder'), { recursive: true });
    writeFileSync(path.join(root, 'assets/environments/valid-room/environment.json'), '{}');
    expect(await listEnvironmentIds(root)).toEqual(['valid-room']);
    expect(await resolveEnvIds(['all'], root)).toEqual(['valid-room']);
    expect(await resolveEnvIds(undefined, root)).toEqual(['valid-room']);
    await expect(resolveEnvIds(['nope'], root)).rejects.toThrow(/Unknown environment/);
    const env = roomEnvironment();
    const fresh = await loadRecord(env, root);
    expect(fresh.state).toBe('source');
    expect(await saveRecord(fresh, root)).toBe('assets/manifests/valid-room.asset.json');
    expect((await loadRecord(env, root)).assetId).toBe('valid-room');
    await expect(loadRecord({ ...env, version: '2.0.0' }, root)).rejects.toThrow(
      /tracks version 1.0.0/,
    );
  });
});
