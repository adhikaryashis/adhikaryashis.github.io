import sharp from 'sharp';
import { floorPowerOfTwo } from './sources.ts';

/**
 * Normalises downloaded maps into the studio source format:
 *   baseColor.jpg (sRGB), normal.jpg (OpenGL / glTF convention, q95), orm.jpg (R=AO, G=rough, B=metal, q95)
 * All maps are powers of two ≤ maxSize. JPEG keeps the LFS-bound sources small;
 * the optimizer re-encodes everything to KTX2 anyway.
 */

export interface PackOptions {
  maxSize?: number;
}

async function targetSize(
  input: Uint8Array,
  maxSize: number,
): Promise<{ width: number; height: number }> {
  const meta = await sharp(input).metadata();
  if (!meta.width || !meta.height) throw new Error('Unreadable image');
  return {
    width: floorPowerOfTwo(meta.width, maxSize),
    height: floorPowerOfTwo(meta.height, maxSize),
  };
}

export async function packBaseColor(
  input: Uint8Array,
  { maxSize = 2048 }: PackOptions = {},
): Promise<Buffer> {
  const { width, height } = await targetSize(input, maxSize);
  return sharp(input)
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

/** Alpha-masked colour (leaf cards): RGB from the colour map, A from the opacity map, as PNG. */
export async function packBaseColorAlpha(
  color: Uint8Array,
  opacity: Uint8Array,
  { maxSize = 2048 }: PackOptions = {},
): Promise<Buffer> {
  const { width, height } = await targetSize(color, maxSize);
  const alpha = await greyChannel(opacity, width, height, 1);
  // sharp applies removeAlpha after joinChannel within one pipeline, so build RGB first.
  const rgb = await sharp(color)
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .raw()
    .toBuffer();
  return sharp(rgb, { raw: { width, height, channels: 3 } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Normal and ORM maps are data: high quality, no chroma subsampling. */
export async function packDataMap(
  input: Uint8Array,
  { maxSize = 2048 }: PackOptions = {},
): Promise<Buffer> {
  const { width, height } = await targetSize(input, maxSize);
  return sharp(input)
    .resize(width, height, { fit: 'fill' })
    .removeAlpha()
    .toColourspace('srgb')
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();
}

async function greyChannel(
  input: Uint8Array | null,
  width: number,
  height: number,
  fallback: number,
): Promise<Buffer> {
  if (!input) return Buffer.alloc(width * height, Math.round(fallback * 255));
  return sharp(input)
    .resize(width, height, { fit: 'fill' })
    .greyscale()
    .extractChannel(0)
    .raw()
    .toBuffer();
}

/** Packs separate AO / roughness / metalness maps into one ORM image. */
export async function packOrmChannels(
  maps: { ao: Uint8Array | null; roughness: Uint8Array; metalness: Uint8Array | null },
  { maxSize = 2048, metalness = 0 }: PackOptions & { metalness?: number } = {},
): Promise<Buffer> {
  const { width, height } = await targetSize(maps.roughness, maxSize);
  const [r, g, b] = await Promise.all([
    greyChannel(maps.ao, width, height, 1),
    greyChannel(maps.roughness, width, height, 1),
    greyChannel(maps.metalness, width, height, metalness),
  ]);
  const interleaved = Buffer.alloc(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    interleaved[i * 3] = r[i]!;
    interleaved[i * 3 + 1] = g[i]!;
    interleaved[i * 3 + 2] = b[i]!;
  }
  return sharp(interleaved, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer();
}
