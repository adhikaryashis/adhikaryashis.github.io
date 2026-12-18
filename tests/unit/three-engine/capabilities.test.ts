import { describe, expect, it } from 'vitest';
import {
  downgradeTier,
  getInitialQualityTier,
  shouldAutoLoad3D,
  TIER_SETTINGS,
} from '../../../packages/three-engine/src/capabilities/index.ts';

describe('quality tiers', () => {
  it('rates a capable desktop as high', () => {
    expect(getInitialQualityTier({ cores: 12, deviceMemory: 8, maxTextureSize: 16384 })).toBe(
      'high',
    );
  });

  it('caps phones and mid-range machines at medium', () => {
    expect(getInitialQualityTier({ cores: 8, deviceMemory: 8, isMobile: true })).toBe('medium');
    expect(getInitialQualityTier({ cores: 4, deviceMemory: 8 })).toBe('medium');
    expect(getInitialQualityTier({ cores: 8, deviceMemory: 8, effectiveType: '3g' })).toBe(
      'medium',
    );
  });

  it('drops to low for Save-Data, slow networks and weak hardware', () => {
    expect(getInitialQualityTier({ cores: 16, deviceMemory: 16, saveData: true })).toBe('low');
    expect(getInitialQualityTier({ cores: 16, effectiveType: '2g' })).toBe('low');
    expect(getInitialQualityTier({ cores: 2 })).toBe('low');
    expect(getInitialQualityTier({ cores: 8, maxTextureSize: 2048 })).toBe('low');
  });

  it('downgrades one step at a time and never below low', () => {
    expect(downgradeTier('high')).toBe('medium');
    expect(downgradeTier('medium')).toBe('low');
    expect(downgradeTier('low')).toBe('low');
  });

  it('only auto-loads 3D on a capable tier without reduced motion or Save-Data', () => {
    const base = { webgl: true, tier: 'medium' as const, reducedMotion: false, saveData: false };
    expect(shouldAutoLoad3D(base)).toBe(true);
    expect(shouldAutoLoad3D({ ...base, webgl: false })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, tier: 'low' })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, reducedMotion: true })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, saveData: true })).toBe(false);
  });

  it('keeps tier settings monotonic', () => {
    expect(TIER_SETTINGS.low.maxDpr).toBeLessThan(TIER_SETTINGS.high.maxDpr);
    expect(TIER_SETTINGS.low.textureSize).toBeLessThan(TIER_SETTINGS.medium.textureSize);
    expect(TIER_SETTINGS.low.shadows).toBe(false);
  });
});
