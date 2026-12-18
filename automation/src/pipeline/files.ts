import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { FileRecord } from '@studio/asset-schema';
import { REPO_ROOT, fromRepoPath, toRepoPath } from './paths.ts';

export function sha256(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

export async function sha256File(file: string): Promise<string> {
  return sha256(await readFile(file));
}

/** Builds a lifecycle FileRecord (repo-relative path, checksum, size). */
export async function fileRecord(absolute: string, root: string = REPO_ROOT): Promise<FileRecord> {
  const [digest, info] = await Promise.all([sha256File(absolute), stat(absolute)]);
  return { path: toRepoPath(absolute, root), sha256: digest, bytes: info.size };
}

export async function readJson<T = unknown>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T;
}

/** Writes JSON atomically (temp file + rename) with a trailing newline. */
export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(tmp, file);
}

export async function readRepoJson<T = unknown>(
  relative: string,
  root: string = REPO_ROOT,
): Promise<T> {
  return readJson<T>(fromRepoPath(relative, root));
}
