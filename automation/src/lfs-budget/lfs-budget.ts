/**
 * Git LFS storage budget. GitHub's free tier includes a fixed LFS storage quota;
 * every version of every LFS object ever pushed counts against it. This module
 * sums unique objects across all refs from `git lfs ls-files` metadata (no
 * downloads) and grades the total. Pure: no process or file access.
 */

const GIB = 1024 ** 3;

export const LFS_WARN_BYTES = 6 * GIB;
export const LFS_FAIL_BYTES = 8 * GIB;

export interface LfsObject {
  oid: string;
  name: string;
  size: number;
}

interface LfsJson {
  files: Array<{ name?: string; size?: number; oid?: string }> | null;
}

/** Parses `git lfs ls-files --all --json`. */
export function parseLfsJson(text: string): LfsObject[] {
  const parsed = JSON.parse(text) as LfsJson;
  return (parsed.files ?? []).map((f) => ({
    oid: f.oid ?? '',
    name: f.name ?? '',
    size: typeof f.size === 'number' ? f.size : 0,
  }));
}

const UNIT_BYTES: Record<string, number> = {
  B: 1,
  KB: 1000,
  MB: 1000 ** 2,
  GB: 1000 ** 3,
  TB: 1000 ** 4,
  KIB: 1024,
  MIB: 1024 ** 2,
  GIB: 1024 ** 3,
  TIB: 1024 ** 4,
};

/**
 * Parses `git lfs ls-files --all --long --size` text output (older git-lfs without
 * --json): `<oid> <*|-> <path> (<size> <unit>)`.
 */
export function parseLfsText(text: string): LfsObject[] {
  const objects: LfsObject[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match =
      /^([0-9a-f]{10,64})\s+[*-]\s+(.+?)\s+\((\d+(?:\.\d+)?)\s*([KMGT]?i?B)\)\s*$/i.exec(
        line.trim(),
      );
    if (!match) continue;
    const factor = UNIT_BYTES[(match[4] ?? 'B').toUpperCase()] ?? 1;
    objects.push({
      oid: match[1] ?? '',
      name: match[2] ?? '',
      size: Math.round(Number(match[3]) * factor),
    });
  }
  return objects;
}

/** Each object is stored once however many paths or refs point at it. */
export function uniqueObjects(objects: LfsObject[]): LfsObject[] {
  const byOid = new Map<string, LfsObject>();
  for (const object of objects) {
    const key = object.oid || `${object.name}:${object.size}`;
    if (!byOid.has(key)) byOid.set(key, object);
  }
  return [...byOid.values()];
}

export type LfsBudgetStatus = 'ok' | 'warn' | 'fail';

export interface LfsBudgetResult {
  status: LfsBudgetStatus;
  totalBytes: number;
  objectCount: number;
  largest: LfsObject[];
}

export function evaluateLfsBudget(
  objects: LfsObject[],
  limits: { warn: number; fail: number } = { warn: LFS_WARN_BYTES, fail: LFS_FAIL_BYTES },
): LfsBudgetResult {
  const unique = uniqueObjects(objects);
  const totalBytes = unique.reduce((sum, o) => sum + o.size, 0);
  const status: LfsBudgetStatus =
    totalBytes >= limits.fail ? 'fail' : totalBytes >= limits.warn ? 'warn' : 'ok';
  const largest = [...unique].sort((a, b) => b.size - a.size).slice(0, 10);
  return { status, totalBytes, objectCount: unique.length, largest };
}
