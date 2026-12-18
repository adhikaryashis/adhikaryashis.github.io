import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { createAssetRecord, qualityReportSchema } from '@studio/asset-schema';
import { optimizeEnvironment } from '../../../automation/src/optimize/environment.ts';
import { GENERATOR, writeReports } from '../../../automation/src/report/report.ts';
import { validateTier, worstStatus } from '../../../automation/src/validate/validate.ts';
import { roomEnvironment } from './env-fixture.ts';

const FIXTURE = fileURLToPath(
  new URL('../../support/fixtures/glb/valid-room.glb', import.meta.url),
);
const env = roomEnvironment();
const root = mkdtempSync(path.join(tmpdir(), 'studio-pipeline-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('optimise → validate → report (fixture environment, no KTX CLI)', () => {
  it('runs the stages end to end against a temporary repo root', async () => {
    const exportDir = path.join(root, 'assets', 'exports', env.id, env.version);
    mkdirSync(exportDir, { recursive: true });
    copyFileSync(FIXTURE, path.join(exportDir, `${env.id}.glb`));

    const logs: string[] = [];
    const summary = await optimizeEnvironment(env, null, (m) => logs.push(m), root);
    expect(summary.ktx2).toBe(false);
    expect(summary.high.file.path).toBe(`assets/optimized/${env.id}/${env.version}/high.glb`);
    expect(summary.high.withinBudget).toBe(true);
    expect(summary.light.withinBudget).toBeNull();
    expect(summary.ultra.withinBudget).toBeNull();
    expect(logs.some((l) => l.includes('high'))).toBe(true);
    expect(existsSync(path.join(root, 'assets', '.work', 'optimize', env.id))).toBe(false);

    const high = await validateTier(env, 'high', false, root);
    const mobile = await validateTier(env, 'mobile', false, root);
    expect(high.file).toBe(summary.high.file.path);
    expect(high.khronos?.errors).toBe(0);
    expect(high.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(worstStatus(mobile.issues)).not.toBe('failed');

    const record = createAssetRecord({
      assetId: env.id,
      version: env.version,
      kind: 'gallery',
      blendFile: 'assets/blender/studio.blend',
      scene: env.blender.scene,
      definition: `assets/environments/${env.id}/environment.json`,
    });
    const written = await writeReports(
      env,
      record,
      [high, mobile],
      new Date('2026-12-16T10:00:00Z'),
      root,
    );
    expect(written.map((w) => w.json)).toEqual([
      `assets/reports/${env.id}/${env.version}/high.report.json`,
      `assets/reports/${env.id}/${env.version}/mobile.report.json`,
    ]);
    const json = JSON.parse(readFileSync(path.join(root, written[0]!.json), 'utf8'));
    expect(qualityReportSchema.parse(json).generator).toBe(GENERATOR);
    expect(readFileSync(path.join(root, written[1]!.markdown), 'utf8')).toContain(env.id);
  }, 60_000);
});

describe('worstStatus', () => {
  it('ranks errors over warnings over info', () => {
    const issue = (severity: 'error' | 'warning' | 'info') => ({
      code: 'X',
      severity,
      message: 'm',
    });
    expect(worstStatus([])).toBe('passed');
    expect(worstStatus([issue('info'), issue('warning')])).toBe('passed-with-warnings');
    expect(worstStatus([issue('warning'), issue('error')])).toBe('failed');
  });
});
