import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  appendStepSummary,
  formatAnnotation,
  formatBytes,
} from '../../../automation/src/shared/github.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('GitHub Actions helpers', () => {
  it('appends to the step summary only when the variable is set', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'summary-'));
    dirs.push(dir);
    const file = path.join(dir, 'summary.md');
    expect(appendStepSummary('# a', {})).toBe(false);
    expect(appendStepSummary('# a', { GITHUB_STEP_SUMMARY: file })).toBe(true);
    appendStepSummary('b\n', { GITHUB_STEP_SUMMARY: file });
    expect(readFileSync(file, 'utf8')).toBe('# a\nb\n');
  });

  it('formats annotations for Actions and for terminals', () => {
    expect(formatAnnotation('warning', 'x', { GITHUB_ACTIONS: 'true' })).toBe('::warning::x');
    expect(formatAnnotation('error', 'x', {})).toBe('error: x');
  });

  it('formats bytes in binary units', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KiB');
    expect(formatBytes(8 * 1024 ** 3)).toBe('8.0 GiB');
  });
});
