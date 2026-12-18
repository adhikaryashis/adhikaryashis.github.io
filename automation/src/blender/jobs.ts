import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BlenderCommand, JobResult } from './adapter.ts';

export interface JobSpec {
  jobId: string;
  command: BlenderCommand;
  repoRoot: string;
  outputDir: string;
  blendFile?: string;
  params: Record<string, unknown>;
}

/** Job ids are filesystem-safe: <command>-<UTC timestamp>-<random>. */
export function newJobId(
  command: BlenderCommand,
  now: Date = new Date(),
  random: string = randomBytes(3).toString('hex'),
): string {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  return `${command}-${stamp}-${random}`;
}

/** Blender command line: headless, factory settings, the run.py entry point and the job file. */
export function blenderArgs(repoRoot: string, jobFile: string): string[] {
  return [
    '-b',
    '--factory-startup',
    '--python-exit-code',
    '1',
    '--python',
    path.join(repoRoot, 'automation', 'blender', 'run.py'),
    '--',
    '--job',
    jobFile,
  ];
}

export async function writeJob(spec: JobSpec): Promise<string> {
  await rm(spec.outputDir, { recursive: true, force: true });
  await mkdir(spec.outputDir, { recursive: true });
  const file = path.join(spec.outputDir, 'job.json');
  const payload = {
    jobId: spec.jobId,
    command: spec.command,
    repoRoot: spec.repoRoot.split(path.sep).join('/'),
    outputDir: spec.outputDir.split(path.sep).join('/'),
    ...(spec.blendFile ? { blendFile: spec.blendFile } : {}),
    params: spec.params,
  };
  await writeFile(file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return file;
}

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Waits for the `done` sentinel. The Store launcher may return before Blender exits, so the
 * sentinel (written last by run.py, even on failure) is the source of truth.
 */
export async function waitForSentinel(
  outputDir: string,
  timeoutMs: number,
  intervalMs = 500,
  isAlive: () => boolean = () => true,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  let deadSince: number | null = null;
  while (Date.now() < deadline) {
    if (existsSync(path.join(outputDir, 'done'))) return true;
    if (!isAlive()) {
      deadSince ??= Date.now();
      // Give a detached Blender (Store alias) time to write the sentinel after the launcher exits.
      if (Date.now() - deadSince > 15_000 && !existsSync(path.join(outputDir, 'log.txt')))
        return false;
    }
    await sleep(intervalMs);
  }
  return existsSync(path.join(outputDir, 'done'));
}

interface RawResult {
  ok?: boolean;
  data?: unknown;
  error?: string;
  durationSeconds?: number;
}

export async function readJobResult(
  jobId: string,
  outputDir: string,
  jobDir: string,
): Promise<JobResult> {
  const log = existsSync(path.join(outputDir, 'log.txt'))
    ? await readFile(path.join(outputDir, 'log.txt'), 'utf8')
    : '';
  const resultFile = path.join(outputDir, 'result.json');
  if (!existsSync(resultFile)) {
    return { ok: false, jobId, jobDir, error: 'Blender finished without writing result.json', log };
  }
  const raw = JSON.parse(await readFile(resultFile, 'utf8')) as RawResult;
  return {
    ok: raw.ok === true,
    jobId,
    jobDir,
    data: raw.data,
    ...(raw.error ? { error: raw.error } : {}),
    ...(raw.durationSeconds !== undefined ? { durationSeconds: raw.durationSeconds } : {}),
    log,
  };
}
