/**
 * Pipeline validation rules over an asset-inspection result (pure — unit-tested).
 * Combines naming conventions, scale, required nodes (CAM_/HOT_/DOOR_/LYR_), budgets,
 * texture state and the Khronos glTF-Validator summary into QualityReport issues.
 */
import type { BudgetCheck, EnvironmentDefinition, Issue } from '@studio/asset-schema';
import { NAME_PATTERNS, classifyName, isConventionalName } from '@studio/asset-schema';
import type { Inspection } from '@studio/asset-inspection';
import { INFRA_MAX_FILE_BYTES } from '../optimize/plan.ts';

export interface KhronosSummary {
  errors: number;
  warnings: number;
  infos: number;
  hints: number;
  messages: Array<{ code: string; message: string; severity: number; pointer?: string }>;
}

export interface RuleInput {
  env: Pick<
    EnvironmentDefinition,
    'id' | 'dimensions' | 'viewpoints' | 'hotspots' | 'connections' | 'layers'
  >;
  inspection: Inspection;
  nodeNames: string[];
  budgetChecks: BudgetCheck[];
  khronos: KhronosSummary | null;
  /** Whether textures were expected to be KTX2 (ktx CLI available). */
  ktxAvailable: boolean;
}

const issue = (
  severity: Issue['severity'],
  code: string,
  message: string,
  subject?: string,
): Issue =>
  subject === undefined ? { severity, code, message } : { severity, code, message, subject };

/** Scale sanity: each bound must be within [0.5×, 3×] of the declared interior size (catches cm/inch exports). */
export function scaleIssues(
  size: [number, number, number],
  dims: { width: number; height: number; depth: number },
): Issue[] {
  const declared: Array<[string, number, number]> = [
    ['width', size[0], dims.width],
    ['height', size[1], dims.height],
    ['depth', size[2], dims.depth],
  ];
  const issues: Issue[] = [];
  for (const [axis, measured, expected] of declared) {
    if (measured < expected * 0.5 || measured > expected * 3) {
      issues.push(
        issue(
          'error',
          'SCALE_MISMATCH',
          `Scene ${axis} is ${measured.toFixed(2)} m but the environment declares ${expected} m (units must be metres at scale 1).`,
        ),
      );
    }
  }
  return issues;
}

export function namingIssues(names: string[]): Issue[] {
  const issues: Issue[] = [];
  const seen = new Map<string, number>();
  for (const name of names) {
    if (!name) continue;
    seen.set(name, (seen.get(name) ?? 0) + 1);
    if (!isConventionalName(name))
      issues.push(
        issue('error', 'NAME_CONVENTION', `"${name}" does not match its prefix convention`, name),
      );
  }
  for (const [name, count] of seen) {
    if (count > 1 && classifyName(name))
      issues.push(issue('error', 'DUPLICATE_NAME', `"${name}" is used by ${count} nodes`, name));
  }
  return issues;
}

export function requiredNodeIssues(input: Pick<RuleInput, 'env' | 'inspection'>): Issue[] {
  const { env, inspection } = input;
  const g = inspection.geometry;
  const issues: Issue[] = [];
  if (g.cameras.length === 0)
    issues.push(issue('error', 'NO_CAMERA', 'The file has no CAM_ camera nodes'));
  for (const viewpoint of env.viewpoints) {
    const name = `CAM_${viewpoint.id}`;
    if (!g.cameras.includes(name))
      issues.push(issue('error', 'CAMERA_MISSING', `Viewpoint camera ${name} is missing`, name));
  }
  for (const camera of g.cameras) {
    if (!NAME_PATTERNS.camera.test(camera))
      issues.push(issue('error', 'CAMERA_NAME', 'Cameras must be named CAM_<id>', camera));
  }
  for (const hotspot of env.hotspots) {
    const name = `HOT_${hotspot.id}`;
    if (!g.hotspots.includes(name))
      issues.push(issue('error', 'HOTSPOT_MISSING', `Hotspot anchor ${name} is missing`, name));
  }
  for (const connection of env.connections) {
    const name = `DOOR_${connection.target}`;
    if (!g.doors.includes(name))
      issues.push(issue('error', 'DOOR_MISSING', `Doorway node ${name} is missing`, name));
  }
  for (const layer of env.layers) {
    if (!(layer.id in g.layers))
      issues.push(
        issue(
          'warning',
          'LAYER_MISSING',
          `Layer node LYR_${layer.id} is missing`,
          `LYR_${layer.id}`,
        ),
      );
  }
  for (const light of g.lights) {
    if (!NAME_PATTERNS.light.test(light))
      issues.push(issue('error', 'LIGHT_NAME', 'Lights must be named LGT_<group>_<name>', light));
  }
  return issues;
}

/**
 * Tier budgets are reported targets (owner decision 2026-12-17: adaptive tiers, no fixed caps),
 * so misses are info. The one hard limit is the per-file hosting limit, which is an error.
 */
export function budgetIssues(checks: BudgetCheck[]): Issue[] {
  const issues: Issue[] = checks
    // A texture edge exactly at the tier limit is the intended size, not a near miss.
    .filter(
      (check) =>
        check.status !== 'ok' &&
        !(check.metric === 'maxTextureDimension' && check.value <= check.limit),
    )
    .map((check) =>
      issue(
        'info',
        check.status === 'fail' ? 'BUDGET_EXCEEDED' : 'BUDGET_NEAR',
        `${check.metric}: ${check.value} ${check.unit} (target ${check.limit})`,
        check.metric,
      ),
    );
  for (const check of checks) {
    if (check.metric === 'fileBytes' && check.value > INFRA_MAX_FILE_BYTES) {
      issues.push(
        issue(
          'error',
          'FILE_TOO_LARGE',
          `${check.value} bytes exceeds the ${INFRA_MAX_FILE_BYTES}-byte hosting limit`,
          check.metric,
        ),
      );
    }
  }
  return issues;
}

export function textureIssues(inspection: Inspection, ktxAvailable: boolean): Issue[] {
  const issues: Issue[] = [];
  for (const material of inspection.materials.items) {
    for (const missing of material.missingTextures) {
      issues.push(
        issue(
          'error',
          'TEXTURE_MISSING',
          `Material ${material.name} references a missing texture`,
          missing,
        ),
      );
    }
  }
  const nonKtx = inspection.textures.items.filter((t) => !t.compression.startsWith('ktx2'));
  if (nonKtx.length > 0) {
    issues.push(
      issue(
        'warning',
        'KTX2_NOT_APPLIED',
        ktxAvailable
          ? `${nonKtx.length} texture(s) are not KTX2 (encoding failed; WebP fallback used).`
          : `${nonKtx.length} texture(s) use the WebP fallback: the KTX-Software ktx CLI was not found (KTX2 not applied).`,
      ),
    );
  }
  for (const texture of inspection.textures.items) {
    if (!texture.powerOfTwo && texture.width > 0) {
      issues.push(
        issue(
          'warning',
          'TEXTURE_NPOT',
          `${texture.width}×${texture.height} is not a power of two`,
          texture.name,
        ),
      );
    }
  }
  for (const feature of inspection.materials.unsupportedFeatures) {
    issues.push(
      issue(
        'error',
        'UNSUPPORTED_EXTENSION',
        `${feature} is not supported by the three.js runtime`,
        feature,
      ),
    );
  }
  return issues;
}

/**
 * Khronos findings that are expected for this pipeline and harmless for the three.js runtime.
 * They are kept as info (visible in reports) instead of warnings.
 */
export function isKnownKhronosFinding(
  message: { code: string; message: string },
  ktx2Images = false,
): boolean {
  if (message.code === 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE') return true; // three.js derives tangents per pixel
  // glTF-Validator 2.0.0-dev.3.10 cannot parse KTX2 payloads; asset-inspection reads them with ktx-parse instead.
  if (message.code === 'IMAGE_UNRECOGNIZED_FORMAT' && ktx2Images) return true;
  // The validator's image MIME list predates KHR_texture_basisu images referenced via the extension.
  return message.code === 'VALUE_NOT_IN_LIST' && message.message.includes('image/ktx2');
}

/** Khronos glTF-Validator: errors fail validation; warnings stay warnings; repeats are grouped. */
export function khronosIssues(summary: KhronosSummary | null, ktx2Images = false): Issue[] {
  if (!summary)
    return [issue('warning', 'KHRONOS_NOT_RUN', 'The Khronos glTF-Validator did not run')];
  const grouped = new Map<
    string,
    { severity: Issue['severity']; text: string; count: number; pointer?: string }
  >();
  for (const message of summary.messages) {
    if (message.severity > 1) continue;
    const known = isKnownKhronosFinding(message, ktx2Images);
    const severity: Issue['severity'] =
      message.severity === 0 ? 'error' : known ? 'info' : 'warning';
    const key = `${severity}|${message.code}|${message.message}`;
    const entry = grouped.get(key);
    if (entry) entry.count++;
    else
      grouped.set(key, {
        severity,
        text: `${message.code}: ${message.message}`,
        count: 1,
        ...(message.pointer ? { pointer: message.pointer } : {}),
      });
  }
  return [...grouped.values()].map((g) =>
    issue(
      g.severity,
      g.severity === 'error'
        ? 'KHRONOS_ERROR'
        : g.severity === 'warning'
          ? 'KHRONOS_WARNING'
          : 'KHRONOS_KNOWN',
      g.count > 1 ? `${g.text} (×${g.count})` : g.text,
      g.count > 1 ? undefined : g.pointer,
    ),
  );
}

export function evaluate(input: RuleInput): Issue[] {
  return [
    ...khronosIssues(
      input.khronos,
      input.inspection.textures.items.length > 0 &&
        input.inspection.textures.items.every((t) => t.compression.startsWith('ktx2')),
    ),
    ...namingIssues(input.nodeNames),
    ...requiredNodeIssues(input),
    ...scaleIssues(input.inspection.geometry.bounds.size, input.env.dimensions),
    ...budgetIssues(input.budgetChecks),
    ...textureIssues(input.inspection, input.ktxAvailable),
  ];
}
