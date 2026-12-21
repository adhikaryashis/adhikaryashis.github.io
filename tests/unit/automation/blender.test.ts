import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BlenderJobError,
  BlenderUnavailableError,
} from '../../../automation/src/blender/adapter.ts';
import { CliBlenderAdapter } from '../../../automation/src/blender/cli-adapter.ts';
import {
  detectBlender,
  detectKtx,
  executableExists,
} from '../../../automation/src/blender/detect.ts';
import {
  blenderArgs,
  newJobId,
  readJobResult,
  waitForSentinel,
  writeJob,
} from '../../../automation/src/blender/jobs.ts';
import { REPO_ROOT } from '../../../automation/src/pipeline/paths.ts';
import { UnavailableBlenderAdapter } from '../../../automation/src/blender/unavailable-adapter.ts';
import { createBlenderAdapter } from '../../../automation/src/blender/index.ts';

const dirs: string[] = [];
const tmp = () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'studio-blender-'));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('executable detection', () => {
  const existing = new Set([
    'C:\\Blender\\blender.exe',
    'C:\\Users\\x\\AppData\\Local\\Microsoft\\WindowsApps\\blender-launcher.exe',
    '/usr/bin/blender',
    'C:\\Tools\\ktx.exe',
  ]);
  const exists = (f: string) => existing.has(f);

  it('prefers BLENDER_EXECUTABLE, then the Store alias, then PATH', () => {
    expect(
      detectBlender({ BLENDER_EXECUTABLE: 'C:\\Blender\\blender.exe' }, 'win32', exists),
    ).toEqual({ executable: 'C:\\Blender\\blender.exe', source: 'env' });
    expect(detectBlender({ BLENDER_EXECUTABLE: 'C:\\nope.exe' }, 'win32', exists).source).toBe(
      'none',
    );
    expect(
      detectBlender({ LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local' }, 'win32', exists).source,
    ).toBe('store-alias');
    expect(detectBlender({ PATH: '/usr/local/bin:/usr/bin' }, 'linux', exists)).toEqual({
      executable: '/usr/bin/blender',
      source: 'path',
    });
    expect(detectBlender({ Path: 'C:\\Blender' }, 'win32', exists).source).toBe('path');
    expect(detectBlender({}, 'linux', exists)).toEqual({ executable: null, source: 'none' });
  });

  it('finds ktx via KTX_EXECUTABLE or PATH', () => {
    expect(detectKtx({ KTX_EXECUTABLE: 'C:\\Tools\\ktx.exe' }, 'win32', exists)).toBe(
      'C:\\Tools\\ktx.exe',
    );
    expect(detectKtx({ KTX_EXECUTABLE: 'C:\\missing.exe' }, 'win32', exists)).toBeNull();
    expect(detectKtx({ PATH: 'C:\\Tools' }, 'win32', exists)).toBe('C:\\Tools\\ktx.exe');
    expect(detectKtx({ ProgramFiles: 'C:\\PF' }, 'win32', exists)).toBeNull();
    expect(detectKtx({ PATH: '/opt' }, 'linux', exists)).toBeNull();
  });

  it('prefers the project-local ktx over PATH', () => {
    const local = path.join(REPO_ROOT, '.tools', 'ktx', 'ktx.exe');
    expect(detectKtx({ PATH: 'C:\\Tools' }, 'win32', (f) => f === local || exists(f))).toBe(local);
  });

  it('treats real files as existing', () => {
    const dir = tmp();
    writeFileSync(path.join(dir, 'x'), '');
    expect(executableExists(path.join(dir, 'x'))).toBe(true);
    expect(executableExists(path.join(dir, 'missing'))).toBe(false);
  });
});

describe('job protocol', () => {
  it('creates sortable job ids and a headless argument array', () => {
    expect(newJobId('render', new Date('2026-12-16T10:11:12.345Z'), 'abc123')).toBe(
      'render-20261216T101112Z-abc123',
    );
    const args = blenderArgs('/repo', '/repo/assets/.work/jobs/j/job.json');
    expect(args.slice(0, 2)).toEqual(['-b', '--factory-startup']);
    expect(args.slice(-3)).toEqual(['--', '--job', '/repo/assets/.work/jobs/j/job.json']);
  });

  it('writes the job file and reads results', async () => {
    const dir = tmp();
    const out = path.join(dir, 'job');
    const file = await writeJob({
      jobId: 'j',
      command: 'probe',
      repoRoot: dir,
      outputDir: out,
      params: { a: 1 },
      blendFile: 'assets/blender/studio.blend',
    });
    expect(file.endsWith('job.json')).toBe(true);
    expect(await readJobResult('j', out, 'assets/.work/jobs/j')).toMatchObject({
      ok: false,
      error: expect.stringMatching(/result.json/),
    });
    writeFileSync(
      path.join(out, 'result.json'),
      JSON.stringify({ ok: true, data: { x: 1 }, durationSeconds: 2 }),
    );
    writeFileSync(path.join(out, 'log.txt'), 'line\n');
    expect(await readJobResult('j', out, 'assets/.work/jobs/j')).toEqual({
      ok: true,
      jobId: 'j',
      jobDir: 'assets/.work/jobs/j',
      data: { x: 1 },
      durationSeconds: 2,
      log: 'line\n',
    });
    writeFileSync(path.join(out, 'result.json'), JSON.stringify({ ok: false, error: 'boom' }));
    expect((await readJobResult('j', out, 'd')).error).toBe('boom');
  });

  it('waits for the done sentinel and times out without it', async () => {
    const dir = tmp();
    setTimeout(() => writeFileSync(path.join(dir, 'done'), 'done'), 30);
    expect(await waitForSentinel(dir, 2000, 10)).toBe(true);
    expect(await waitForSentinel(tmp(), 50, 10)).toBe(false);
  });
});

describe('adapters', () => {
  it('the unavailable adapter fails every operation loudly', async () => {
    const adapter = new UnavailableBlenderAdapter();
    expect((await adapter.status()).available).toBe(false);
    for (const call of [
      adapter.buildScene(),
      adapter.inspectScene(),
      adapter.validateScene(),
      adapter.exportGlb(),
      adapter.render(),
    ]) {
      await expect(call).rejects.toBeInstanceOf(BlenderUnavailableError);
    }
  });

  it('the CLI adapter refuses to build while studio.blend is locked', async () => {
    const root = tmp();
    const adapter = new CliBlenderAdapter({
      repoRoot: root,
      detected: { executable: 'blender', source: 'path' },
    });
    expect(() => adapter.assertUnlocked()).not.toThrow();
    mkdirSync(path.join(root, 'assets', '.work'), { recursive: true });
    writeFileSync(
      path.join(root, 'assets', '.work', 'studio.blend.lock'),
      JSON.stringify({ owner: 'gui' }),
    );
    expect(() => adapter.assertUnlocked()).toThrow(/locked by "gui"/);
    writeFileSync(path.join(root, 'assets', '.work', 'studio.blend.lock'), 'garbage');
    await expect(adapter.buildScene({ envIds: 'all' })).rejects.toThrow(/locked by "unknown"/);
  });

  it('the CLI adapter reports a process that exits without a result', async () => {
    const root = tmp();
    // node rejects Blender's flags and exits without writing the done sentinel.
    const adapter = new CliBlenderAdapter({
      repoRoot: root,
      detected: { executable: process.execPath, source: 'env' },
      timeoutMs: 1_500,
      onLog: () => {},
    });
    await expect(adapter.exportGlb({ envIds: ['valid-room'] })).rejects.toThrow(
      /exited without a result/,
    );
    const status = await adapter.status();
    expect(status).toMatchObject({ available: false, source: 'env', version: null });
    expect(status.reason).toMatch(/exited without a result/);
  }, 15_000);

  it('createBlenderAdapter picks the CLI adapter only for an executable that exists', () => {
    const root = tmp();
    vi.stubEnv('BLENDER_EXECUTABLE', path.join(root, 'missing-blender.exe'));
    expect(createBlenderAdapter({ repoRoot: root }).kind).toBe('unavailable');
    vi.stubEnv('BLENDER_EXECUTABLE', process.execPath);
    expect(createBlenderAdapter({ repoRoot: root, onLog: () => {} }).kind).toBe('cli');
    vi.unstubAllEnvs();
  });

  it('forwards the bake device to the job', async () => {
    const adapter = new CliBlenderAdapter({
      repoRoot: tmp(),
      detected: { executable: 'blender', source: 'path' },
    });
    const run = vi
      .spyOn(adapter, 'run')
      .mockResolvedValue({ ok: true, jobId: 'j', jobDir: 'd', log: '' });
    await adapter.bake({ envIds: ['x'], device: 'gpu' });
    expect(run).toHaveBeenCalledWith('bake', { envIds: ['x'], device: 'gpu' });
  });

  it('forwards the still device and resolution to the job', async () => {
    const adapter = new CliBlenderAdapter({
      repoRoot: tmp(),
      detected: { executable: 'blender', source: 'path' },
    });
    const run = vi
      .spyOn(adapter, 'run')
      .mockResolvedValue({ ok: true, jobId: 'j', jobDir: 'd', log: '' });
    await adapter.render({ envIds: ['x'], device: 'gpu', resolution: [1920, 1080] });
    expect(run).toHaveBeenCalledWith('render', {
      envIds: ['x'],
      device: 'gpu',
      resolution: [1920, 1080],
    });
  });

  it('BlenderJobError carries the job result', () => {
    const error = new BlenderJobError('x', { ok: false, jobId: 'j', jobDir: 'd', log: '' });
    expect(error.result.jobId).toBe('j');
  });
});
