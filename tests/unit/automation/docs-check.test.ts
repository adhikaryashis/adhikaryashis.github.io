import { describe, expect, it } from 'vitest';
import {
  findMissingScripts,
  findNpmRunReferences,
  scriptExists,
} from '../../../automation/src/docs-check/docs-check.ts';

const scripts = new Map<string, Set<string>>([
  ['.', new Set(['lint', 'test:unit', 'asset:build', 'asset:render'])],
  ['@studio/web', new Set(['dev', 'build'])],
]);

describe('findNpmRunReferences', () => {
  it('finds every reference with its line, ignoring sentence punctuation', () => {
    const md = 'Run `npm run lint`.\n\nThen npm run test:unit, and npm run lint:';
    expect(findNpmRunReferences(md)).toEqual([
      { script: 'lint', workspace: null, line: 1 },
      { script: 'test:unit', workspace: null, line: 3 },
      { script: 'lint', workspace: null, line: 3 },
    ]);
  });

  it('reads the workspace flag before or after the script name', () => {
    const md = 'npm run -w @studio/web dev\nnpm run build --workspace=@studio/web';
    expect(findNpmRunReferences(md)).toEqual([
      { script: 'dev', workspace: '@studio/web', line: 1 },
      { script: 'build', workspace: '@studio/web', line: 2 },
    ]);
  });

  it('keeps a family wildcard', () => {
    expect(findNpmRunReferences('the `npm run asset:*` CLI')[0]?.script).toBe('asset:*');
  });
});

describe('findMissingScripts', () => {
  it('reports scripts that do not exist, with file and line', () => {
    const refs = findNpmRunReferences('npm run lint\nnpm run nope\nnpm run -w @studio/web lint');
    expect(findMissingScripts('docs/a.md', refs, scripts)).toEqual([
      { file: 'docs/a.md', script: 'nope', workspace: null, line: 2 },
      { file: 'docs/a.md', script: 'lint', workspace: '@studio/web', line: 3 },
    ]);
  });

  it('treats an unknown workspace as missing', () => {
    const refs = findNpmRunReferences('npm run -w @studio/ghost dev');
    expect(findMissingScripts('a.md', refs, scripts)).toHaveLength(1);
  });
});

describe('scriptExists', () => {
  const available = new Set(['asset:build', 'asset']);
  it('matches families only when a prefixed script exists', () => {
    expect(scriptExists('asset:*', available)).toBe(true);
    expect(scriptExists('test:*', available)).toBe(false);
    expect(scriptExists('asset', available)).toBe(true);
  });
});
