import { describe, expect, it } from 'vitest';
import {
  clamp,
  damp,
  explodeOffset,
  focalLengthToFov,
  fovToFocalLength,
  frameDistance,
  kelvinToHex,
  kelvinToRgb,
  snap,
  sunDirection,
  wrapDegrees,
} from '../../../packages/three-engine/src/math/index.ts';

describe('three-engine math', () => {
  it('clamps, snaps and wraps', () => {
    expect(clamp(5, 0, 2)).toBe(2);
    expect(clamp(-1, 0, 2)).toBe(0);
    expect(snap(0.37, 0.05)).toBeCloseTo(0.35);
    expect(snap(3, 0)).toBe(3);
    expect(wrapDegrees(-15)).toBe(345);
    expect(wrapDegrees(720)).toBe(0);
  });

  it('damps towards the target independent of frame rate', () => {
    const oneStep = damp(0, 1, 4, 1 / 30);
    let twoSteps = damp(0, 1, 4, 1 / 60);
    twoSteps = damp(twoSteps, 1, 4, 1 / 60);
    expect(oneStep).toBeCloseTo(twoSteps, 10);
    expect(damp(0, 1, 4, 10)).toBeCloseTo(1, 5);
  });

  it('maps colour temperature to warm and cool tones', () => {
    const warm = kelvinToRgb(2700);
    const cool = kelvinToRgb(9000);
    expect(warm.r).toBe(1);
    expect(warm.b).toBeLessThan(0.7);
    expect(cool.b).toBe(1);
    expect(cool.r).toBeLessThan(1);
    expect(kelvinToHex(6600)).toMatch(/^#f[c-f]f[a-f]f[a-f]$|^#ff[0-9a-f]{4}$/);
    // Out-of-range input is clamped rather than producing NaN.
    expect(Number.isNaN(kelvinToRgb(100).g)).toBe(false);
  });

  it('points the sun from azimuth and elevation (Y-up, north = −Z)', () => {
    const [x, y, z] = sunDirection(90, 0);
    expect(x).toBeCloseTo(1);
    expect(y).toBeCloseTo(0);
    expect(z).toBeCloseTo(0);
    const zenith = sunDirection(0, 90);
    expect(zenith[1]).toBeCloseTo(1);
    const north = sunDirection(0, 0);
    expect(north[2]).toBeCloseTo(-1);
  });

  it('converts focal length and field of view both ways', () => {
    expect(focalLengthToFov(50)).toBeCloseTo(26.99, 1);
    expect(fovToFocalLength(focalLengthToFov(35))).toBeCloseTo(35, 6);
  });

  it('explodes layers upward in proportion to their index, eased', () => {
    expect(explodeOffset(0, 1)).toBe(0);
    expect(explodeOffset(3, 0)).toBe(0);
    expect(explodeOffset(2, 1, 0.5)).toBeCloseTo(1);
    expect(explodeOffset(2, 0.5, 0.5)).toBeCloseTo(0.5);
  });

  it('frames a sphere tighter on wide aspect ratios than on tall ones', () => {
    expect(frameDistance(1, 45, 0.5)).toBeGreaterThan(frameDistance(1, 45, 2));
  });
});
