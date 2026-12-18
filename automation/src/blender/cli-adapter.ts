import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  BakeOptions,
  BlenderAdapter,
  BlenderCommand,
  BlenderStatus,
  EnvSelection,
  FlythroughOptions,
  JobResult,
  RenderOptions,
} from './adapter.ts';
import { BlenderJobError } from './adapter.ts';
import type { DetectedExecutable } from './detect.ts';
import { blenderArgs, newJobId, readJobResult, waitForSentinel, writeJob } from './jobs.ts';

export interface CliAdapterOptions {
  repoRoot: string;
  detected: DetectedExecutable & { executable: string };
  /** Per-job timeout (default: BLENDER_JOB_TIMEOUT_MINUTES or 90 minutes). */
  timeoutMs?: number;
  /** Called with each new log line while a job runs. */
  onLog?: (line: string) => void;
}

const LOCK = path.join('assets', '.work', 'studio.blend.lock');

/** Headless Blender through the file job protocol (args array, never a shell string). */
export class CliBlenderAdapter implements BlenderAdapter {
  readonly kind = 'cli' as const;
  private readonly options: CliAdapterOptions;

  constructor(options: CliAdapterOptions) {
    this.options = options;
  }

  private get timeoutMs(): number {
    if (this.options.timeoutMs) return this.options.timeoutMs;
    const minutes = Number(process.env.BLENDER_JOB_TIMEOUT_MINUTES ?? '90');
    return (Number.isFinite(minutes) && minutes > 0 ? minutes : 90) * 60_000;
  }

  /** Throws when another writer (GUI or job) holds the studio.blend lock. */
  assertUnlocked(): void {
    const file = path.join(this.options.repoRoot, LOCK);
    if (!existsSync(file)) return;
    let owner = 'unknown';
    try {
      owner = String(
        (JSON.parse(readFileSync(file, 'utf8')) as { owner?: string }).owner ?? 'unknown',
      );
    } catch {
      /* unreadable lock still blocks */
    }
    throw new Error(
      `studio.blend is locked by "${owner}" (${LOCK.split(path.sep).join('/')}). ` +
        'If the Blender GUI holds it, save there and release the lock (studio_bpy.gui.release_lock) first.',
    );
  }

  async run<T = unknown>(
    command: BlenderCommand,
    params: Record<string, unknown>,
  ): Promise<JobResult<T>> {
    const { repoRoot, detected } = this.options;
    const jobId = newJobId(command);
    const jobDir = `assets/.work/jobs/${jobId}`;
    const outputDir = path.join(repoRoot, ...jobDir.split('/'));
    const jobFile = await writeJob({ jobId, command, repoRoot, outputDir, params });
    const child = spawn(detected.executable, blenderArgs(repoRoot, jobFile), {
      stdio: 'ignore',
      windowsHide: true,
      shell: false,
    });
    let alive = true;
    child.on('exit', () => {
      alive = false;
    });
    child.on('error', () => {
      alive = false;
    });
    let printed = 0;
    const timer = this.options.onLog
      ? setInterval(() => {
          const logFile = path.join(outputDir, 'log.txt');
          if (!existsSync(logFile)) return;
          const lines = readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
          for (const line of lines.slice(printed)) this.options.onLog?.(line);
          printed = lines.length;
        }, 1000)
      : null;
    try {
      const finished = await waitForSentinel(outputDir, this.timeoutMs, 500, () => alive);
      if (!finished) {
        if (alive) child.kill();
        const result: JobResult<T> = {
          ok: false,
          jobId,
          jobDir,
          error: `Blender job timed out or exited without a result`,
          log: '',
        };
        throw new BlenderJobError(result.error ?? 'failed', result);
      }
      const result = (await readJobResult(jobId, outputDir, jobDir)) as JobResult<T>;
      if (!result.ok)
        throw new BlenderJobError(
          `Blender ${command} failed: ${result.error ?? 'unknown error'}`,
          result,
        );
      return result;
    } finally {
      if (timer) clearInterval(timer);
      if (this.options.onLog) {
        const logFile = path.join(outputDir, 'log.txt');
        if (existsSync(logFile)) {
          const lines = readFileSync(logFile, 'utf8').split('\n').filter(Boolean);
          for (const line of lines.slice(printed)) this.options.onLog(line);
        }
      }
    }
  }

  async status(): Promise<BlenderStatus> {
    try {
      const result = await this.run<{ blenderVersion: string; checks?: Record<string, unknown> }>(
        'probe',
        {},
      );
      return {
        available: true,
        executable: this.options.detected.executable,
        source: this.options.detected.source,
        version: result.data?.blenderVersion ?? null,
        cycles: result.data?.checks?.engineCycles === true,
      };
    } catch (error) {
      return {
        available: false,
        executable: this.options.detected.executable,
        source: this.options.detected.source,
        version: null,
        cycles: null,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }

  async buildScene(options: EnvSelection): Promise<JobResult> {
    this.assertUnlocked();
    return this.run('build-scene', { envIds: options.envIds });
  }

  inspectScene(options: EnvSelection): Promise<JobResult> {
    return this.run('inspect-scene', { envIds: options.envIds });
  }

  validateScene(
    options: EnvSelection & { maxTriangles?: Record<string, number> },
  ): Promise<JobResult> {
    return this.run('validate-scene', {
      envIds: options.envIds,
      maxTriangles: options.maxTriangles ?? {},
    });
  }

  exportGlb(options: EnvSelection): Promise<JobResult> {
    return this.run('export-glb', { envIds: options.envIds });
  }

  render(options: RenderOptions): Promise<JobResult> {
    const { envIds, ...rest } = options;
    return this.run('render', { envIds, ...rest });
  }

  async bake(options: BakeOptions): Promise<JobResult> {
    this.assertUnlocked();
    const { envIds, ...rest } = options;
    return this.run('bake', { envIds, ...rest });
  }

  flythrough(options: FlythroughOptions): Promise<JobResult> {
    const { envIds, ...rest } = options;
    return this.run('flythrough', { envIds, ...rest });
  }
}
