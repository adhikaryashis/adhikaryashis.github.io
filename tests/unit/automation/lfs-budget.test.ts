import { describe, expect, it } from 'vitest';
import {
  evaluateLfsBudget,
  LFS_FAIL_BYTES,
  LFS_WARN_BYTES,
  parseLfsJson,
  parseLfsText,
  uniqueObjects,
} from '../../../automation/src/lfs-budget/lfs-budget.ts';

const GIB = 1024 ** 3;

describe('parseLfsJson', () => {
  it('reads name, oid and size', () => {
    const json = JSON.stringify({
      files: [{ name: 'assets/blender/studio.blend', size: 2048, oid: 'abc', checkout: false }],
    });
    expect(parseLfsJson(json)).toEqual([
      { name: 'assets/blender/studio.blend', size: 2048, oid: 'abc' },
    ]);
  });

  it('handles a repository without LFS objects', () => {
    expect(parseLfsJson('{"files": null}')).toEqual([]);
  });
});

describe('parseLfsText', () => {
  it('parses --long --size lines in SI and binary units', () => {
    const text = [
      '0123456789abcdef0123 * assets/blender/studio.blend (1.5 GB)',
      'fedcba9876543210fedc - assets/source/wood/albedo.png (512 KB)',
      'aaaaaaaaaaaaaaaaaaaa * assets/renders/hero.exr (2 MiB)',
      'not an lfs line',
    ].join('\n');
    expect(parseLfsText(text)).toEqual([
      { oid: '0123456789abcdef0123', name: 'assets/blender/studio.blend', size: 1_500_000_000 },
      { oid: 'fedcba9876543210fedc', name: 'assets/source/wood/albedo.png', size: 512_000 },
      { oid: 'aaaaaaaaaaaaaaaaaaaa', name: 'assets/renders/hero.exr', size: 2 * 1024 * 1024 },
    ]);
  });
});

describe('evaluateLfsBudget', () => {
  it('counts each object once across refs and paths', () => {
    const objects = [
      { oid: 'a', name: 'x.blend', size: GIB },
      { oid: 'a', name: 'copy/x.blend', size: GIB },
      { oid: 'b', name: 'y.exr', size: GIB },
    ];
    expect(uniqueObjects(objects)).toHaveLength(2);
    const result = evaluateLfsBudget(objects);
    expect(result).toMatchObject({ status: 'ok', totalBytes: 2 * GIB, objectCount: 2 });
    expect(result.largest[0]?.oid).toBe('a');
  });

  it('warns at 6 GiB and fails at 8 GiB', () => {
    expect(evaluateLfsBudget([{ oid: 'a', name: 'a', size: LFS_WARN_BYTES - 1 }]).status).toBe(
      'ok',
    );
    expect(evaluateLfsBudget([{ oid: 'a', name: 'a', size: LFS_WARN_BYTES }]).status).toBe('warn');
    expect(evaluateLfsBudget([{ oid: 'a', name: 'a', size: LFS_FAIL_BYTES }]).status).toBe('fail');
  });
});
