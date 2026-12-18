import { existsSync } from 'node:fs';
import path from 'node:path';

/** Repository root (automation/src/pipeline → ../../..). */
export const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..', '..');

/** Converts an absolute path inside the repository to a repo-relative POSIX path. */
export function toRepoPath(absolute: string, root: string = REPO_ROOT): string {
  const relative = path.relative(root, absolute);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Path is outside the repository: ${absolute}`);
  }
  return relative.split(path.sep).join('/');
}

/** Resolves a repo-relative POSIX path, refusing traversal outside the repository. */
export function fromRepoPath(relative: string, root: string = REPO_ROOT): string {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) {
    throw new Error(`Expected a repo-relative path without "..": ${relative}`);
  }
  return path.join(root, ...relative.split('/'));
}

export interface AssetPaths {
  definition: string;
  layout: string;
  blendFile: string;
  exportDir: string;
  exportFile: string;
  optimizedDir: string;
  reportsDir: string;
  rendersDir: string;
  manifest: string;
}

/** Canonical repo-relative locations for one environment version. */
export function assetPaths(id: string, version: string): AssetPaths {
  return {
    definition: `assets/environments/${id}/environment.json`,
    layout: `assets/environments/${id}/layout.json`,
    blendFile: 'assets/blender/studio.blend',
    exportDir: `assets/exports/${id}/${version}`,
    exportFile: `assets/exports/${id}/${version}/${id}.glb`,
    optimizedDir: `assets/optimized/${id}/${version}`,
    reportsDir: `assets/reports/${id}/${version}`,
    rendersDir: `assets/renders/${id}`,
    manifest: `assets/manifests/${id}.asset.json`,
  };
}

/** Loads .env.local (if present) into process.env without overriding existing values. */
export function loadLocalEnv(root: string = REPO_ROOT): void {
  const file = path.join(root, '.env.local');
  if (existsSync(file)) process.loadEnvFile(file);
}
