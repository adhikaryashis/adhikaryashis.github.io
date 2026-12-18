import {
  qualityReportSchema,
  type Issue,
  type QualityReport,
  type TierBudget,
} from '@studio/asset-schema';
import { checkBudgets, complexityScore } from './budgets.ts';
import type { Inspection } from './inspect.ts';
import { recommend } from './recommend.ts';

export interface BuildQualityReportInput {
  generatedAt: string;
  generator: string;
  asset: QualityReport['asset'];
  inspection: Inspection;
  budget: TierBudget;
  tier: 'high' | 'mobile';
  issues: Issue[];
  khronos: QualityReport['validation']['khronos'];
  screenshots: string[];
  approval: QualityReport['approval'];
  measured?: QualityReport['performance']['measured'];
}

export function validationStatus(issues: Issue[]): QualityReport['validation']['status'] {
  if (issues.some((issue) => issue.severity === 'error')) return 'failed';
  if (issues.some((issue) => issue.severity === 'warning')) return 'passed-with-warnings';
  return 'passed';
}

/** Assembles a quality report and validates it against `qualityReportSchema` (throws if invalid). */
export function buildQualityReport(input: BuildQualityReportInput): QualityReport {
  const { inspection, budget } = input;
  const checks = checkBudgets(inspection, budget, input.asset.bytes);
  const report: QualityReport = {
    reportSchemaVersion: 1,
    generatedAt: input.generatedAt,
    generator: input.generator,
    asset: input.asset,
    validation: {
      status: validationStatus(input.issues),
      issues: input.issues,
      khronos: input.khronos,
    },
    geometry: inspection.geometry,
    materials: inspection.materials,
    textures: inspection.textures,
    lods: inspection.lods,
    performance: {
      fileBytes: input.asset.bytes,
      geometryBytes: inspection.geometryBytes,
      textureBytes: inspection.textureBytes,
      materialCount: inspection.materials.count,
      complexityScore: complexityScore(inspection, budget),
      measured: input.measured ?? null,
    },
    budget: { tier: input.tier, checks },
    recommendations: recommend(inspection, checks),
    screenshots: input.screenshots,
    approval: input.approval,
  };
  return qualityReportSchema.parse(report);
}

/** Stable JSON rendering: 2-space indentation and a trailing newline. */
export function renderReportJson(report: QualityReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function num(value: number): string {
  return value.toLocaleString('en-US');
}

/** Collapses line breaks so free text cannot break a list item. */
function inline(value: string): string {
  return value.replace(/\s*\r?\n\s*/g, ' ');
}

/** Escapes characters that would break a Markdown table cell. */
function cell(value: string): string {
  return inline(value).replace(/\|/g, '\\|');
}

function table(headers: string[], rows: string[][]): string[] {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.map(cell).join(' | ')} |`),
  ];
}

const STATUS_LABEL: Record<QualityReport['validation']['status'], string> = {
  passed: 'PASSED',
  'passed-with-warnings': 'PASSED WITH WARNINGS',
  failed: 'FAILED',
};

const CHECK_LABEL: Record<QualityReport['budget']['checks'][number]['status'], string> = {
  ok: 'ok',
  warn: 'WARN',
  fail: 'FAIL',
};

function vec(values: readonly number[]): string {
  return values.map((v) => v.toFixed(2)).join(' × ');
}

/** Human-readable Markdown rendering of a quality report. Contains repo-relative paths only. */
export function renderReportMarkdown(report: QualityReport): string {
  const { asset, validation, geometry, materials, textures, lods, performance } = report;
  const lines: string[] = [];

  lines.push(`# Quality report: ${asset.id} ${asset.version} (${asset.tier})`, '');
  lines.push(`- **Status:** ${STATUS_LABEL[validation.status]}`);
  lines.push(
    `- **File:** \`${asset.file}\` (${formatBytes(asset.bytes)}, ${num(asset.bytes)} bytes)`,
  );
  lines.push(`- **SHA-256:** \`${asset.sha256}\``);
  lines.push(`- **Generated:** ${report.generatedAt} by ${report.generator}`);
  lines.push(`- **Complexity score:** ${performance.complexityScore} / 100 (heuristic)`);
  lines.push('');
  lines.push(
    '> GPU texture memory and draw calls in this report are **estimates** derived from the file, not measurements.' +
      (performance.measured ? ' Measured runtime figures are listed separately below.' : ''),
  );
  lines.push('');

  lines.push(`## Budget (${report.budget.tier})`, '');
  lines.push(
    ...table(
      ['Metric', 'Value', 'Limit', 'Unit', 'Status'],
      report.budget.checks.map((c) => [
        c.metric,
        num(c.value),
        num(c.limit),
        c.unit,
        CHECK_LABEL[c.status],
      ]),
    ),
  );
  lines.push('');

  lines.push('## Validation', '');
  if (validation.khronos) {
    const k = validation.khronos;
    lines.push(
      `Khronos glTF validator: ${k.errors} error(s), ${k.warnings} warning(s), ${k.infos} info(s), ${k.hints} hint(s).`,
      '',
    );
  } else {
    lines.push('Khronos glTF validator: not run.', '');
  }
  if (validation.issues.length === 0) {
    lines.push('No issues.');
  } else {
    for (const issue of validation.issues) {
      const subject = issue.subject ? ` (${issue.subject})` : '';
      lines.push(`- **${issue.severity}** \`${issue.code}\`${subject}: ${inline(issue.message)}`);
    }
  }
  lines.push('');

  lines.push('## Geometry', '');
  lines.push(
    ...table(
      [
        'Scenes',
        'Nodes',
        'Meshes',
        'Primitives',
        'Vertices',
        'Triangles',
        'Instanced nodes',
        'Draw calls (est.)',
        'Depth',
      ],
      [
        [
          num(geometry.scenes),
          num(geometry.nodes),
          num(geometry.meshes),
          num(geometry.primitives),
          num(geometry.vertices),
          num(geometry.triangles),
          num(geometry.instancedNodes),
          num(geometry.drawCallsEstimate),
          num(geometry.hierarchyDepth),
        ],
      ],
    ),
  );
  lines.push('');
  lines.push(
    `Bounds (m): size ${vec(geometry.bounds.size)}; min ${vec(geometry.bounds.min)}; max ${vec(geometry.bounds.max)}`,
  );
  lines.push('');
  const layerRows = Object.entries(geometry.layers).map(([id, l]) => [
    id,
    num(l.nodes),
    num(l.triangles),
  ]);
  if (layerRows.length > 0) {
    lines.push(...table(['Layer', 'Nodes', 'Triangles'], layerRows), '');
  }
  const named = (label: string, names: string[]) =>
    `- ${label}: ${names.length > 0 ? names.join(', ') : 'none'}`;
  lines.push(
    named('Cameras', geometry.cameras),
    named('Lights', geometry.lights),
    named('Hotspots', geometry.hotspots),
    named('Doors', geometry.doors),
  );
  lines.push('');

  lines.push(`## Materials (${materials.count})`, '');
  if (materials.items.length > 0) {
    lines.push(
      ...table(
        ['Name', 'Model', 'Slot', 'Variant', 'Textures', 'Missing', 'Primitives'],
        materials.items.map((m) => [
          m.name,
          m.model,
          m.slot ?? '—',
          m.variant ?? '—',
          m.textures.length > 0 ? m.textures.join(', ') : '—',
          m.missingTextures.length > 0 ? m.missingTextures.join(', ') : '—',
          num(m.usedByPrimitives),
        ]),
      ),
    );
    lines.push('');
  }
  lines.push(
    `Unsupported extensions: ${materials.unsupportedFeatures.length > 0 ? materials.unsupportedFeatures.join(', ') : 'none'}`,
    '',
  );

  lines.push(`## Textures (${textures.count})`, '');
  if (textures.items.length > 0) {
    lines.push(
      ...table(
        ['Name', 'Format', 'Size', 'Bytes', 'GPU (est.)', 'Power of two', 'Used by'],
        textures.items.map((t) => [
          t.name,
          t.compression,
          `${t.width}×${t.height}`,
          formatBytes(t.bytes),
          formatBytes(t.estimatedGpuBytes),
          t.powerOfTwo ? 'yes' : 'no',
          t.usage.length > 0 ? t.usage.join(', ') : '—',
        ]),
      ),
    );
    lines.push('');
  }
  lines.push(
    `Total: ${formatBytes(textures.totalBytes)} on disk, ${formatBytes(textures.totalEstimatedGpuBytes)} estimated GPU memory.`,
    '',
  );

  lines.push('## LOD', '');
  lines.push(
    ...table(
      ['Level', 'Nodes', 'Triangles'],
      lods.levels.map((l) => [`LOD${l.level}`, num(l.nodes), num(l.triangles)]),
    ),
  );
  lines.push('');
  lines.push(
    `Missing levels: ${lods.missingLevels.length > 0 ? lods.missingLevels.map((l) => `LOD${l}`).join(', ') : 'none'}`,
  );
  lines.push('');

  lines.push('## Performance', '');
  lines.push(
    `- File: ${formatBytes(performance.fileBytes)}; geometry data: ${formatBytes(performance.geometryBytes)}; texture data: ${formatBytes(performance.textureBytes)}; materials: ${performance.materialCount}`,
  );
  if (performance.measured) {
    const m = performance.measured;
    lines.push(
      `- Measured on ${m.device}: load ${m.loadMs} ms, average frame ${m.avgFrameMs} ms, p95 frame ${m.p95FrameMs} ms, ${num(m.drawCalls)} draw calls, ${num(m.triangles)} triangles`,
    );
  } else {
    lines.push('- Measured: not measured yet.');
  }
  lines.push('');

  lines.push('## Recommendations', '');
  if (report.recommendations.length === 0) {
    lines.push('None.');
  } else {
    for (const r of report.recommendations) lines.push(`- **${r.severity}**: ${inline(r.message)}`);
  }
  lines.push('');

  if (report.screenshots.length > 0) {
    lines.push('## Screenshots', '');
    for (const shot of report.screenshots) lines.push(`- \`${shot}\``);
    lines.push('');
  }

  lines.push('## Approval', '');
  lines.push(`- Technical: ${report.approval.technical}`);
  lines.push(`- Visual: ${report.approval.visual}`);
  lines.push('', 'Approval is recorded by a named human reviewer, never by automation.', '');

  return lines.join('\n');
}
