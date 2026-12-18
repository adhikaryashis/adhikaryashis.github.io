import { describe, expect, it } from 'vitest';
import { DEFAULT_ENVIRONMENT_BUDGETS } from '@studio/asset-schema';
import {
  BASE_PLANS,
  ktxArgs,
  INFRA_MAX_FILE_BYTES,
  needsAnotherPass,
  withinTarget,
  resolveRole,
  scalePlan,
  targetSize,
} from '../../../automation/src/optimize/plan.ts';

describe('optimisation plan', () => {
  it('maps LOD levels to tiers (ultra/high = LOD0, mobile = LOD1 ≈ 50 %, light ≈ 20 %)', () => {
    expect(BASE_PLANS.ultra).toMatchObject({ lodLevel: 0, simplifyRatio: 1 });
    expect(BASE_PLANS.ultra.maxSize.color).toBe(4096);
    expect(BASE_PLANS.high).toMatchObject({ lodLevel: 0, simplifyRatio: 1 });
    expect(BASE_PLANS.mobile).toMatchObject({ lodLevel: 1, simplifyRatio: 0.5 });
    expect(BASE_PLANS.light).toMatchObject({
      lodLevel: 2,
      simplifyRatio: 0.2,
      dropNormalMaps: true,
      maxSize: { color: 512 },
    });
  });

  it('halves texture sizes per retry step within the tier limit and a floor', () => {
    expect(scalePlan(BASE_PLANS.high, 0, 2048).maxSize).toEqual({
      color: 2048,
      normal: 1024,
      data: 1024,
    });
    expect(scalePlan(BASE_PLANS.high, 1, 2048).maxSize).toEqual({
      color: 1024,
      normal: 512,
      data: 512,
    });
    expect(scalePlan(BASE_PLANS.high, 5, 2048).maxSize).toEqual({
      color: 256,
      normal: 256,
      data: 256,
    });
    expect(scalePlan(BASE_PLANS.high, 0, 1024).maxSize.color).toBe(1024);
  });

  it('computes power-of-two target sizes without upscaling', () => {
    expect(targetSize(2048, 2048, 1024)).toEqual([1024, 1024]);
    expect(targetSize(2048, 1024, 512)).toEqual([512, 256]);
    expect(targetSize(300, 200, 2048)).toEqual([256, 128]);
    expect(targetSize(0, 0, 512)).toEqual([1, 1]);
  });

  it('resolves texture roles from slots', () => {
    expect(resolveRole(['baseColorTexture'])).toBe('color');
    expect(resolveRole(['emissiveTexture', 'normalTexture'])).toBe('color');
    expect(resolveRole(['normalTexture'])).toBe('normal');
    expect(resolveRole(['occlusionTexture', 'metallicRoughnessTexture'])).toBe('data');
  });

  it('shrinks textures only past the hosting file limit; budgets are reported targets', () => {
    expect(needsAnotherPass(INFRA_MAX_FILE_BYTES + 1, 0)).toBe(true);
    expect(needsAnotherPass(INFRA_MAX_FILE_BYTES - 1, 0)).toBe(false);
    expect(needsAnotherPass(INFRA_MAX_FILE_BYTES * 2, 3)).toBe(false);
    const budget = DEFAULT_ENVIRONMENT_BUDGETS.high;
    expect(withinTarget(budget.maxFileBytes * 2, budget)).toBe(false);
    expect(withinTarget(budget.maxFileBytes, budget)).toBe(true);
    expect(withinTarget(1, null)).toBeNull();
  });

  it('builds ktx create arguments per role', () => {
    expect(ktxArgs('color', 'in.png', 'out.ktx2')).toEqual(
      expect.arrayContaining(['R8G8B8_SRGB', 'basis-lz', 'in.png', 'out.ktx2']),
    );
    expect(ktxArgs('normal', 'a', 'b')).toEqual(
      expect.arrayContaining(['R8G8B8_UNORM', 'uastc', '--zstd']),
    );
    expect(ktxArgs('data', 'a', 'b')).toEqual(expect.arrayContaining(['linear', 'basis-lz']));
    for (const role of ['color', 'normal', 'data'] as const)
      expect(ktxArgs(role, 'a', 'b').slice(-2)).toEqual(['a', 'b']);
  });
});
