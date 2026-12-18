import { createDefaultContainer, write as writeKtx2 } from 'ktx-parse';
import { describe, expect, it } from 'vitest';
import {
  compressionFromMimeType,
  estimateGpuBytes,
  isPowerOfTwo,
  readImageSize,
} from '@studio/asset-inspection';
import { encodePng } from '../../support/fixtures/generate.ts';

function bytesFrom(...parts: Array<number[] | string>): Uint8Array {
  const out: number[] = [];
  for (const part of parts) {
    if (typeof part === 'string') for (const ch of part) out.push(ch.charCodeAt(0));
    else out.push(...part);
  }
  return new Uint8Array(out);
}

const u32le = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff];
const u32be = (v: number) => [(v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff];
const u16be = (v: number) => [(v >> 8) & 0xff, v & 0xff];
const u16le = (v: number) => [v & 0xff, (v >> 8) & 0xff];
const u24le = (v: number) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff];

function jpeg(width: number, height: number, sofMarker = 0xc0): Uint8Array {
  return bytesFrom(
    [0xff, 0xd8],
    [0xff, 0xe0, ...u16be(16)],
    'JFIF',
    [0, 1, 1, 0, 0, 1, 0, 1, 0, 0],
    [0xff, 0xff], // fill byte before the next marker
    [0xd0], // standalone RST0 marker (no length)
    [0xff, 0xc4, ...u16be(4), 0, 0], // DHT is not a frame header
    [0xff, sofMarker, ...u16be(17), 8, ...u16be(height), ...u16be(width), 3],
    new Array<number>(9).fill(0),
  );
}

function ktx2(options: {
  width: number;
  height: number;
  scheme: 0 | 1 | 2;
  colorModel: number;
}): Uint8Array {
  const container = createDefaultContainer();
  container.pixelWidth = options.width;
  container.pixelHeight = options.height;
  container.supercompressionScheme = options.scheme;
  container.dataFormatDescriptor[0]!.colorModel = options.colorModel;
  container.levelCount = 1;
  container.levels = [
    { levelData: new Uint8Array(16), uncompressedByteLength: options.scheme === 1 ? 0 : 16 },
  ];
  return writeKtx2(container);
}

describe('readImageSize', () => {
  it('reads PNG dimensions from IHDR', () => {
    expect(readImageSize(encodePng(4, 2), 'image/png')).toEqual({
      width: 4,
      height: 2,
      compression: 'png',
    });
    expect(readImageSize(encodePng(4096, 4096, { format: 'bilevel' }), 'image/png')).toEqual({
      width: 4096,
      height: 4096,
      compression: 'png',
    });
  });

  it('trusts magic bytes over a mislabelled MIME type', () => {
    expect(readImageSize(encodePng(8, 8), 'image/jpeg').compression).toBe('png');
  });

  it('returns 0×0 for a PNG signature without an IHDR chunk', () => {
    const truncated = encodePng(4, 4).slice(0, 10);
    expect(readImageSize(truncated, 'image/png')).toEqual({
      width: 0,
      height: 0,
      compression: 'png',
    });
  });

  it('reads JPEG dimensions from the first SOF marker, skipping fill bytes and other segments', () => {
    expect(readImageSize(jpeg(640, 480), 'image/jpeg')).toEqual({
      width: 640,
      height: 480,
      compression: 'jpeg',
    });
    expect(readImageSize(jpeg(1024, 768, 0xc2), 'image/jpeg')).toEqual({
      width: 1024,
      height: 768,
      compression: 'jpeg',
    });
  });

  it('returns 0×0 for malformed JPEG streams', () => {
    expect(
      readImageSize(bytesFrom([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0x00]), 'image/jpeg'),
    ).toEqual({
      width: 0,
      height: 0,
      compression: 'jpeg',
    });
    expect(readImageSize(bytesFrom([0xff, 0xd8, 0xff, 0x00, 0x12, 0x34]), 'image/jpeg').width).toBe(
      0,
    );
    // Garbage where a marker should be.
    expect(
      readImageSize(
        bytesFrom([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0x12, 0x34, 0, 0]),
        'image/jpeg',
      ).width,
    ).toBe(0);
    // SOF marker cut short.
    expect(readImageSize(bytesFrom([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11]), 'image/jpeg').width).toBe(
      0,
    );
  });

  it('reads lossy (VP8), lossless (VP8L) and extended (VP8X) WebP', () => {
    const lossy = bytesFrom(
      'RIFF',
      u32le(30),
      'WEBP',
      'VP8 ',
      u32le(10),
      [0, 0, 0, 0x9d, 0x01, 0x2a],
      u16le(300),
      u16le(200),
    );
    expect(readImageSize(lossy, 'image/webp')).toEqual({
      width: 300,
      height: 200,
      compression: 'webp',
    });

    const w = 512 - 1;
    const h = 256 - 1;
    const bits = w | (h << 14);
    const lossless = bytesFrom('RIFF', u32le(30), 'WEBP', 'VP8L', u32le(5), [0x2f], u32le(bits));
    expect(readImageSize(lossless, 'image/webp')).toEqual({
      width: 512,
      height: 256,
      compression: 'webp',
    });

    const extended = bytesFrom(
      'RIFF',
      u32le(30),
      'WEBP',
      'VP8X',
      u32le(10),
      [0, 0, 0, 0],
      u24le(2047),
      u24le(1023),
    );
    expect(readImageSize(extended, 'image/webp')).toEqual({
      width: 2048,
      height: 1024,
      compression: 'webp',
    });

    const unknownChunk = bytesFrom('RIFF', u32le(30), 'WEBP', 'ALPH', u32le(0));
    expect(readImageSize(unknownChunk, 'image/webp')).toEqual({
      width: 0,
      height: 0,
      compression: 'webp',
    });
  });

  it('reads AVIF dimensions from the ispe box', () => {
    const avif = bytesFrom(
      u32be(16),
      'ftyp',
      'avif',
      u32be(0),
      u32be(20),
      'ispe',
      u32be(0),
      u32be(1920),
      u32be(1080),
    );
    expect(readImageSize(avif, 'image/avif')).toEqual({
      width: 1920,
      height: 1080,
      compression: 'avif',
    });
    const noIspe = bytesFrom(u32be(16), 'ftyp', 'avis', u32be(0));
    expect(readImageSize(noIspe, 'image/avif')).toEqual({
      width: 0,
      height: 0,
      compression: 'avif',
    });
  });

  it('classifies KTX2 as ETC1S (BasisLZ), UASTC or other', () => {
    expect(
      readImageSize(ktx2({ width: 1024, height: 512, scheme: 1, colorModel: 163 }), 'image/ktx2'),
    ).toEqual({
      width: 1024,
      height: 512,
      compression: 'ktx2-etc1s',
    });
    expect(
      readImageSize(ktx2({ width: 256, height: 256, scheme: 2, colorModel: 166 }), 'image/ktx2'),
    ).toEqual({
      width: 256,
      height: 256,
      compression: 'ktx2-uastc',
    });
    expect(
      readImageSize(ktx2({ width: 64, height: 64, scheme: 0, colorModel: 1 }), 'image/ktx2')
        .compression,
    ).toBe('ktx2-other');
  });

  it('falls back to the fixed KTX2 header when the container is truncated', () => {
    const full = ktx2({ width: 2048, height: 1024, scheme: 1, colorModel: 163 });
    expect(readImageSize(full.slice(0, 60), 'image/ktx2')).toEqual({
      width: 2048,
      height: 1024,
      compression: 'ktx2-etc1s',
    });
    const uastc = ktx2({ width: 512, height: 512, scheme: 0, colorModel: 166 });
    expect(readImageSize(uastc.slice(0, 60), 'image/ktx2').compression).toBe('ktx2-other');
    expect(readImageSize(full.slice(0, 20), 'image/ktx2')).toEqual({
      width: 0,
      height: 0,
      compression: 'ktx2-other',
    });
  });

  it('returns 0×0 and the MIME-implied compression for unrecognised bytes', () => {
    const junk = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(readImageSize(junk, 'image/jpeg')).toEqual({ width: 0, height: 0, compression: 'jpeg' });
    expect(readImageSize(new Uint8Array(0), 'image/x-unknown')).toEqual({
      width: 0,
      height: 0,
      compression: 'unknown',
    });
  });
});

describe('compressionFromMimeType', () => {
  it('maps glTF image MIME types', () => {
    expect(compressionFromMimeType('image/png')).toBe('png');
    expect(compressionFromMimeType('IMAGE/JPEG')).toBe('jpeg');
    expect(compressionFromMimeType('image/jpg')).toBe('jpeg');
    expect(compressionFromMimeType('image/webp')).toBe('webp');
    expect(compressionFromMimeType('image/avif')).toBe('avif');
    expect(compressionFromMimeType('image/ktx2')).toBe('ktx2-other');
    expect(compressionFromMimeType('')).toBe('unknown');
  });
});

describe('estimateGpuBytes', () => {
  it('assumes RGBA8 plus a one-third mip chain for decoded formats', () => {
    expect(estimateGpuBytes(1024, 1024, 'png')).toBe(Math.round((1024 * 1024 * 4 * 4) / 3));
    expect(estimateGpuBytes(512, 256, 'jpeg')).toBe(Math.round((512 * 256 * 4 * 4) / 3));
    expect(estimateGpuBytes(64, 64, 'ktx2-other')).toBe(Math.round((64 * 64 * 4 * 4) / 3));
  });

  it('assumes 1 byte per pixel for ETC1S/UASTC transcoded to a block format', () => {
    expect(estimateGpuBytes(1024, 1024, 'ktx2-etc1s')).toBe(Math.round((1024 * 1024 * 4) / 3));
    expect(estimateGpuBytes(1024, 1024, 'ktx2-uastc')).toBe(
      estimateGpuBytes(1024, 1024, 'ktx2-etc1s'),
    );
    expect(estimateGpuBytes(1024, 1024, 'ktx2-etc1s')).toBeLessThan(
      estimateGpuBytes(1024, 1024, 'webp'),
    );
  });

  it('is zero for unknown or empty dimensions', () => {
    expect(estimateGpuBytes(0, 512, 'png')).toBe(0);
    expect(estimateGpuBytes(512, 0, 'png')).toBe(0);
    expect(estimateGpuBytes(Number.NaN, 4, 'png')).toBe(0);
  });
});

describe('isPowerOfTwo', () => {
  it('accepts 2^n and rejects everything else', () => {
    expect([1, 2, 4, 1024, 4096].every(isPowerOfTwo)).toBe(true);
    expect([0, -4, 3, 1000, 1.5].some(isPowerOfTwo)).toBe(false);
  });
});
