import { furniture } from '../logic/catalog';

/**
 * Parametric furniture as primitive parts (pure data — tested without WebGL).
 * Local space: origin on the floor at the footprint centre, front facing +Z.
 */

export type PartShape = 'box' | 'cylinder' | 'sphere';

export interface Part {
  shape: PartShape;
  /** box: [w, h, d]; cylinder: [radiusTop, height, radiusBottom]; sphere: [rx, ry, rz]. */
  size: [number, number, number];
  position: [number, number, number];
  /** Material slot id, or a fixed finish for non-configurable details. */
  slot?: string;
  fixed?: { color: string; roughness: number; emissive?: boolean };
  castShadow?: boolean;
}

const box = (size: Part['size'], position: Part['position'], slot: string): Part => ({
  shape: 'box',
  size,
  position,
  slot,
});
const cyl = (
  rTop: number,
  h: number,
  rBottom: number,
  position: Part['position'],
  slot: string,
): Part => ({
  shape: 'cylinder',
  size: [rTop, h, rBottom],
  position,
  slot,
});
const fixed = (
  part: Omit<Part, 'slot'>,
  color: string,
  roughness = 0.8,
  emissive = false,
): Part => ({ ...part, fixed: { color, roughness, emissive } });

function cornerLegs(
  w: number,
  d: number,
  h: number,
  inset: number,
  size: number,
  slot: string,
  round = false,
): Part[] {
  const x = w / 2 - inset;
  const z = d / 2 - inset;
  return [
    [-x, -z],
    [x, -z],
    [-x, z],
    [x, z],
  ].map(([px, pz]) =>
    round
      ? cyl(size, h, size * 0.7, [px!, h / 2, pz!], slot)
      : box([size, h, size], [px!, h / 2, pz!], slot),
  );
}

function upholstered(w: number, d: number, h: number, cushions: number): Part[] {
  const leg = 0.1;
  const arm = 0.18;
  const seatTop = 0.44;
  const parts: Part[] = [...cornerLegs(w, d, leg, 0.12, 0.022, 'legs', true)];
  parts.push(box([w, 0.2, d], [0, leg + 0.1, 0], 'upholstery'));
  const inner = w - arm * 2;
  const cushionW = inner / cushions;
  for (let i = 0; i < cushions; i += 1) {
    parts.push(
      box(
        [cushionW - 0.015, seatTop - leg - 0.2, d - 0.26],
        [-inner / 2 + cushionW * (i + 0.5), (leg + 0.2 + seatTop) / 2, 0.1],
        'upholstery',
      ),
    );
  }
  parts.push(box([w, h - leg - 0.2, 0.2], [0, (h + leg + 0.2) / 2, -d / 2 + 0.1], 'upholstery'));
  parts.push(
    box([arm, 0.62 - leg - 0.2, d], [-(w / 2 - arm / 2), (0.62 + leg + 0.2) / 2, 0], 'upholstery'),
  );
  parts.push(
    box([arm, 0.62 - leg - 0.2, d], [w / 2 - arm / 2, (0.62 + leg + 0.2) / 2, 0], 'upholstery'),
  );
  return parts;
}

const BOOK_TONES = ['#8c6f56', '#3f4a52', '#c9b79c', '#6b3f32', '#d8d2c4', '#2f2d2a', '#a58e6f'];

export function furnitureParts(type: string): Part[] {
  const def = furniture(type);
  if (!def) return [];
  const { width: w, depth: d, height: h } = def;
  switch (type) {
    case 'sofa':
      return upholstered(w, d, h, 2);
    case 'armchair':
      return upholstered(w, d, h, 1);
    case 'dining-chair': {
      const seat = 0.46;
      return [
        ...cornerLegs(w, d, seat - 0.03, 0.03, 0.035, 'frame'),
        box([w, 0.03, d], [0, seat - 0.015, 0], 'frame'),
        box([w - 0.04, 0.04, d - 0.06], [0, seat + 0.02, 0.01], 'upholstery'),
        box([0.035, h - seat, 0.035], [-(w / 2 - 0.03), (h + seat) / 2, -(d / 2 - 0.03)], 'frame'),
        box([0.035, h - seat, 0.035], [w / 2 - 0.03, (h + seat) / 2, -(d / 2 - 0.03)], 'frame'),
        box([w, 0.16, 0.025], [0, h - 0.1, -(d / 2 - 0.03)], 'frame'),
      ];
    }
    case 'bench':
      return [
        box([0.05, h - 0.1, d], [-(w / 2 - 0.08), (h - 0.1) / 2, 0], 'frame'),
        box([0.05, h - 0.1, d], [w / 2 - 0.08, (h - 0.1) / 2, 0], 'frame'),
        box([w, 0.04, d], [0, h - 0.08, 0], 'frame'),
        box([w - 0.06, 0.06, d - 0.04], [0, h - 0.03, 0], 'upholstery'),
      ];
    case 'coffee-table':
      return [
        box([w, 0.05, d], [0, h - 0.025, 0], 'top'),
        box([0.07, h - 0.05, d - 0.12], [-(w / 2 - 0.18), (h - 0.05) / 2, 0], 'base'),
        box([0.07, h - 0.05, d - 0.12], [w / 2 - 0.18, (h - 0.05) / 2, 0], 'base'),
      ];
    case 'side-table':
      return [
        cyl(w / 2, 0.035, w / 2, [0, h - 0.0175, 0], 'top'),
        cyl(0.025, h - 0.055, 0.025, [0, (h - 0.035) / 2 + 0.01, 0], 'base'),
        cyl(0.17, 0.02, 0.18, [0, 0.01, 0], 'base'),
      ];
    case 'dining-table':
      return [
        box([w, 0.05, d], [0, h - 0.025, 0], 'top'),
        ...cornerLegs(w, d, h - 0.05, 0.12, 0.07, 'legs'),
      ];
    case 'desk':
      return [
        box([w, 0.035, d], [0, h - 0.0175, 0], 'top'),
        ...cornerLegs(w, d, h - 0.035, 0.05, 0.025, 'legs'),
        box([w - 0.1, 0.03, 0.02], [0, h - 0.06, -(d / 2 - 0.05)], 'legs'),
      ];
    case 'sideboard': {
      const plinth = 0.1;
      const body = h - plinth - 0.03;
      return [
        ...cornerLegs(w, d, plinth, 0.08, 0.04, 'body'),
        box([w, body, d], [0, plinth + body / 2, 0], 'body'),
        box([w + 0.02, 0.03, d + 0.02], [0, h - 0.015, 0], 'top'),
        fixed(
          {
            shape: 'box',
            size: [0.004, body - 0.06, 0.004],
            position: [0, plinth + body / 2, d / 2 + 0.001],
          },
          '#2b2724',
          0.6,
        ),
        fixed(
          {
            shape: 'box',
            size: [0.004, body - 0.06, 0.004],
            position: [-w / 4, plinth + body / 2, d / 2 + 0.001],
          },
          '#2b2724',
          0.6,
        ),
        fixed(
          {
            shape: 'box',
            size: [0.004, body - 0.06, 0.004],
            position: [w / 4, plinth + body / 2, d / 2 + 0.001],
          },
          '#2b2724',
          0.6,
        ),
      ];
    }
    case 'bookshelf': {
      const parts: Part[] = [
        box([0.03, h, d], [-(w / 2 - 0.015), h / 2, 0], 'body'),
        box([0.03, h, d], [w / 2 - 0.015, h / 2, 0], 'body'),
        box([w, h, 0.015], [0, h / 2, -(d / 2 - 0.0075)], 'body'),
      ];
      const shelves = 5;
      for (let i = 0; i < shelves; i += 1) {
        const y = 0.04 + (i * (h - 0.06)) / (shelves - 1);
        parts.push(box([w - 0.06, 0.025, d - 0.02], [0, y, 0.005], 'body'));
        if (i === shelves - 1) continue;
        // A row of books on each shelf: deterministic widths and tones.
        let x = -(w / 2) + 0.06 + (i % 2) * 0.12;
        const shelfGap = (h - 0.06) / (shelves - 1) - 0.06;
        for (let b = 0; b < 9 && x < w / 2 - 0.12; b += 1) {
          const bookW = 0.025 + ((b * 7 + i * 3) % 5) * 0.008;
          const bookH = shelfGap * (0.6 + ((b * 5 + i) % 4) * 0.08);
          parts.push(
            fixed(
              {
                shape: 'box',
                size: [bookW, bookH, d * 0.7],
                position: [x + bookW / 2, y + 0.0125 + bookH / 2, 0.01],
              },
              BOOK_TONES[(b + i * 2) % BOOK_TONES.length]!,
              0.85,
            ),
          );
          x += bookW + 0.004;
        }
      }
      return parts;
    }
    case 'bed': {
      const base = 0.32;
      return [
        ...cornerLegs(w, d, 0.06, 0.1, 0.05, 'frame'),
        box([w, base - 0.06, d], [0, 0.06 + (base - 0.06) / 2, 0], 'frame'),
        fixed(
          { shape: 'box', size: [w - 0.1, 0.2, d - 0.14], position: [0, base + 0.1, 0.03] },
          '#f1eee8',
          0.95,
        ),
        box([w - 0.06, 0.07, d * 0.62], [0, base + 0.2 + 0.035, d * 0.17], 'upholstery'),
        fixed(
          {
            shape: 'box',
            size: [w * 0.4, 0.12, 0.42],
            position: [-w * 0.23, base + 0.26, -d / 2 + 0.36],
          },
          '#f6f3ee',
          0.95,
        ),
        fixed(
          {
            shape: 'box',
            size: [w * 0.4, 0.12, 0.42],
            position: [w * 0.23, base + 0.26, -d / 2 + 0.36],
          },
          '#f6f3ee',
          0.95,
        ),
        box([w + 0.04, h, 0.08], [0, h / 2, -d / 2 + 0.04], 'frame'),
      ];
    }
    case 'floor-lamp':
      return [
        cyl(0.15, 0.03, 0.16, [0, 0.015, 0], 'stand'),
        cyl(0.012, h - 0.3, 0.012, [0, (h - 0.3) / 2 + 0.03, 0], 'stand'),
        { ...cyl(0.15, 0.3, 0.2, [0, h - 0.15, 0], 'upholstery'), castShadow: false },
        fixed(
          { shape: 'sphere', size: [0.06, 0.06, 0.06], position: [0, h - 0.18, 0] },
          '#fff4dc',
          0.4,
          true,
        ),
      ];
    case 'rug':
      return [{ ...box([w, h, d], [0, h / 2, 0], 'upholstery'), castShadow: false }];
    case 'plant':
      return [
        cyl(0.2, 0.42, 0.16, [0, 0.21, 0], 'pot'),
        fixed(
          { shape: 'cylinder', size: [0.015, 0.45, 0.02], position: [0, 0.6, 0] },
          '#5a4632',
          0.9,
        ),
        fixed({ shape: 'sphere', size: [0.3, 0.26, 0.28], position: [0, 0.92, 0] }, '#5d6f4c', 0.9),
        fixed(
          { shape: 'sphere', size: [0.17, 0.17, 0.17], position: [0.1, 1.1, 0.05] },
          '#6b7d57',
          0.9,
        ),
        fixed(
          { shape: 'sphere', size: [0.17, 0.15, 0.17], position: [-0.1, 1.06, -0.06] },
          '#53653f',
          0.9,
        ),
      ];
    default:
      return [box([w, h, d], [0, h / 2, 0], def.slots[0]?.id ?? 'body')];
  }
}

/** Local position of a lamp's light source (null for non-emitting pieces). */
export function lightAnchor(type: string): [number, number, number] | null {
  const def = furniture(type);
  return def?.emitsLight ? [0, def.height - 0.2, 0] : null;
}
