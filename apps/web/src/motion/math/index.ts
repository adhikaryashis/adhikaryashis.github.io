/**
 * Pure motion maths: easing, progress windows, parallax and the gating rules
 * that decide which motion features run. No DOM, no GSAP — unit-tested in Node
 * and safe to import from any chunk.
 */

export const clamp01 = (value: number): number => (value <= 0 ? 0 : value >= 1 ? 1 : value);

/** Maps `value` from [start, end] to 0–1, clamped. A zero-length window is a step at `start`. */
export function progressWithin(value: number, start: number, end: number): number {
  if (end === start) return value >= start ? 1 : 0;
  return clamp01((value - start) / (end - start));
}

export const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

export const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** Close to the site's `--ease-architectural` (cubic-bezier(0.22, 1, 0.36, 1)): fast start, long settle. */
export const easeArchitectural = (t: number): number => 1 - (1 - clamp01(t)) ** 4;

/**
 * Vertical parallax offset (px) for a layer.
 *
 * - `progress`: the stage's scroll progress, 0 (entering) → 1 (leaving).
 * - `depth`: −1…1. Positive layers sit behind the page plane and drift down
 *   (move slower than the scroll); negative layers sit in front and move faster.
 * - `range`: the maximum travel in px at |depth| = 1.
 * - `anchor`: the progress at which every layer is at its true layout position
 *   (0.5 for a stage that scrolls through the viewport; 0 for the hero, so the
 *   first paint is never shifted).
 */
export function parallaxOffset(
  progress: number,
  depth: number,
  range: number,
  anchor = 0.5,
): number {
  const d = Math.max(-1, Math.min(1, depth));
  const offset = (clamp01(progress) - anchor) * d * range;
  return Object.is(offset, -0) ? 0 : offset;
}

/** Cross-fade between two layers over [start, end]: opacities of the outgoing and incoming layers. */
export function crossfade(
  progress: number,
  start: number,
  end: number,
): { from: number; to: number } {
  const t = easeInOutCubic(progressWithin(progress, start, end));
  return { from: 1 - t, to: t };
}

export type BlueprintStep = 'plan' | 'volume' | 'reality';

export interface BlueprintPhase {
  /** Plan line-work drawn, 0–1. */
  draw: number;
  /** 3D volume: wall extrusion, 0–1 (stays 0 without a volume layer). */
  rise: number;
  /** Layer opacities. */
  plan: number;
  volume: number;
  reality: number;
  step: BlueprintStep;
}

/**
 * The Blueprint-to-Reality sequence as a function of scroll progress. With a
 * 3D volume: plan draws → fades to the volume while the walls rise → fades to
 * the finished render. Without one (no WebGL): plan draws → fades to the render.
 */
export function blueprintPhase(progress: number, hasVolume: boolean): BlueprintPhase {
  const p = clamp01(progress);
  const draw = easeOutCubic(progressWithin(p, 0, 0.38));
  if (!hasVolume) {
    const fade = crossfade(p, 0.48, 0.68);
    return {
      draw,
      rise: 0,
      plan: fade.from,
      volume: 0,
      reality: fade.to,
      step: fade.to >= 0.5 ? 'reality' : 'plan',
    };
  }
  const toVolume = crossfade(p, 0.4, 0.5);
  const rise = easeInOutCubic(progressWithin(p, 0.45, 0.74));
  const toReality = crossfade(p, 0.8, 0.92);
  const volume = Math.min(toVolume.to, toReality.from);
  const step: BlueprintStep =
    toReality.to >= 0.5 ? 'reality' : toVolume.to >= 0.5 ? 'volume' : 'plan';
  return { draw, rise, plan: toVolume.from, volume, reality: toReality.to, step };
}

export interface MotionSignals {
  /** OS `prefers-reduced-motion` OR the site's "Reduce motion" setting. */
  reducedMotion: boolean;
  /** `(pointer: fine)` and `(hover: hover)` — a mouse or trackpad. */
  finePointer: boolean;
  /** Viewport wide enough for pinned sequences (≥ 64rem). */
  wide: boolean;
}

export interface MotionGates {
  /** Scroll-scrubbed timelines run at all (otherwise elements sit at their final state). */
  scrub: boolean;
  /** Sections may pin while their sequence plays. */
  pin: boolean;
  /** Lenis smooth scrolling. */
  smoothScroll: boolean;
  /** Split-text headline entrance. */
  splitText: boolean;
  /** DOM parallax layers. */
  parallax: boolean;
}

/** Which motion features run. Reduced motion (from either source) turns everything off. */
export function motionGates({ reducedMotion, finePointer, wide }: MotionSignals): MotionGates {
  if (reducedMotion)
    return { scrub: false, pin: false, smoothScroll: false, splitText: false, parallax: false };
  return { scrub: true, pin: wide, smoothScroll: finePointer, splitText: true, parallax: true };
}
