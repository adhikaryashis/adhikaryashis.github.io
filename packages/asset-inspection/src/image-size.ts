import { read as readKtx2 } from 'ktx-parse';
import type { TextureStat } from '@studio/asset-schema';

/**
 * Image header parsing (PNG, JPEG, WebP, AVIF, KTX2) and GPU-memory estimates.
 * Pure byte inspection: no decoding, no DOM, no Node APIs, so it runs in the
 * Asset Laboratory (browser) and in the Node CLIs alike.
 */

export type TextureCompression = TextureStat['compression'];

export interface ImageSize {
  width: number;
  height: number;
  compression: TextureCompression;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const KTX2_IDENTIFIER = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];

/** KTX2 supercompressionScheme value for BasisLZ (ETC1S payloads). */
const SUPERCOMPRESSION_BASISLZ = 1;
/** Khronos Data Format colour model for UASTC. */
const DF_MODEL_UASTC = 166;
/** Khronos Data Format colour model for ETC1S (when not BasisLZ-supercompressed). */
const DF_MODEL_ETC1S = 163;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = offset; i < offset + length && i < bytes.length; i++)
    out += String.fromCharCode(bytes[i]!);
  return out;
}

function u16be(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
}

function u16le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function u24le(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
}

function u32be(bytes: Uint8Array, offset: number): number {
  return (
    (((bytes[offset] ?? 0) << 24) >>> 0) +
    ((bytes[offset + 1] ?? 0) << 16) +
    ((bytes[offset + 2] ?? 0) << 8) +
    (bytes[offset + 3] ?? 0)
  );
}

function u32le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) +
    ((bytes[offset + 1] ?? 0) << 8) +
    ((bytes[offset + 2] ?? 0) << 16) +
    (((bytes[offset + 3] ?? 0) << 24) >>> 0)
  );
}

/** Maps a glTF image MIME type to the compression label used in reports. */
export function compressionFromMimeType(mimeType: string): TextureCompression {
  switch (mimeType.toLowerCase()) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpeg';
    case 'image/webp':
      return 'webp';
    case 'image/avif':
      return 'avif';
    case 'image/ktx2':
      return 'ktx2-other';
    default:
      return 'unknown';
  }
}

function readPng(bytes: Uint8Array): ImageSize {
  // IHDR is always the first chunk: length(4) "IHDR"(4) width(4) height(4).
  if (bytes.length < 24 || ascii(bytes, 12, 4) !== 'IHDR')
    return { width: 0, height: 0, compression: 'png' };
  return { width: u32be(bytes, 16), height: u32be(bytes, 20), compression: 'png' };
}

function readJpeg(bytes: Uint8Array): ImageSize {
  let offset = 2;
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) return { width: 0, height: 0, compression: 'jpeg' };
    const marker = bytes[offset + 1]!;
    if (marker === 0xff) {
      offset += 1; // fill byte
      continue;
    }
    // Standalone markers carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      offset += 2;
      continue;
    }
    const length = u16be(bytes, offset + 2);
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) {
      if (offset + 9 > bytes.length) break;
      return {
        width: u16be(bytes, offset + 7),
        height: u16be(bytes, offset + 5),
        compression: 'jpeg',
      };
    }
    if (length < 2) break;
    offset += 2 + length;
  }
  return { width: 0, height: 0, compression: 'jpeg' };
}

function readWebp(bytes: Uint8Array): ImageSize {
  const chunk = ascii(bytes, 12, 4);
  if (chunk === 'VP8 ' && bytes.length >= 30) {
    return {
      width: u16le(bytes, 26) & 0x3fff,
      height: u16le(bytes, 28) & 0x3fff,
      compression: 'webp',
    };
  }
  if (chunk === 'VP8L' && bytes.length >= 25 && bytes[20] === 0x2f) {
    const b0 = bytes[21]!;
    const b1 = bytes[22]!;
    const b2 = bytes[23]!;
    const b3 = bytes[24]!;
    return {
      width: 1 + (b0 | ((b1 & 0x3f) << 8)),
      height: 1 + ((b1 >> 6) | (b2 << 2) | ((b3 & 0x0f) << 10)),
      compression: 'webp',
    };
  }
  if (chunk === 'VP8X' && bytes.length >= 30) {
    return { width: 1 + u24le(bytes, 24), height: 1 + u24le(bytes, 27), compression: 'webp' };
  }
  return { width: 0, height: 0, compression: 'webp' };
}

function readAvif(bytes: Uint8Array): ImageSize {
  // The image spatial extents ('ispe') property: size(4) 'ispe'(4) version+flags(4) width(4) height(4).
  for (let i = 4; i + 16 <= bytes.length; i++) {
    if (bytes[i] === 0x69 && ascii(bytes, i, 4) === 'ispe') {
      return { width: u32be(bytes, i + 8), height: u32be(bytes, i + 12), compression: 'avif' };
    }
  }
  return { width: 0, height: 0, compression: 'avif' };
}

function readKtx2Image(bytes: Uint8Array): ImageSize {
  try {
    const container = readKtx2(bytes);
    let compression: TextureCompression = 'ktx2-other';
    const colorModel = container.dataFormatDescriptor[0]?.colorModel;
    if (
      container.supercompressionScheme === SUPERCOMPRESSION_BASISLZ ||
      colorModel === DF_MODEL_ETC1S
    ) {
      compression = 'ktx2-etc1s';
    } else if (colorModel === DF_MODEL_UASTC) {
      compression = 'ktx2-uastc';
    }
    return { width: container.pixelWidth, height: container.pixelHeight, compression };
  } catch {
    // Truncated or otherwise unreadable container: fall back to the fixed header.
    // Header layout: identifier(12) vkFormat(4) typeSize(4) pixelWidth(4) pixelHeight(4) … supercompressionScheme @44.
    if (bytes.length < 48) return { width: 0, height: 0, compression: 'ktx2-other' };
    const scheme = u32le(bytes, 44);
    return {
      width: u32le(bytes, 20),
      height: u32le(bytes, 24),
      compression: scheme === SUPERCOMPRESSION_BASISLZ ? 'ktx2-etc1s' : 'ktx2-other',
    };
  }
}

/**
 * Reads the pixel dimensions and compression family of an encoded image from its
 * header bytes. The container is detected from magic bytes first (a mislabelled
 * MIME type does not fool it); unrecognised bytes return 0×0 and the compression
 * implied by `mimeType`.
 */
export function readImageSize(bytes: Uint8Array, mimeType: string): ImageSize {
  if (startsWith(bytes, PNG_SIGNATURE)) return readPng(bytes);
  if (startsWith(bytes, KTX2_IDENTIFIER)) return readKtx2Image(bytes);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return readJpeg(bytes);
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return readWebp(bytes);
  if (ascii(bytes, 4, 4) === 'ftyp' && ['avif', 'avis'].includes(ascii(bytes, 8, 4)))
    return readAvif(bytes);
  return { width: 0, height: 0, compression: compressionFromMimeType(mimeType) };
}

/** Mip chain overhead: a full chain adds one third on top of the base level. */
const MIP_FACTOR = 4 / 3;

/**
 * ESTIMATED GPU memory for one texture including its mip chain — an estimate,
 * never a measurement:
 * - ETC1S / UASTC KTX2 is assumed to be transcoded to a block format such as
 *   BC7 or ASTC 4×4: 1 byte per pixel.
 * - Everything else (PNG, JPEG, WebP, AVIF, other/unknown KTX2) is assumed to be
 *   decoded to uncompressed RGBA8: 4 bytes per pixel.
 */
export function estimateGpuBytes(
  width: number,
  height: number,
  compression: TextureCompression,
): number {
  if (!(width > 0) || !(height > 0)) return 0;
  const bytesPerPixel = compression === 'ktx2-etc1s' || compression === 'ktx2-uastc' ? 1 : 4;
  return Math.round(width * height * bytesPerPixel * MIP_FACTOR);
}

export function isPowerOfTwo(value: number): boolean {
  return Number.isInteger(value) && value > 0 && (value & (value - 1)) === 0;
}
