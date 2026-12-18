/**
 * Procedural travertine: horizontal sedimentary bands with a slow warp and
 * sparse pores, generated on the CPU into an RGBA buffer (no image download).
 * Values are near-white so the texture multiplies the material colour by a
 * subtle 0.84–1.0, giving variation without changing the stone tone.
 */

function mulberry32(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 1D value noise over a periodic lattice of `lattice` random values. */
function periodicNoise(values: Float32Array, t: number): number {
  const n = values.length;
  const x = ((t % n) + n) % n;
  const i = Math.floor(x);
  const f = x - i;
  const a = values[i] ?? 0;
  const b = values[(i + 1) % n] ?? 0;
  const s = f * f * (3 - 2 * f);
  return a + (b - a) * s;
}

export interface TravertineOptions {
  size?: number;
  seed?: number;
  /** Width in texels of a darker tile joint along the top and left edges (0 = none). */
  joint?: number;
}

/** Tileable RGBA8 data, row-major, `size × size`. */
export function travertineData({
  size = 128,
  seed = 7,
  joint = 0,
}: TravertineOptions = {}): Uint8Array {
  if (!Number.isInteger(size) || size < 8) throw new Error('size must be an integer ≥ 8');
  if (!Number.isInteger(joint) || joint < 0 || joint >= size / 2)
    throw new Error('joint must be an integer in [0, size / 2)');
  const rng = mulberry32(seed);
  const lattice = (count: number) => Float32Array.from({ length: count }, () => rng());
  const bands = lattice(16);
  const fine = lattice(32);
  const warp = lattice(8);
  const data = new Uint8Array(size * size * 4);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const v = y / size;
      // Warp the band coordinate by a gentle horizontal wave (periodic in u).
      const w = periodicNoise(warp, u * warp.length) - 0.5;
      const bandT = (v + w * 0.04) * bands.length;
      const band = periodicNoise(bands, bandT);
      const streak = periodicNoise(fine, (v + w * 0.05) * fine.length);
      let shade = 0.955 + band * 0.025 + (streak - 0.5) * 0.02;
      shade = Math.min(1, Math.max(0.84, shade));
      const value = Math.round(shade * 255);
      const o = (y * size + x) * 4;
      data[o] = value;
      data[o + 1] = Math.round(value * 0.985);
      data[o + 2] = Math.round(value * 0.955);
      data[o + 3] = 255;
    }
  }

  // Tile joints: a darker border so the texture repeats as laid stone tiles.
  if (joint > 0) {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (x >= joint && y >= joint) continue;
        const o = (y * size + x) * 4;
        data[o] = Math.round((data[o] ?? 255) * 0.78);
        data[o + 1] = Math.round((data[o + 1] ?? 255) * 0.78);
        data[o + 2] = Math.round((data[o + 2] ?? 255) * 0.78);
      }
    }
  }

  // Pores: short horizontal voids, darker, sparse.
  const pores = Math.round(size * size * 0.0012);
  for (let p = 0; p < pores; p += 1) {
    const px = Math.floor(rng() * size);
    const py = Math.floor(rng() * size);
    const length = 1 + Math.floor(rng() * 4);
    for (let k = 0; k < length; k += 1) {
      const o = (py * size + ((px + k) % size)) * 4;
      data[o] = Math.round((data[o] ?? 255) * 0.93);
      data[o + 1] = Math.round((data[o + 1] ?? 255) * 0.93);
      data[o + 2] = Math.round((data[o + 2] ?? 255) * 0.93);
    }
  }
  return data;
}
