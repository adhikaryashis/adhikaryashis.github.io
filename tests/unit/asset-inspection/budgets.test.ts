import {
  budgetCheckSchema,
  DEFAULT_ENVIRONMENT_BUDGETS,
  type TierBudget,
} from '@studio/asset-schema';
import { describe, expect, it } from 'vitest';
import {
  budgetStatus,
  checkBudgets,
  complexityScore,
  inspectDocument,
  maxTextureDimension,
  recommend,
  type Inspection,
} from '@studio/asset-inspection';
import {
  buildLodSet,
  buildMissingCamera,
  buildMissingTexture,
  buildOversizedTexture,
  buildValidRoom,
} from '../../support/fixtures/generate.ts';
import { Document } from '@gltf-transform/core';
import { KHRMaterialsPBRSpecularGlossiness } from '@gltf-transform/extensions';

const HIGH = DEFAULT_ENVIRONMENT_BUDGETS.high;
const MOBILE = DEFAULT_ENVIRONMENT_BUDGETS.mobile;

const TINY: TierBudget = {
  maxFileBytes: 1000,
  maxTriangles: 70,
  maxDrawCalls: 5,
  maxMaterials: 4,
  maxTextureDimension: 4,
  maxEstimatedTextureBytes: 90,
  maxHdrBytes: 1000,
};

function byMetric(checks: ReturnType<typeof checkBudgets>) {
  return Object.fromEntries(checks.map((c) => [c.metric, c]));
}

describe('budgetStatus', () => {
  it('fails above the limit, warns above 90 % and is ok otherwise', () => {
    expect(budgetStatus(101, 100)).toBe('fail');
    expect(budgetStatus(100, 100)).toBe('warn');
    expect(budgetStatus(91, 100)).toBe('warn');
    expect(budgetStatus(90, 100)).toBe('ok');
    expect(budgetStatus(0, 100)).toBe('ok');
  });
});

describe('checkBudgets', () => {
  it('checks the six metrics against a tier budget', () => {
    const inspection = inspectDocument(buildValidRoom());
    const checks = checkBudgets(inspection, HIGH, 6000);
    for (const c of checks) expect(() => budgetCheckSchema.parse(c)).not.toThrow();
    expect(checks.map((c) => c.metric)).toEqual([
      'fileBytes',
      'triangles',
      'drawCalls',
      'materials',
      'maxTextureDimension',
      'estimatedTextureBytes',
    ]);
    expect(checks.every((c) => c.status === 'ok')).toBe(true);
    const m = byMetric(checks);
    expect(m.fileBytes).toMatchObject({ value: 6000, limit: HIGH.maxFileBytes, unit: 'bytes' });
    expect(m.triangles?.value).toBe(72);
    expect(m.drawCalls).toMatchObject({ value: 6, unit: 'draw calls (estimate)' });
    expect(m.materials?.value).toBe(4);
    expect(m.maxTextureDimension).toMatchObject({ value: 4, unit: 'px' });
  });

  it('warns near and fails over each limit', () => {
    const m = byMetric(checkBudgets(inspectDocument(buildValidRoom()), TINY, 2000));
    expect(m.fileBytes?.status).toBe('fail');
    expect(m.triangles?.status).toBe('fail'); // 72 > 70
    expect(m.drawCalls?.status).toBe('fail'); // 6 > 5
    expect(m.materials?.status).toBe('warn'); // 4 of 4
    expect(m.maxTextureDimension?.status).toBe('warn'); // 4 of 4
    expect(m.estimatedTextureBytes?.status).toBe('warn'); // 85 of 90
  });

  it('fails the oversized texture on dimension for both tiers and estimates its memory', () => {
    const inspection = inspectDocument(buildOversizedTexture());
    const mobile = byMetric(checkBudgets(inspection, MOBILE, 4000));
    expect(mobile.maxTextureDimension).toMatchObject({ value: 4096, status: 'fail' });
    // 4096² RGBA8 + mips ≈ 85.3 MiB: under the 96 MiB mobile estimate budget, but not by much.
    expect(mobile.estimatedTextureBytes?.value).toBe(Math.round((4096 * 4096 * 4 * 4) / 3));
    expect(mobile.estimatedTextureBytes?.status).toBe('ok');
    expect(byMetric(checkBudgets(inspection, HIGH, 4000)).maxTextureDimension?.status).toBe('fail');
  });

  it('reports a 0 px max dimension without textures', () => {
    expect(maxTextureDimension(inspectDocument(buildLodSet()))).toBe(0);
  });
});

describe('complexityScore', () => {
  it('is 0 for an empty document and stays within 0–100', () => {
    expect(complexityScore(inspectDocument(new Document()), HIGH)).toBe(0);
    const score = complexityScore(inspectDocument(buildValidRoom()), HIGH);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThan(10);
  });

  it('grows with a tighter budget and saturates at 100', () => {
    const inspection = inspectDocument(buildValidRoom());
    expect(complexityScore(inspection, MOBILE)).toBeGreaterThan(complexityScore(inspection, HIGH));
    const minimal: TierBudget = {
      ...TINY,
      maxTriangles: 1,
      maxDrawCalls: 1,
      maxEstimatedTextureBytes: 1,
      maxFileBytes: 1,
    };
    expect(complexityScore(inspection, minimal)).toBe(100);
  });

  it('ignores non-positive limits instead of dividing by zero', () => {
    const inspection = inspectDocument(buildValidRoom());
    const broken = {
      ...HIGH,
      maxTriangles: 0,
      maxDrawCalls: 0,
      maxEstimatedTextureBytes: 0,
      maxFileBytes: 0,
    };
    expect(complexityScore(inspection, broken)).toBe(0);
  });
});

describe('recommend', () => {
  const severities = (recs: ReturnType<typeof recommend>) => recs.map((r) => r.severity);

  it('only suggests KTX2 for a valid room within budget', () => {
    const inspection = inspectDocument(buildValidRoom());
    const recs = recommend(inspection, checkBudgets(inspection, HIGH, 6000));
    expect(recs).toHaveLength(1);
    expect(recs[0]).toMatchObject({ severity: 'info' });
    expect(recs[0]?.message).toMatch(/KTX2/);
    expect(recs[0]?.message).toContain('T_floor_travertine');
  });

  it('turns budget failures and warnings into errors and warnings, errors first', () => {
    const inspection = inspectDocument(buildValidRoom());
    const recs = recommend(inspection, checkBudgets(inspection, TINY, 2000));
    const sev = severities(recs);
    expect(sev.indexOf('warning')).toBeGreaterThan(sev.lastIndexOf('error'));
    expect(sev.indexOf('info')).toBeGreaterThan(sev.lastIndexOf('warning'));
    expect(recs.find((r) => r.message.startsWith('Over budget: triangles'))?.severity).toBe(
      'error',
    );
    expect(recs.find((r) => r.message.startsWith('Near budget: materials'))?.message).toMatch(
      /merge similar materials/,
    );
  });

  it('uses generic advice for unknown metrics', () => {
    const inspection = inspectDocument(new Document());
    const recs = recommend(inspection, [
      { metric: 'hdrBytes', value: 2, limit: 1, status: 'fail', unit: 'bytes' },
    ]);
    expect(recs.find((r) => r.severity === 'error')?.message).toMatch(/hdrBytes.*reduce it/);
  });

  it('reports missing textures, missing cameras and non-power-of-two textures', () => {
    const missing = inspectDocument(buildMissingTexture());
    const recs = recommend(missing, []);
    expect(recs.find((r) => r.severity === 'error')?.message).toMatch(
      /MAT_floor__missing.*T_missing/,
    );
    expect(recs.some((r) => r.severity === 'warning' && /No CAM_ camera/.test(r.message))).toBe(
      true,
    );
    // An empty image is neither non-power-of-two nor a KTX2 candidate.
    expect(recs.some((r) => /Non-power-of-two|KTX2/.test(r.message))).toBe(false);

    expect(
      recommend(inspectDocument(buildMissingCamera()), []).some((r) => /No CAM_/.test(r.message)),
    ).toBe(true);

    const npot: Inspection = inspectDocument(buildValidRoom());
    npot.textures.items[0] = {
      ...npot.textures.items[0]!,
      width: 1000,
      height: 600,
      powerOfTwo: false,
    };
    expect(recommend(npot, []).find((r) => r.severity === 'warning')?.message).toMatch(
      /Non-power-of-two.*T_floor_travertine/,
    );
  });

  it('reports unsupported extensions, incomplete LOD sets and unused materials', () => {
    const doc = new Document();
    const sg = doc.createExtension(KHRMaterialsPBRSpecularGlossiness);
    doc
      .createMaterial('Old')
      .setExtension('KHR_materials_pbrSpecularGlossiness', sg.createPBRSpecularGlossiness());
    const inspection = inspectDocument(doc);
    inspection.lods.missingLevels = [1];
    const recs = recommend(inspection, []);
    expect(recs.find((r) => r.severity === 'error')?.message).toMatch(
      /KHR_materials_pbrSpecularGlossiness/,
    );
    expect(
      recs.some((r) => r.severity === 'warning' && /missing level\(s\) 1/.test(r.message)),
    ).toBe(true);
    expect(
      recs.some(
        (r) => r.severity === 'info' && /Unused materials can be pruned: Old/.test(r.message),
      ),
    ).toBe(true);
  });

  it('truncates long name lists', () => {
    const inspection = inspectDocument(buildValidRoom());
    const base = inspection.textures.items[0]!;
    inspection.textures.items = Array.from({ length: 7 }, (_, i) => ({ ...base, name: `T${i}` }));
    const ktx = recommend(inspection, []).find((r) => /KTX2/.test(r.message));
    expect(ktx?.message).toMatch(/T0, T1, T2, T3, T4 and 2 more/);
  });
});
