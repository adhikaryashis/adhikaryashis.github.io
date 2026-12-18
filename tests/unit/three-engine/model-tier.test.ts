import { describe, expect, it } from 'vitest';
import { pickModelTier, resolveModelTier } from '@studio/three-engine/capabilities';

describe('pickModelTier', () => {
  it('scales with the device and the network', () => {
    expect(pickModelTier({ saveData: true })).toBe('light');
    expect(pickModelTier({ cores: 2, deviceMemory: 2 })).toBe('light');
    expect(pickModelTier({ isMobile: true, cores: 8, deviceMemory: 8 })).toBe('balanced');
    expect(pickModelTier({ cores: 8, deviceMemory: 8, maxTextureSize: 4096 })).toBe('high');
    expect(
      pickModelTier({ cores: 12, deviceMemory: 8, maxTextureSize: 16384, effectiveType: '4g' }),
    ).toBe('ultra');
    expect(
      pickModelTier({ cores: 12, deviceMemory: 8, maxTextureSize: 16384, effectiveType: '3g' }),
    ).toBe('balanced');
  });
});

describe('resolveModelTier', () => {
  it('falls back to the nearest lower tier, then the nearest higher one', () => {
    const files = { balanced: 'b', high: 'h' };
    expect(resolveModelTier(files, 'ultra')).toBe('high');
    expect(resolveModelTier(files, 'light')).toBe('balanced');
    expect(resolveModelTier(files, 'balanced')).toBe('balanced');
    expect(resolveModelTier({}, 'high')).toBeNull();
  });
});
