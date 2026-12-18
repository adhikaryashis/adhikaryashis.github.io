import { describe, expect, it } from 'vitest';
import { DEFAULT_ENVIRONMENT_BUDGETS, type BudgetCheck } from '@studio/asset-schema';
import { checkBudgets, inspectDocument } from '@studio/asset-inspection';
import {
  budgetIssues,
  evaluate,
  isKnownKhronosFinding,
  khronosIssues,
  namingIssues,
  requiredNodeIssues,
  scaleIssues,
  textureIssues,
  type KhronosSummary,
} from '../../../automation/src/validate/rules.ts';
import { DOCUMENT_FIXTURES } from '../../support/fixtures/generate.ts';
import { roomEnvironment } from './env-fixture.ts';

const codes = (issues: Array<{ code: string }>) => issues.map((i) => i.code);
const clean: KhronosSummary = { errors: 0, warnings: 0, infos: 0, hints: 0, messages: [] };

function run(
  name: keyof typeof DOCUMENT_FIXTURES,
  khronos: KhronosSummary | null = clean,
  ktxAvailable = true,
) {
  const doc = DOCUMENT_FIXTURES[name]();
  const inspection = inspectDocument(doc);
  return evaluate({
    env: roomEnvironment(),
    inspection,
    nodeNames: doc
      .getRoot()
      .listNodes()
      .map((n) => n.getName()),
    budgetChecks: checkBudgets(inspection, DEFAULT_ENVIRONMENT_BUDGETS.high, 10_000),
    khronos,
    ktxAvailable,
  });
}

describe('validation rules', () => {
  it('accepts the valid room apart from the PNG (non-KTX2) texture warning', () => {
    const issues = run('valid-room');
    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(codes(issues)).toEqual(['KTX2_NOT_APPLIED']);
    expect(issues[0]!.message).toMatch(/encoding failed/);
    expect(run('valid-room', clean, false)[0]!.message).toMatch(/KTX2 not applied/);
  });

  it('flags a missing camera', () => {
    expect(codes(run('missing-camera'))).toEqual(
      expect.arrayContaining(['NO_CAMERA', 'CAMERA_MISSING']),
    );
  });

  it('flags centimetre exports via scale', () => {
    expect(codes(run('bad-scale'))).toContain('SCALE_MISMATCH');
    expect(scaleIssues([6, 3, 5], { width: 6, height: 3, depth: 5 })).toEqual([]);
    expect(scaleIssues([0.06, 0.03, 0.05], { width: 6, height: 3, depth: 5 })).toHaveLength(3);
  });

  it('flags missing textures and oversized textures against the budget', () => {
    expect(codes(run('missing-texture'))).toContain('TEXTURE_MISSING');
    expect(codes(run('oversized-texture'))).toContain('BUDGET_EXCEEDED');
  });

  it('checks naming and duplicates', () => {
    expect(namingIssues(['CAM_overview', 'sofa', ''])).toEqual([]);
    expect(codes(namingIssues(['CAM_Over View', 'LYR_roof', 'HOT_a', 'HOT_a']))).toEqual([
      'NAME_CONVENTION',
      'NAME_CONVENTION',
      'DUPLICATE_NAME',
    ]);
  });

  it('requires hotspots, doors, layers and conventional lights', () => {
    const inspection = inspectDocument(DOCUMENT_FIXTURES['valid-room']());
    inspection.geometry.hotspots = [];
    inspection.geometry.doors = [];
    inspection.geometry.layers = {};
    inspection.geometry.lights = ['Lamp'];
    inspection.geometry.cameras = ['CAM_overview', 'Camera'];
    expect(codes(requiredNodeIssues({ env: roomEnvironment(), inspection }))).toEqual(
      expect.arrayContaining([
        'HOTSPOT_MISSING',
        'DOOR_MISSING',
        'LAYER_MISSING',
        'LIGHT_NAME',
        'CAMERA_NAME',
      ]),
    );
  });

  it('turns budget checks into issues (texture edge at the limit is fine)', () => {
    const checks: BudgetCheck[] = [
      { metric: 'fileBytes', value: 9, limit: 8, status: 'fail', unit: 'bytes' },
      { metric: 'triangles', value: 95, limit: 100, status: 'warn', unit: 'triangles' },
      { metric: 'maxTextureDimension', value: 2048, limit: 2048, status: 'warn', unit: 'px' },
      { metric: 'materials', value: 1, limit: 10, status: 'ok', unit: 'materials' },
    ];
    expect(budgetIssues(checks).map((i) => [i.severity, i.code])).toEqual([
      ['info', 'BUDGET_EXCEEDED'],
      ['info', 'BUDGET_NEAR'],
    ]);
    const huge: BudgetCheck[] = [
      { metric: 'fileBytes', value: 50 * 1024 * 1024, limit: 8, status: 'fail', unit: 'bytes' },
    ];
    expect(budgetIssues(huge).map((i) => [i.severity, i.code])).toEqual([
      ['info', 'BUDGET_EXCEEDED'],
      ['error', 'FILE_TOO_LARGE'],
    ]);
  });

  it('reports unsupported extensions and NPOT textures', () => {
    const inspection = inspectDocument(DOCUMENT_FIXTURES['valid-room']());
    inspection.materials.unsupportedFeatures = ['KHR_materials_pbrSpecularGlossiness'];
    inspection.textures.items[0] = {
      ...inspection.textures.items[0]!,
      powerOfTwo: false,
      width: 3,
      compression: 'ktx2-etc1s',
    };
    expect(codes(textureIssues(inspection, true))).toEqual([
      'TEXTURE_NPOT',
      'UNSUPPORTED_EXTENSION',
    ]);
  });

  it('groups Khronos findings and downgrades the known ones', () => {
    const summary: KhronosSummary = {
      errors: 1,
      warnings: 4,
      infos: 1,
      hints: 0,
      messages: [
        { code: 'ACCESSOR_INVALID', message: 'bad', severity: 0, pointer: '/accessors/0' },
        { code: 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE', message: 'tangents', severity: 1 },
        { code: 'VALUE_NOT_IN_LIST', message: "Invalid value 'image/ktx2'.", severity: 1 },
        { code: 'IMAGE_UNRECOGNIZED_FORMAT', message: 'x', severity: 1 },
        { code: 'IMAGE_UNRECOGNIZED_FORMAT', message: 'x', severity: 1 },
        { code: 'UNUSED_OBJECT', message: 'info', severity: 2 },
      ],
    };
    const plain = khronosIssues(summary);
    expect(plain.map((i) => [i.severity, i.code])).toEqual([
      ['error', 'KHRONOS_ERROR'],
      ['info', 'KHRONOS_KNOWN'],
      ['info', 'KHRONOS_KNOWN'],
      ['warning', 'KHRONOS_WARNING'],
    ]);
    expect(plain[3]!.message).toContain('(×2)');
    expect(plain[0]!.subject).toBe('/accessors/0');
    expect(khronosIssues(summary, true).filter((i) => i.severity === 'warning')).toEqual([]);
    expect(isKnownKhronosFinding({ code: 'OTHER', message: '' })).toBe(false);
    expect(codes(khronosIssues(null))).toEqual(['KHRONOS_NOT_RUN']);
  });
});
