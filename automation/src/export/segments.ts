/**
 * Next.js 16 static export writes per-segment prefetch payloads as nested
 * directories, e.g.
 *   projects/alpha/__next.projects/$d$slug/__PAGE__.txt
 * but the client router requests the flattened file name
 *   projects/alpha/__next.projects.$d$slug.__PAGE__.txt
 * On a server the mapping is a rewrite; GitHub Pages has no rewrites, so every
 * client navigation would 404 its segment prefetch. We emit the flattened copy.
 */
import path from 'node:path';

/**
 * Given a file path relative to the export root, returns the flattened path the
 * client requests, or null if the file is not inside a nested `__next.*` folder.
 */
export function flattenedSegmentPath(relativeFile: string): string | null {
  const parts = relativeFile.split(/[\\/]/);
  const index = parts.findIndex((part, i) => part.startsWith('__next.') && i < parts.length - 1);
  if (index === -1) return null;
  const prefix = parts.slice(0, index);
  const flattened = parts.slice(index).join('.');
  return path.posix.join(...prefix, flattened);
}
