import generated from './image-manifest.generated.json';

/**
 * Contract for processed images. `npm run images` (sharp) writes
 * `image-manifest.generated.json` from sources in `apps/web/content-media/`.
 * Until a source exists for a key, pages render a generated ArchitecturalPlate.
 */

export interface ImageVariant {
  /** Root-relative public path (base path is added at render time). */
  src: string;
  width: number;
}

export interface ImageEntry {
  width: number;
  height: number;
  /** Tiny inline blurred preview (data URI, ≤ 1 KB). */
  lqip: string;
  avif: ImageVariant[];
  webp: ImageVariant[];
  /** Largest JPEG, for browsers without AVIF/WebP and for OG. */
  fallback: ImageVariant;
}

export type ImageManifest = Record<string, ImageEntry>;

export const imageManifest: ImageManifest = generated as ImageManifest;

export function imageFor(key: string): ImageEntry | undefined {
  return imageManifest[key];
}
