import { createRng, r } from './random';

/**
 * Seeded contour generators for material swatches: veining for stone, grain
 * for timber, brushing for metal, speckle for mineral, weave for textile and
 * clouding for plaster. Each returns SVG path data in a 0–100 square.
 */

export type SwatchPattern = 'veined' | 'grain' | 'brushed' | 'speckle' | 'weave' | 'cloud';

export interface SwatchStroke {
  d: string;
  width: number;
  opacity: number;
}

export interface SwatchDot {
  cx: number;
  cy: number;
  radius: number;
  opacity: number;
}

export interface SwatchArtwork {
  strokes: SwatchStroke[];
  dots: SwatchDot[];
}

export function swatchArtwork(pattern: SwatchPattern, seed: string): SwatchArtwork {
  const rng = createRng(`${seed}:${pattern}`);
  const strokes: SwatchStroke[] = [];
  const dots: SwatchDot[] = [];

  switch (pattern) {
    case 'veined': {
      const veins = rng.int(3, 5);
      for (let v = 0; v < veins; v += 1) {
        let x = rng.range(-10, 60);
        let y = rng.range(-10, 110);
        let d = `M${r(x)} ${r(y)}`;
        const segments = rng.int(4, 7);
        for (let s = 0; s < segments; s += 1) {
          const nx = x + rng.range(12, 30);
          const ny = y + rng.range(-22, 22);
          d += ` Q${r(x + rng.range(4, 14))} ${r(y + rng.range(-18, 18))} ${r(nx)} ${r(ny)}`;
          x = nx;
          y = ny;
        }
        strokes.push({ d, width: r(rng.range(0.3, 1.4), 2), opacity: r(rng.range(0.35, 0.8), 2) });
      }
      break;
    }
    case 'grain': {
      const lines = rng.int(12, 18);
      const phase = rng.range(0, Math.PI * 2);
      for (let i = 0; i < lines; i += 1) {
        const baseY = (i + 0.5) * (100 / lines);
        const amp = rng.range(0.8, 3.2);
        let d = `M-2 ${r(baseY)}`;
        for (let x = 0; x <= 104; x += 8) {
          d += ` L${x} ${r(baseY + Math.sin(x / 14 + phase + i * 0.7) * amp)}`;
        }
        strokes.push({ d, width: r(rng.range(0.3, 0.9), 2), opacity: r(rng.range(0.35, 0.7), 2) });
      }
      break;
    }
    case 'brushed': {
      const lines = rng.int(40, 60);
      for (let i = 0; i < lines; i += 1) {
        const y = rng.range(0, 100);
        const x = rng.range(-10, 60);
        strokes.push({
          d: `M${r(x)} ${r(y)} H${r(x + rng.range(30, 90))}`,
          width: 0.25,
          opacity: r(rng.range(0.2, 0.6), 2),
        });
      }
      break;
    }
    case 'speckle': {
      const count = rng.int(70, 110);
      for (let i = 0; i < count; i += 1) {
        dots.push({
          cx: r(rng.range(0, 100)),
          cy: r(rng.range(0, 100)),
          radius: r(rng.range(0.25, 1.1), 2),
          opacity: r(rng.range(0.25, 0.7), 2),
        });
      }
      break;
    }
    case 'weave': {
      const pitch = rng.range(3.4, 4.6);
      for (let y = pitch / 2; y < 100; y += pitch)
        strokes.push({ d: `M0 ${r(y)} H100`, width: 0.9, opacity: 0.35 });
      for (let x = pitch / 2; x < 100; x += pitch)
        strokes.push({ d: `M${r(x)} 0 V100`, width: 0.6, opacity: 0.22 });
      break;
    }
    case 'cloud': {
      const blobs = rng.int(6, 9);
      for (let i = 0; i < blobs; i += 1) {
        dots.push({
          cx: r(rng.range(0, 100)),
          cy: r(rng.range(0, 100)),
          radius: r(rng.range(14, 32)),
          opacity: r(rng.range(0.12, 0.3), 2),
        });
      }
      break;
    }
  }
  return { strokes, dots };
}
