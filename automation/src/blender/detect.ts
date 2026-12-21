import { existsSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT } from '../pipeline/paths.ts';

export interface DetectedExecutable {
  executable: string | null;
  source: 'env' | 'store-alias' | 'path' | 'none';
}

/**
 * True for regular files and for Windows app-execution aliases (reparse points that
 * existsSync/statSync report as missing, e.g. the Microsoft Store blender-launcher.exe).
 */
export function executableExists(file: string): boolean {
  if (existsSync(file)) return true;
  try {
    lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

/** Finds Blender: BLENDER_EXECUTABLE, then the Store launcher alias, then PATH. Pure over its inputs. */
export function detectBlender(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform = process.platform,
  exists: (file: string) => boolean = executableExists,
): DetectedExecutable {
  const configured = env.BLENDER_EXECUTABLE?.trim();
  if (configured)
    return exists(configured)
      ? { executable: configured, source: 'env' }
      : { executable: null, source: 'none' };
  if (platform === 'win32' && env.LOCALAPPDATA) {
    const alias = path.win32.join(
      env.LOCALAPPDATA,
      'Microsoft',
      'WindowsApps',
      'blender-launcher.exe',
    );
    if (exists(alias)) return { executable: alias, source: 'store-alias' };
  }
  const names = platform === 'win32' ? ['blender.exe', 'blender-launcher.exe'] : ['blender'];
  const separator = platform === 'win32' ? ';' : ':';
  for (const dir of (env.PATH ?? env.Path ?? '').split(separator).filter(Boolean)) {
    for (const name of names) {
      const candidate = (platform === 'win32' ? path.win32 : path.posix).join(dir, name);
      if (exists(candidate)) return { executable: candidate, source: 'path' };
    }
  }
  return { executable: null, source: 'none' };
}

/** Same idea for the KTX-Software `ktx` CLI (KTX_EXECUTABLE, project .tools, PATH, default Windows install). */
export function detectKtx(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform = process.platform,
  exists: (file: string) => boolean = executableExists,
): string | null {
  const configured = env.KTX_EXECUTABLE?.trim();
  if (configured) return exists(configured) ? configured : null;
  const name = platform === 'win32' ? 'ktx.exe' : 'ktx';
  const local = path.join(REPO_ROOT, '.tools', 'ktx', name);
  if (exists(local)) return local;
  const separator = platform === 'win32' ? ';' : ':';
  const join = platform === 'win32' ? path.win32.join : path.posix.join;
  for (const dir of (env.PATH ?? env.Path ?? '').split(separator).filter(Boolean)) {
    const candidate = join(dir, name);
    if (exists(candidate)) return candidate;
  }
  if (platform === 'win32') {
    const fallback = path.win32.join(
      env.ProgramFiles ?? 'C:\\Program Files',
      'KTX-Software',
      'bin',
      'ktx.exe',
    );
    if (exists(fallback)) return fallback;
  }
  return null;
}
