import { REPO_ROOT, loadLocalEnv } from '../pipeline/paths.ts';
import type { BlenderAdapter } from './adapter.ts';
import { CliBlenderAdapter } from './cli-adapter.ts';
import { detectBlender } from './detect.ts';
import { UnavailableBlenderAdapter } from './unavailable-adapter.ts';

export * from './adapter.ts';
export { CliBlenderAdapter } from './cli-adapter.ts';
export { UnavailableBlenderAdapter } from './unavailable-adapter.ts';
export { detectBlender, detectKtx } from './detect.ts';

/** CLI adapter when Blender is found (BLENDER_EXECUTABLE in .env.local, Store alias, PATH), else the unavailable adapter. */
export function createBlenderAdapter(
  options: { repoRoot?: string; onLog?: (line: string) => void } = {},
): BlenderAdapter {
  const repoRoot = options.repoRoot ?? REPO_ROOT;
  loadLocalEnv(repoRoot);
  const detected = detectBlender(process.env);
  if (!detected.executable) {
    const configured = process.env.BLENDER_EXECUTABLE?.trim();
    return new UnavailableBlenderAdapter(
      configured
        ? 'BLENDER_EXECUTABLE is set in .env.local but the file does not exist.'
        : undefined,
    );
  }
  return new CliBlenderAdapter({
    repoRoot,
    detected: { ...detected, executable: detected.executable },
    ...(options.onLog ? { onLog: options.onLog } : {}),
  });
}
