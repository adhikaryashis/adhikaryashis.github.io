/** Helpers for running inside GitHub Actions (all are no-ops locally). */
import { appendFileSync } from 'node:fs';

/** Appends Markdown to the job summary when $GITHUB_STEP_SUMMARY is set. */
export function appendStepSummary(markdown: string, env: NodeJS.ProcessEnv = process.env): boolean {
  const file = env.GITHUB_STEP_SUMMARY;
  if (!file) return false;
  appendFileSync(file, markdown.endsWith('\n') ? markdown : `${markdown}\n`);
  return true;
}

/** Emits a workflow annotation (`::warning::`, `::error::`) under Actions, plain text otherwise. */
export function formatAnnotation(
  level: 'notice' | 'warning' | 'error',
  message: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env.GITHUB_ACTIONS === 'true' ? `::${level}::${message}` : `${level}: ${message}`;
}

/** Bytes → human-readable binary units (KiB/MiB/GiB), one decimal. */
export function formatBytes(bytes: number): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(1)} ${units[unit]}`;
}
