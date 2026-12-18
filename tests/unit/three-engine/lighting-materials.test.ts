import { describe, expect, it } from 'vitest';
import { LIGHTING_PRESET_IDS } from '../../../packages/asset-schema/src/lighting.ts';
import {
  resolveLighting,
  RUNTIME_LIGHTING,
  runtimeLighting,
} from '../../../packages/three-engine/src/lighting/presets.ts';
import {
  needsPhysical,
  physicalParams,
  textureRepeat,
} from '../../../packages/three-engine/src/materials/pbr.ts';
import library from '../../../assets/materials/library.json';

describe('runtime lighting presets', () => {
  it('covers every lighting preset id exactly once', () => {
    expect(RUNTIME_LIGHTING.map((preset) => preset.id).sort()).toEqual(
      [...LIGHTING_PRESET_IDS].sort(),
    );
  });

  it('gets darker and warmer towards night while practicals rise', () => {
    const afternoon = runtimeLighting('afternoon');
    const night = runtimeLighting('night');
    expect(night.sun.intensity).toBeLessThan(afternoon.sun.intensity);
    expect(night.practicals).toBeGreaterThan(afternoon.practicals);
  });

  it('resolves a sun above the horizon and hex colours', () => {
    const resolved = resolveLighting(runtimeLighting('golden-hour'), 10);
    expect(resolved.sunPosition[1]).toBeGreaterThan(0);
    expect(resolved.sunColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(Math.hypot(...resolved.sunPosition)).toBeCloseTo(10);
  });
});

describe('PBR → physical material parameters', () => {
  it('uses physical extras only where the library defines them', () => {
    const byId = Object.fromEntries(library.map((entry) => [entry.id, entry.pbr]));
    expect(needsPhysical(byId['carrara-marble']!)).toBe(true); // clearcoat
    expect(needsPhysical(byId['boucle']!)).toBe(true); // sheen
    expect(needsPhysical(byId['brushed-brass']!)).toBe(true); // anisotropy
    expect(needsPhysical(byId['microcement']!)).toBe(false);
  });

  it('tints texture-driven (white) materials and keeps explicit colours', () => {
    expect(
      physicalParams({ color: '#ffffff', roughness: 0.5, metalness: 0 }, '#d9ccb6').color,
    ).toBe('#d9ccb6');
    expect(
      physicalParams({ color: '#b8955a', roughness: 0.3, metalness: 1 }, '#000000').color,
    ).toBe('#b8955a');
    const defaults = physicalParams({ color: '#ffffff', roughness: 0.5, metalness: 0 });
    expect(defaults).toMatchObject({ clearcoat: 0, sheen: 0, anisotropy: 0, envMapIntensity: 1 });
  });

  it('repeats textures by physical size', () => {
    expect(textureRepeat(4, 2)).toBe(2);
    expect(textureRepeat(1, 0)).toBeGreaterThan(0);
  });
});
