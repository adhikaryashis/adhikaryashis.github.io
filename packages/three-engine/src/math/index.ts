/**
 * Pure math for the 3D runtime — no three.js import, so it is unit-testable in
 * Node and free to use from any chunk.
 */

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Snaps to the nearest multiple of `step` (step ≤ 0 returns the value). */
export function snap(value: number, step: number): number {
  if (step <= 0) return value;
  return Math.round(value / step) * step;
}

/**
 * Frame-rate independent exponential smoothing: moves `current` towards
 * `target` with decay `lambda` (1/s) over `dt` seconds.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Wraps degrees into [0, 360). */
export function wrapDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/**
 * Black-body colour temperature → linear-ish sRGB in 0..1 (Tanner Helland's
 * fit, valid 1000–40000 K). Used for sun, sky and practical light colours.
 */
export function kelvinToRgb(kelvin: number): Rgb {
  const t = clamp(kelvin, 1000, 40000) / 100;
  let r: number;
  let g: number;
  let b: number;
  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * (t - 60) ** -0.1332047592;
    g = 288.1221695283 * (t - 60) ** -0.0755148492;
    b = 255;
  }
  return { r: clamp(r, 0, 255) / 255, g: clamp(g, 0, 255) / 255, b: clamp(b, 0, 255) / 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const h = (v: number) =>
    Math.round(clamp(v, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

export const kelvinToHex = (kelvin: number): string => rgbToHex(kelvinToRgb(kelvin));

/**
 * Unit direction pointing from the scene towards the sun (three.js Y-up).
 * Azimuth is measured clockwise from north (−Z) towards east (+X).
 */
export function sunDirection(azimuthDeg: number, elevationDeg: number): [number, number, number] {
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const horizontal = Math.cos(el);
  return [horizontal * Math.sin(az), Math.sin(el), -horizontal * Math.cos(az)];
}

/** Vertical field of view (degrees) for a focal length on a sensor (default full-frame height, 24 mm). */
export function focalLengthToFov(focalLengthMm: number, sensorHeightMm = 24): number {
  return (2 * Math.atan(sensorHeightMm / (2 * focalLengthMm)) * 180) / Math.PI;
}

export function fovToFocalLength(fovDeg: number, sensorHeightMm = 24): number {
  return sensorHeightMm / (2 * Math.tan((fovDeg * Math.PI) / 360));
}

/** Smoothstep-eased 0..1. */
export const easeInOut = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/**
 * Vertical offset for one layer of an exploded view. Layers are ordered bottom
 * (0) to top; the floor stays put and each layer above lifts by `spacing`
 * metres more than the one below, eased by `t` (0 = assembled, 1 = exploded).
 */
export function explodeOffset(layerIndex: number, t: number, spacing = 0.6): number {
  return Math.max(0, layerIndex) * spacing * easeInOut(t);
}

/** Distance needed to frame a sphere of `radius` in a camera with vertical `fovDeg` and `aspect`. */
export function frameDistance(radius: number, fovDeg: number, aspect: number): number {
  const vFov = (fovDeg * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
  const limiting = Math.min(vFov, hFov);
  return radius / Math.sin(limiting / 2);
}
