import { describe, expect, it } from 'vitest';
import { shouldAutoLoad3D } from '../../../packages/three-engine/src/capabilities/index.ts';
import {
  blueprintPhase,
  clamp01,
  crossfade,
  easeArchitectural,
  easeInOutCubic,
  easeOutCubic,
  motionGates,
  parallaxOffset,
  progressWithin,
} from '@/motion/math';
import { createProgressStore } from '@/motion/progress-store';

describe('progress windows and easing', () => {
  it('clamps to 0–1', () => {
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(3)).toBe(1);
  });

  it('maps a value into a window', () => {
    expect(progressWithin(0.25, 0.2, 0.4)).toBeCloseTo(0.25);
    expect(progressWithin(0.1, 0.2, 0.4)).toBe(0);
    expect(progressWithin(0.9, 0.2, 0.4)).toBe(1);
    // A zero-length window is a step.
    expect(progressWithin(0.49, 0.5, 0.5)).toBe(0);
    expect(progressWithin(0.5, 0.5, 0.5)).toBe(1);
  });

  it.each([
    ['easeOutCubic', easeOutCubic],
    ['easeInOutCubic', easeInOutCubic],
    ['easeArchitectural', easeArchitectural],
  ])('%s fixes the end points, is monotonic and clamps', (_, ease) => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(-1)).toBe(0);
    expect(ease(2)).toBe(1);
    let previous = 0;
    for (let t = 0.05; t <= 1; t += 0.05) {
      const value = ease(t);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('easeInOutCubic is symmetric about the midpoint', () => {
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5);
    expect(easeInOutCubic(0.2) + easeInOutCubic(0.8)).toBeCloseTo(1);
  });

  it('ease-out curves lead linear progress (fast start, long settle)', () => {
    expect(easeOutCubic(0.25)).toBeGreaterThan(0.25);
    expect(easeArchitectural(0.25)).toBeGreaterThan(easeOutCubic(0.25));
  });
});

describe('parallaxOffset', () => {
  it('is zero at the anchor for every depth', () => {
    for (const depth of [-1, -0.3, 0, 0.5, 1]) {
      expect(parallaxOffset(0.5, depth, 200)).toBe(0);
      expect(parallaxOffset(0, depth, 200, 0)).toBe(0);
    }
  });

  it('moves background layers down and foreground layers up as the stage scrolls', () => {
    expect(parallaxOffset(1, 0.5, 200)).toBe(50);
    expect(parallaxOffset(0, 0.5, 200)).toBe(-50);
    expect(parallaxOffset(1, -0.5, 200)).toBe(-50);
  });

  it('is linear in progress, scales with depth and range, and clamps both', () => {
    expect(parallaxOffset(0.75, 1, 100)).toBe(25);
    expect(parallaxOffset(0.75, 2, 100)).toBe(25); // depth clamps to 1
    expect(parallaxOffset(1.5, 1, 100)).toBe(50); // progress clamps to 1
    expect(parallaxOffset(1, 0.45, 260, 0)).toBeCloseTo(117);
  });

  it('a depth-0 layer never moves', () => {
    expect(parallaxOffset(0.9, 0, 500)).toBe(0);
  });
});

describe('crossfade', () => {
  it('hands opacity from one layer to the other across the window', () => {
    expect(crossfade(0.1, 0.2, 0.4)).toEqual({ from: 1, to: 0 });
    expect(crossfade(0.5, 0.2, 0.4)).toEqual({ from: 0, to: 1 });
    const mid = crossfade(0.3, 0.2, 0.4);
    expect(mid.from + mid.to).toBeCloseTo(1);
    expect(mid.to).toBeCloseTo(0.5);
  });
});

describe('blueprintPhase', () => {
  it('starts on an undrawn plan and ends on the render (with a 3D volume)', () => {
    const start = blueprintPhase(0, true);
    expect(start).toMatchObject({ draw: 0, rise: 0, plan: 1, volume: 0, reality: 0, step: 'plan' });
    const end = blueprintPhase(1, true);
    expect(end).toMatchObject({
      draw: 1,
      rise: 1,
      plan: 0,
      volume: 0,
      reality: 1,
      step: 'reality',
    });
  });

  it('shows the rising volume in the middle of the sequence', () => {
    const mid = blueprintPhase(0.62, true);
    expect(mid.step).toBe('volume');
    expect(mid.volume).toBe(1);
    expect(mid.plan).toBe(0);
    expect(mid.rise).toBeGreaterThan(0);
    expect(mid.rise).toBeLessThan(1);
  });

  it('finishes drawing the plan before it fades out', () => {
    expect(blueprintPhase(0.4, true).draw).toBe(1);
    expect(blueprintPhase(0.4, true).plan).toBe(1);
  });

  it('without WebGL, cross-fades straight from plan to render and never rises', () => {
    for (let p = 0; p <= 1; p += 0.1) {
      const phase = blueprintPhase(p, false);
      expect(phase.volume).toBe(0);
      expect(phase.rise).toBe(0);
      expect(phase.plan + phase.reality).toBeCloseTo(1);
    }
    expect(blueprintPhase(1, false).step).toBe('reality');
  });

  it('layer opacities stay within 0–1 and draw progress never goes backwards', () => {
    let lastDraw = 0;
    for (let p = -0.2; p <= 1.2; p += 0.01) {
      const phase = blueprintPhase(p, true);
      for (const value of [phase.plan, phase.volume, phase.reality, phase.rise, phase.draw]) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
      expect(phase.draw).toBeGreaterThanOrEqual(lastDraw);
      lastDraw = phase.draw;
    }
  });
});

describe('reduced-motion gating', () => {
  it('turns every motion feature off when motion is reduced, whatever the device', () => {
    for (const finePointer of [true, false]) {
      for (const wide of [true, false]) {
        expect(motionGates({ reducedMotion: true, finePointer, wide })).toEqual({
          scrub: false,
          pin: false,
          smoothScroll: false,
          splitText: false,
          parallax: false,
        });
      }
    }
  });

  it('uses Lenis only with a fine pointer and pins only on wide viewports', () => {
    expect(motionGates({ reducedMotion: false, finePointer: true, wide: true })).toEqual({
      scrub: true,
      pin: true,
      smoothScroll: true,
      splitText: true,
      parallax: true,
    });
    const touch = motionGates({ reducedMotion: false, finePointer: false, wide: false });
    expect(touch.smoothScroll).toBe(false);
    expect(touch.pin).toBe(false);
    expect(touch.scrub).toBe(true);
  });

  it('never auto-loads decorative 3D with reduced motion, Save-Data, no WebGL or a low tier', () => {
    const base = { webgl: true, tier: 'medium' as const, reducedMotion: false, saveData: false };
    expect(shouldAutoLoad3D(base)).toBe(true);
    expect(shouldAutoLoad3D({ ...base, reducedMotion: true })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, saveData: true })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, webgl: false })).toBe(false);
    expect(shouldAutoLoad3D({ ...base, tier: 'low' })).toBe(false);
  });
});

describe('createProgressStore', () => {
  it('notifies subscribers on change only, and unsubscribes', () => {
    const store = createProgressStore();
    const calls: number[] = [];
    const off = store.subscribe(() => calls.push(store.get()));
    store.set(0.5);
    store.set(0.5); // unchanged: no notification
    store.set(Number.NaN); // ignored
    store.set(1);
    off();
    store.set(0.2);
    expect(calls).toEqual([0.5, 1]);
    expect(store.get()).toBe(0.2);
  });
});
