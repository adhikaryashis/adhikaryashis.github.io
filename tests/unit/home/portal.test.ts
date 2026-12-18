import { describe, expect, it } from 'vitest';
import {
  archOutline,
  buildColonnade,
  dollyZ,
  lensShift,
  POSTER,
  posterFraming,
  slabOutline,
  travertineData,
} from '../../../packages/three-engine/src/portal/index.ts';
import { buildPortal } from '@/design-system/visuals/portal';

/** Shoelace area: positive for counter-clockwise polygons (y up). */
function signedArea(points: Array<[number, number]>): number {
  let area = 0;
  for (let i = 0; i < points.length; i += 1) {
    const [x0, y0] = points[i] as [number, number];
    const [x1, y1] = points[(i + 1) % points.length] as [number, number];
    area += x0 * y1 - x1 * y0;
  }
  return area / 2;
}

/** Projects a world point through the poster camera to poster pixels (1600 × 1000). */
function project(c: ReturnType<typeof buildColonnade>, x: number, y: number, z: number) {
  const focal = POSTER.height / 2 / Math.tan((c.fovDeg * Math.PI) / 360);
  const depth = c.cameraDistance - z;
  return {
    x: POSTER.focusX * POSTER.width + (x / depth) * focal,
    y: POSTER.focusY * POSTER.height - ((y - c.eyeHeight) / depth) * focal,
  };
}

describe('buildColonnade', () => {
  const c = buildColonnade();

  it('derives a believable architectural scale from the poster', () => {
    expect(c.apertureWidth).toBe(3.2);
    expect(c.eyeHeight).toBeCloseTo(2.588, 2);
    expect(c.crownHeight).toBeCloseTo(5.176, 2);
    expect(c.springHeight).toBeCloseTo(c.crownHeight - c.apertureWidth / 2);
    expect(c.cameraDistance).toBeGreaterThan(5);
    expect(c.spacing).toBeCloseTo(POSTER.depthFactor * c.cameraDistance);
    expect(c.wallThickness).toBeCloseTo(POSTER.wallThickness * c.spacing);
  });

  it('places frames along −Z with tones from near to far', () => {
    expect(c.frames).toHaveLength(POSTER.frames);
    expect(c.frames[0]).toEqual({ index: 0, z: 0, depthTone: 0 });
    expect(c.frames.at(-1)?.depthTone).toBe(1);
    c.frames.slice(1).forEach((frame, i) => {
      expect(frame.z).toBeCloseTo((c.frames[i]?.z ?? 0) - c.spacing);
    });
  });

  it('projects onto the same pixels as the SVG poster (same vanishing point and frame scale)', () => {
    const poster = buildPortal();
    const vx = POSTER.focusX * poster.width;
    const openW = poster.width * POSTER.openingWidth;
    for (const frame of c.frames) {
      const scale = 1 / (1 + frame.index * POSTER.depthFactor);
      // Left jamb at the floor, and the crown, for each frame.
      const foot = project(c, -c.apertureWidth / 2, 0, frame.z);
      expect(foot.x).toBeCloseTo(vx + (vx - openW / 2 - vx) * scale, 0);
      expect(foot.y).toBeCloseTo(
        POSTER.focusY * poster.height + (poster.height - POSTER.focusY * poster.height) * scale,
        0,
      );
      const crown = project(c, 0, c.crownHeight, frame.z);
      const crownPoster =
        POSTER.focusY * poster.height +
        (POSTER.openingTop * poster.height - POSTER.focusY * poster.height) * scale;
      expect(crown.y).toBeCloseTo(crownPoster, 0);
    }
  });

  it('rejects impossible specs', () => {
    expect(() => buildColonnade({ apertureWidth: 0 })).toThrow();
    expect(() => buildColonnade({ frames: 0 })).toThrow();
  });
});

describe('slab and arch outlines', () => {
  const c = buildColonnade();

  it('slab outline is a counter-clockwise simple polygon with the arch notched out of the bottom', () => {
    const points = slabOutline(c);
    expect(signedArea(points)).toBeGreaterThan(0);
    const fullArea = 2 * c.wallHalfWidth * c.wallHeight;
    const opening = c.apertureWidth * c.springHeight + (Math.PI * (c.apertureWidth / 2) ** 2) / 2;
    expect(signedArea(points)).toBeCloseTo(fullArea - opening, 0);
    const top = Math.max(...points.map(([, y]) => y));
    expect(top).toBe(c.wallHeight);
    // The crown of the arch is in the outline.
    expect(points.some(([x, y]) => Math.abs(x) < 1e-9 && Math.abs(y - c.crownHeight) < 1e-9)).toBe(
      true,
    );
  });

  it('arch outline is symmetric and peaks at spring + radius', () => {
    const points = archOutline(2, 3, 16);
    const xs = points.map(([x]) => x).sort((a, b) => a - b);
    expect(xs[0]).toBeCloseTo(-1);
    expect(xs.at(-1)).toBeCloseTo(1);
    expect(Math.max(...points.map(([, y]) => y))).toBeCloseTo(4);
    expect(points).toHaveLength(2 + 17);
  });
});

describe('posterFraming and lensShift', () => {
  it('matches the poster exactly at its own aspect ratio', () => {
    const f = posterFraming(1600, 1000, 50);
    expect(f.focusX).toBeCloseTo(POSTER.focusX);
    expect(f.focusY).toBeCloseTo(POSTER.focusY);
    expect(f.fovDeg).toBeCloseTo(50);
    expect(posterFraming(800, 500, 50).focusX).toBeCloseTo(POSTER.focusX);
  });

  it('follows preserveAspectRatio="xMidYMid slice" on a phone: vanishing point drifts right, FOV unchanged', () => {
    const f = posterFraming(390, 844, 50);
    // Poster scaled to the height (0.844), centred: 1024 · 0.844 − (1350.4 − 390) / 2.
    expect(f.focusX).toBeCloseTo((1024 * 0.844 - (1600 * 0.844 - 390) / 2) / 390, 5);
    expect(f.focusX).toBeGreaterThan(POSTER.focusX);
    expect(f.focusY).toBeCloseTo(POSTER.focusY);
    expect(f.fovDeg).toBeCloseTo(50);
  });

  it('crops top and bottom on ultra-wide screens, narrowing the vertical FOV', () => {
    const f = posterFraming(2560, 1080, 50);
    expect(f.focusX).toBeCloseTo(POSTER.focusX);
    expect(f.fovDeg).toBeLessThan(50);
    expect(f.focusY).toBeCloseTo(0.5 + ((POSTER.focusY - 0.5) * ((2560 / 1600) * 1000)) / 1080, 5);
  });

  it('falls back to the poster values for an empty viewport', () => {
    expect(posterFraming(0, 0, 50)).toEqual({
      focusX: POSTER.focusX,
      focusY: POSTER.focusY,
      fovDeg: 50,
    });
  });

  it('shifts the principal point opposite to the focus offset', () => {
    expect(lensShift(1000, 800, 0.5, 0.5)).toEqual({ x: 0, y: 0 });
    const shift = lensShift(1600, 1000, 0.64, 0.56);
    expect(shift.x).toBeCloseTo(-224);
    expect(shift.y).toBeCloseTo(-60);
  });
});

describe('dollyZ (scroll → camera)', () => {
  const c = buildColonnade();

  it('starts exactly at the poster camera and ends past the first portals', () => {
    expect(dollyZ(0, c)).toBeCloseTo(c.cameraDistance);
    expect(dollyZ(1, c)).toBeCloseTo(-c.spacing * 1.6);
    expect(dollyZ(1, c, { framesTravelled: 3 })).toBeCloseTo(-c.spacing * 3);
  });

  it('moves forward monotonically and clamps outside 0–1', () => {
    let previous = Infinity;
    for (let p = 0; p <= 1; p += 0.05) {
      const z = dollyZ(p, c);
      expect(z).toBeLessThanOrEqual(previous);
      previous = z;
    }
    expect(dollyZ(-1, c)).toBe(dollyZ(0, c));
    expect(dollyZ(2, c)).toBe(dollyZ(1, c));
  });

  it('eases in and out (slow at both ends)', () => {
    const total = dollyZ(0, c) - dollyZ(1, c);
    const firstStep = dollyZ(0, c) - dollyZ(0.1, c);
    const middleStep = dollyZ(0.45, c) - dollyZ(0.55, c);
    expect(firstStep).toBeLessThan(middleStep);
    expect(middleStep).toBeGreaterThan(total * 0.1);
  });
});

describe('travertineData', () => {
  it('is deterministic per seed and differs between seeds', () => {
    expect(travertineData({ size: 16, seed: 3 })).toEqual(travertineData({ size: 16, seed: 3 }));
    expect(travertineData({ size: 16, seed: 3 })).not.toEqual(
      travertineData({ size: 16, seed: 4 }),
    );
  });

  it('produces opaque, near-white, warm texels (subtle variation, never a colour shift)', () => {
    const data = travertineData({ size: 32, seed: 9 });
    expect(data).toHaveLength(32 * 32 * 4);
    for (let i = 0; i < data.length; i += 4) {
      const [red, green, blue, alpha] = [
        data[i],
        data[i + 1],
        data[i + 2],
        data[i + 3],
      ] as number[];
      expect(alpha).toBe(255);
      expect(red).toBeGreaterThanOrEqual(185);
      expect(red).toBeGreaterThanOrEqual(green as number);
      expect(green).toBeGreaterThanOrEqual(blue as number);
    }
  });

  it('darkens tile joints along the top and left edges', () => {
    const plain = travertineData({ size: 32, seed: 2 });
    const tiled = travertineData({ size: 32, seed: 2, joint: 1 });
    const texel = (d: Uint8Array, x: number, y: number) => d[(y * 32 + x) * 4] as number;
    expect(texel(tiled, 0, 10)).toBeLessThan(texel(plain, 0, 10));
    expect(texel(tiled, 10, 0)).toBeLessThan(texel(plain, 10, 0));
  });

  it('validates its options', () => {
    expect(() => travertineData({ size: 4 })).toThrow();
    expect(() => travertineData({ size: 16, joint: 8 })).toThrow();
  });
});
