import { DEFAULT_ENVIRONMENT_BUDGETS, qualityReportSchema, type Issue } from '@studio/asset-schema';
import { describe, expect, it } from 'vitest';
import {
  buildQualityReport,
  inspectDocument,
  renderReportJson,
  renderReportMarkdown,
  validationStatus,
  type BuildQualityReportInput,
} from '@studio/asset-inspection';
import {
  buildMissingCamera,
  buildMissingTexture,
  buildValidRoom,
} from '../../support/fixtures/generate.ts';

function input(overrides: Partial<BuildQualityReportInput> = {}): BuildQualityReportInput {
  return {
    generatedAt: '2026-12-16T10:00:00.000Z',
    generator: 'asset-inspection test',
    asset: {
      id: 'valid-room',
      version: '1.0.0',
      tier: 'high',
      file: 'assets/optimized/valid-room/1.0.0/high.glb',
      sha256: 'a'.repeat(64),
      bytes: 6088,
    },
    inspection: inspectDocument(buildValidRoom()),
    budget: DEFAULT_ENVIRONMENT_BUDGETS.high,
    tier: 'high',
    issues: [],
    khronos: { errors: 0, warnings: 0, infos: 1, hints: 2 },
    screenshots: ['assets/renders/valid-room/overview.png'],
    approval: { technical: 'pending', visual: 'pending' },
    ...overrides,
  };
}

const warning: Issue = {
  severity: 'warning',
  code: 'NAMING_LIGHT',
  message: 'Light name is unconventional',
  subject: 'Lamp',
};
const error: Issue = { severity: 'error', code: 'MISSING_TEXTURE', message: 'Texture has no data' };

describe('validationStatus', () => {
  it('derives the status from the most severe issue', () => {
    expect(validationStatus([])).toBe('passed');
    expect(validationStatus([{ severity: 'info', code: 'X', message: 'x' }])).toBe('passed');
    expect(validationStatus([warning])).toBe('passed-with-warnings');
    expect(validationStatus([warning, error])).toBe('failed');
  });
});

describe('buildQualityReport', () => {
  it('builds a schema-valid report from an inspection', () => {
    const report = buildQualityReport(input());
    expect(qualityReportSchema.safeParse(report).success).toBe(true);
    expect(report.reportSchemaVersion).toBe(1);
    expect(report.validation.status).toBe('passed');
    expect(report.budget).toMatchObject({ tier: 'high' });
    expect(report.budget.checks).toHaveLength(6);
    expect(report.budget.checks[0]).toMatchObject({ metric: 'fileBytes', value: 6088 });
    expect(report.performance).toMatchObject({
      fileBytes: 6088,
      geometryBytes: report.performance.geometryBytes,
      materialCount: 4,
      measured: null,
    });
    expect(report.performance.textureBytes).toBe(report.textures.totalBytes);
    expect(report.performance.complexityScore).toBeGreaterThanOrEqual(0);
    expect(report.recommendations.length).toBeGreaterThan(0);
    expect(report.geometry.triangles).toBe(72);
  });

  it('marks warnings and errors and carries measured performance', () => {
    const measured = {
      loadMs: 820,
      avgFrameMs: 8.1,
      p95FrameMs: 12.4,
      drawCalls: 6,
      triangles: 72,
      device: 'Test laptop, Chromium',
    };
    const warned = buildQualityReport(input({ issues: [warning], measured }));
    expect(warned.validation.status).toBe('passed-with-warnings');
    expect(warned.performance.measured).toEqual(measured);
    expect(buildQualityReport(input({ issues: [warning, error] })).validation.status).toBe(
      'failed',
    );
  });

  it('rejects machine-specific paths through the schema', () => {
    expect(() =>
      buildQualityReport(input({ screenshots: ['C:/Users/someone/shot.png'] })),
    ).toThrow();
    expect(() =>
      buildQualityReport(input({ asset: { ...input().asset, file: '/home/someone/high.glb' } })),
    ).toThrow();
  });
});

describe('renderReportJson', () => {
  it('renders stable 2-space JSON with a trailing newline that round-trips', () => {
    const report = buildQualityReport(input());
    const json = renderReportJson(report);
    expect(json.endsWith('}\n')).toBe(true);
    expect(json).toContain('\n  "reportSchemaVersion": 1,');
    expect(qualityReportSchema.parse(JSON.parse(json))).toEqual(report);
    expect(renderReportJson(report)).toBe(json);
  });
});

describe('renderReportMarkdown', () => {
  it('renders the key sections for a passing report', () => {
    const md = renderReportMarkdown(buildQualityReport(input()));
    expect(md).toMatch(/^# Quality report: valid-room 1\.0\.0 \(high\)/);
    expect(md).toContain('**Status:** PASSED');
    expect(md).toContain('`assets/optimized/valid-room/1.0.0/high.glb` (5.9 KB, 6,088 bytes)');
    expect(md).toMatch(/\*\*estimates\*\*/);
    expect(md).toContain('| Metric | Value | Limit | Unit | Status |');
    expect(md).toContain('| triangles | 72 | 500,000 | triangles | ok |');
    expect(md).toContain('Khronos glTF validator: 0 error(s), 0 warning(s), 1 info(s), 2 hint(s).');
    expect(md).toContain('No issues.');
    expect(md).toContain('Bounds (m): size 6.05 × 3.10 × 5.05');
    expect(md).toContain('| furniture | 3 | 36 |');
    expect(md).toContain('- Cameras: CAM_overview');
    expect(md).toContain(
      '| MAT_floor__travertine | metallic-roughness | floor | travertine | baseColor:T_floor_travertine | — | 1 |',
    );
    expect(md).toContain('| T_floor_travertine | png | 4×4 |');
    expect(md).toContain('| LOD0 | 6 | 72 |');
    expect(md).toContain('Missing levels: none');
    expect(md).toContain('Unsupported extensions: none');
    expect(md).toContain('- Measured: not measured yet.');
    expect(md).toContain('## Screenshots');
    expect(md).toContain('- Technical: pending');
    expect(md).toContain('- Visual: pending');
    expect(md).not.toMatch(/[A-Za-z]:[\\/]/);
    expect(md.endsWith('\n')).toBe(true);
  });

  it('renders issues, failures, measurements and empty sections', () => {
    const report = buildQualityReport(
      input({
        asset: { ...input().asset, bytes: 9 * 1024 * 1024 },
        inspection: inspectDocument(buildMissingTexture()),
        issues: [warning, { ...error, message: 'Line one\nline | two' }],
        khronos: null,
        screenshots: [],
        approval: { technical: 'approved', visual: 'rejected' },
        measured: {
          loadMs: 900,
          avgFrameMs: 9,
          p95FrameMs: 14,
          drawCalls: 1,
          triangles: 12,
          device: 'Phone, Safari',
        },
      }),
    );
    const md = renderReportMarkdown(report);
    expect(md).toContain('**Status:** FAILED');
    expect(md).toContain('(9.00 MB, 9,437,184 bytes)');
    expect(md).toContain('| fileBytes | 9,437,184 | 8,388,608 | bytes | FAIL |');
    expect(md).toContain('Khronos glTF validator: not run.');
    expect(md).toContain('- **warning** `NAMING_LIGHT` (Lamp): Light name is unconventional');
    expect(md).toContain('- **error** `MISSING_TEXTURE`: Line one line | two');
    expect(md).toContain('- Cameras: none');
    expect(md).toContain(
      '| MAT_floor__missing | metallic-roughness | floor | missing | baseColor:T_missing | T_missing | 1 |',
    );
    expect(md).toContain(
      '| T_missing | png | 0×0 | 0 B | 0 B | no | MAT_floor__missing.baseColor |',
    );
    expect(md).toContain('Measured on Phone, Safari: load 900 ms');
    expect(md).toContain('Measured runtime figures are listed separately below.');
    expect(md).toMatch(/- \*\*error\*\*: Over budget: fileBytes/);
    expect(md).not.toContain('## Screenshots');
    expect(md).toContain('- Technical: approved');
    expect(md).toContain('- Visual: rejected');
  });

  it('renders WARN rows, unsupported extensions, LOD gaps and an empty recommendation list', () => {
    const base = buildQualityReport(input({ inspection: inspectDocument(buildMissingCamera()) }));
    const report = {
      ...base,
      budget: {
        ...base.budget,
        checks: [
          { metric: 'materials', value: 46, limit: 48, status: 'warn' as const, unit: 'materials' },
        ],
      },
      materials: { ...base.materials, unsupportedFeatures: ['KHR_materials_variants'], items: [] },
      textures: { ...base.textures, items: [], count: 0 },
      lods: {
        levels: [
          { level: 0, nodes: 1, triangles: 2 },
          { level: 2, nodes: 1, triangles: 1 },
        ],
        missingLevels: [1],
      },
      geometry: { ...base.geometry, layers: {} },
      recommendations: [],
    };
    const md = renderReportMarkdown(report);
    expect(md).toContain('| materials | 46 | 48 | materials | WARN |');
    expect(md).toContain('Unsupported extensions: KHR_materials_variants');
    expect(md).toContain('Missing levels: LOD1');
    expect(md).toContain('## Recommendations\n\nNone.');
    expect(md).toContain('## Textures (0)\n\nTotal:');
    expect(md).not.toContain('| Layer |');
  });

  it('escapes pipes in table cells', () => {
    const base = buildQualityReport(input());
    const report = {
      ...base,
      budget: {
        ...base.budget,
        checks: [{ metric: 'a|b', value: 1, limit: 2, status: 'ok' as const, unit: 'x' }],
      },
    };
    expect(renderReportMarkdown(report)).toContain('| a\\|b | 1 | 2 | x | ok |');
  });
});
