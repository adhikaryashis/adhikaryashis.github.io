/** Writes QualityReport JSON + Markdown per tier into assets/reports/<id>/<version>/. */
import { mkdir, writeFile } from 'node:fs/promises';
import type { AssetRecord, EnvironmentDefinition, QualityReport } from '@studio/asset-schema';
import {
  buildQualityReport,
  renderReportJson,
  renderReportMarkdown,
} from '@studio/asset-inspection';
import { sha256 } from '../pipeline/files.ts';
import { REPO_ROOT, assetPaths, fromRepoPath } from '../pipeline/paths.ts';
import { budgetsFor } from '../pipeline/records.ts';
import type { TierValidation } from '../validate/validate.ts';
import { readFile } from 'node:fs/promises';

export const GENERATOR = 'studio-automation asset:report';

export interface WrittenReport {
  tier: 'high' | 'mobile';
  json: string;
  markdown: string;
  report: QualityReport;
}

export async function writeReports(
  env: EnvironmentDefinition,
  record: AssetRecord,
  validations: TierValidation[],
  now: Date = new Date(),
  root: string = REPO_ROOT,
): Promise<WrittenReport[]> {
  const dir = assetPaths(env.id, env.version).reportsDir;
  await mkdir(fromRepoPath(dir, root), { recursive: true });
  const screenshots = record.posters.map((p) => p.file.path);
  const written: WrittenReport[] = [];
  for (const validation of validations) {
    const bytes = new Uint8Array(await readFile(fromRepoPath(validation.file, root)));
    const report = buildQualityReport({
      generatedAt: now.toISOString(),
      generator: GENERATOR,
      asset: {
        id: env.id,
        version: env.version,
        tier: validation.tier,
        file: validation.file,
        sha256: sha256(bytes),
        bytes: bytes.byteLength,
      },
      inspection: validation.inspection,
      budget: budgetsFor(env)[validation.tier],
      tier: validation.tier,
      issues: validation.issues,
      khronos: validation.khronos
        ? {
            errors: validation.khronos.errors,
            warnings: validation.khronos.warnings,
            infos: validation.khronos.infos,
            hints: validation.khronos.hints,
          }
        : null,
      screenshots,
      approval: {
        technical: record.approvals.technical.status,
        visual: record.approvals.visual.status,
      },
    });
    const json = `${dir}/${validation.tier}.report.json`;
    const markdown = `${dir}/${validation.tier}.report.md`;
    await writeFile(fromRepoPath(json, root), renderReportJson(report), 'utf8');
    await writeFile(fromRepoPath(markdown, root), renderReportMarkdown(report), 'utf8');
    written.push({ tier: validation.tier, json, markdown, report });
  }
  return written;
}
