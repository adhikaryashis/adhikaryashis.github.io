import { CUSTOM_LIMITS, formatBytes } from '../logic/custom';

/**
 * Turns a picked image into a stored texture: decoded locally, downscaled on
 * a canvas so its longest side is at most 1024 px, and re-encoded (WebP, or
 * JPEG where WebP encoding is unsupported).
 */

export class CustomFileError extends Error {}

export interface PreparedTexture {
  blob: Blob;
  width: number;
  height: number;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareTexture(file: File): Promise<PreparedTexture> {
  if (!file.type.startsWith('image/'))
    throw new CustomFileError('That file isn’t an image. Choose a JPEG, PNG, WebP or similar.');
  if (file.size > CUSTOM_LIMITS.imageFileBytes)
    throw new CustomFileError(
      `That image is ${formatBytes(file.size)}. Images up to ${formatBytes(CUSTOM_LIMITS.imageFileBytes)} can be used.`,
    );
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new CustomFileError(
      'This browser couldn’t read that image. Try saving it as JPEG or PNG.',
    );
  }
  const scale = Math.min(1, CUSTOM_LIMITS.textureMaxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) {
    bitmap.close();
    throw new CustomFileError('This browser couldn’t prepare the image.');
  }
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let blob = await canvasToBlob(canvas, 'image/webp', 0.86);
  if (!blob || blob.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new CustomFileError('This browser couldn’t prepare the image.');
  return { blob, width, height };
}
