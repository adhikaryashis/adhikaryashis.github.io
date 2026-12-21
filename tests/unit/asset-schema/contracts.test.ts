import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ENVIRONMENT_BUDGETS,
  DELEGATED_AGENT_ACTOR,
  LifecycleError,
  applyLifecycleEvent,
  budgetFor,
  classifyName,
  createAssetRecord,
  environmentDefinitionSchema,
  findPublicLeaks,
  isAllowedApprover,
  isConventionalName,
  materialLibrarySchema,
  parseLayerName,
  parseLightName,
  parseLodName,
  parseMaterialName,
  parsePrefixed,
  publishReadiness,
  publishedManifestSchema,
  type AssetRecord,
  type LifecycleEvent,
} from '@studio/asset-schema';
import { roomEnvironment } from '../automation/env-fixture.ts';

const at = '2026-12-21T10:00:00.000Z';
const A = 'a'.repeat(64);
const B = 'b'.repeat(64);
const file = (name: string, sha: string) => ({ path: `assets/x/${name}`, sha256: sha, bytes: 10 });

const fresh = () =>
  createAssetRecord({
    assetId: 'room',
    version: '1.0.0',
    kind: 'gallery',
    blendFile: 'assets/blender/studio.blend',
    scene: 'SCN_room',
    definition: 'assets/environments/room/environment.json',
  });

const event = (partial: Record<string, unknown>) =>
  ({ actor: 'automation', at, ...partial }) as unknown as LifecycleEvent;

const apply = (record: AssetRecord, ...events: Array<Record<string, unknown>>) =>
  events.reduce((current, next) => applyLifecycleEvent(current, event(next)), record);

const EXPORT = { type: 'export', file: file('room.glb', A) };
const optimize = (sha: string) => ({
  type: 'optimize',
  high: file('high.glb', sha),
  mobile: file('mobile.glb', sha),
  ktx2: true,
  geometryCompression: 'meshopt',
});
const validate = (sha: string, status: 'passed' | 'failed' = 'passed') => ({
  type: 'validate',
  summary: {
    status,
    errors: status === 'failed' ? 1 : 0,
    warnings: 0,
    report: 'assets/reports/room/1.0.0/validation.json',
    at,
    checksum: sha,
  },
});
const approve = (scope: 'technical' | 'visual' | 'both', extra: Record<string, unknown> = {}) => ({
  type: 'approve',
  actor: DELEGATED_AGENT_ACTOR,
  scope,
  checksum: A,
  evidence: ['assets/renders/room/afternoon.jpg'],
  ...extra,
});

const validated = () => apply(fresh(), EXPORT, optimize(A), validate(A));
const approved = () => apply(validated(), approve('both'));

describe('asset lifecycle', () => {
  it('needs both approvals before publishing', () => {
    const technical = apply(validated(), approve('technical'));
    expect(technical.state).toBe('validated');
    expect(publishReadiness(technical).reasons).toContain('Visual approval missing.');
    expect(apply(technical, approve('visual')).state).toBe('approved');
  });

  it('publishes an approved record once, to its own versioned folder', () => {
    expect(() => apply(approved(), { type: 'publish', publicDir: '/environments/room/' })).toThrow(
      LifecycleError,
    );
    const published = apply(approved(), {
      type: 'publish',
      publicDir: '/environments/room/1.0.0/',
    });
    expect(published.state).toBe('published');
    expect(publishReadiness(published).ok).toBe(false);
    expect(() => apply(published, { type: 'reject' })).toThrow(/cannot be rejected/);
    expect(() => apply(published, EXPORT)).toThrow(/from state "published"/);
  });

  it('refuses approvals that do not match the reviewed, passing file', () => {
    expect(() => apply(validated(), approve('both', { actor: 'automation' }))).toThrow(/human/);
    expect(() => apply(validated(), approve('both', { checksum: B }))).toThrow(/checksum/);
    expect(() => apply(validated(), approve('visual', { evidence: [] }))).toThrow(/evidence/);
    expect(() => apply(validated(), { ...approve('both'), actor: ' ' })).toThrow(/actor/);
    expect(isAllowedApprover('Jane Reviewer')).toBe(true);
    expect(isAllowedApprover('claude')).toBe(false);
  });

  it('drops approvals when the file changes, and keeps them when it does not', () => {
    expect(apply(approved(), validate(A)).state).toBe('approved');
    const failed = apply(approved(), validate(A, 'failed'));
    expect(failed.state).toBe('needs-changes');
    expect(failed.approvals.visual.status).toBe('pending');
    const reoptimized = apply(approved(), optimize(B));
    expect(reoptimized.state).toBe('optimized');
    expect(reoptimized.validation).toBeNull();
    expect(() => apply(reoptimized, validate(A))).toThrow(/does not match/);
  });

  it('sends a record back with a reason, or rejects it', () => {
    expect(() => apply(validated(), { type: 'request-changes' })).toThrow(/notes/);
    const back = apply(validated(), { type: 'request-changes', notes: 'Too dark.' });
    expect(back.state).toBe('needs-changes');
    expect(back.history.at(-1)).toMatchObject({ event: 'request-changes', notes: 'Too dark.' });
    expect(apply(validated(), { type: 'reject' }).state).toBe('rejected');
    expect(() => apply(fresh(), optimize(A))).toThrow(/from state "source"/);
  });
});

describe('environment definition', () => {
  it('rejects references to things that do not exist', () => {
    const env = roomEnvironment();
    const result = environmentDefinitionSchema.safeParse({
      ...env,
      defaultViewpoint: 'nowhere',
      blender: { scene: 'SCN_other' },
      lighting: { presets: ['afternoon'], default: 'night' },
      materialSlots: [{ id: 'floor', label: 'Floor', options: ['travertine'], default: 'oak' }],
      layers: [env.layers[0], env.layers[0]],
      hotspots: [{ ...env.hotspots[0], materialSlot: 'ghost', viewpoint: 'ghost' }],
    });
    expect(result.success).toBe(false);
    const paths = result.error?.issues.map((issue) => issue.path.join('.'));
    expect(paths).toEqual(
      expect.arrayContaining([
        'defaultViewpoint',
        'blender.scene',
        'lighting.default',
        'materialSlots.0.default',
        'layers',
        'hotspots.0.materialSlot',
        'hotspots.0.viewpoint',
      ]),
    );
  });
});

describe('material library', () => {
  const oak = {
    id: 'oak',
    label: 'Oak',
    category: 'wood',
    description: 'European oak.',
    swatch: '#a98456',
    pbr: { color: '#a98456', roughness: 0.6, metalness: 0 },
  };

  it('fills PBR defaults and rejects duplicate ids', () => {
    const [parsed] = materialLibrarySchema.parse([oak]);
    expect(parsed?.pbr).toMatchObject({ normalScale: 1, tileSizeMeters: 1, envMapIntensity: 1 });
    expect(parsed?.textures).toEqual({});
    expect(materialLibrarySchema.safeParse([oak, oak]).error?.issues[0]?.message).toMatch(
      /Duplicate material id/,
    );
  });
});

describe('naming conventions', () => {
  it('parses conventional names', () => {
    expect(parseMaterialName('MAT_floor__travertine')).toEqual({
      slot: 'floor',
      variant: 'travertine',
    });
    expect(parseLayerName('LYR_walls')).toBe('walls');
    expect(parseLodName('sofa_LOD2')).toEqual({ base: 'sofa', level: 2 });
    expect(parsePrefixed('door', 'DOOR_dining-gallery')).toBe('dining-gallery');
    expect(parseLightName('LGT_pendants_dining-01')).toEqual({
      group: 'pendants',
      name: 'dining-01',
    });
  });

  it('returns null or false for names that break the pattern', () => {
    expect(parseMaterialName('MAT_floor')).toBeNull();
    expect(parseLayerName('LYR_roof')).toBeNull();
    expect(parseLodName('sofa')).toBeNull();
    expect(parsePrefixed('camera', 'CAM_Main View')).toBeNull();
    expect(parseLightName('LGT_lamp')).toBeNull();
    expect(classifyName('HOT_sofa')).toBe('hotspot');
    expect(isConventionalName('CAM_Main View')).toBe(false);
    expect(isConventionalName('Cube.001')).toBe(true);
  });
});

describe('published manifest', () => {
  it('finds machine paths, internal paths and internal fields', () => {
    const leaks = findPublicLeaks({
      a: ['C:\\Users\\someone\\file.glb'],
      b: 'assets/exports/room.glb',
      reviewer: 'x',
    });
    expect(leaks.join('\n')).toMatch(/Machine-specific path at a\.0/);
    expect(leaks.join('\n')).toMatch(/Internal asset path at b/);
    expect(leaks.join('\n')).toMatch(/Internal field "reviewer"/);
  });

  it('accepts an empty manifest', () => {
    expect(publishedManifestSchema.parse({ schemaVersion: 1, environments: [] })).toBeTruthy();
  });
});

describe('budgets', () => {
  it('returns the budget for a tier', () => {
    expect(budgetFor(DEFAULT_ENVIRONMENT_BUDGETS, 'mobile')).toBe(
      DEFAULT_ENVIRONMENT_BUDGETS.mobile,
    );
  });
});
