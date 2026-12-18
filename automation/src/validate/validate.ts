/** Validates the optimised tiers of one environment (Khronos + pipeline rules). */
import { readFile } from 'node:fs/promises';
import type { NodeIO } from '@gltf-transform/core';
import type { EnvironmentDefinition, Issue, QualityTier } from '@studio/asset-schema';
import { checkBudgets, inspectDocument, type Inspection } from '@studio/asset-inspection';
import { createIO } from '../optimize/optimize.ts';
import { REPO_ROOT, assetPaths, fromRepoPath } from '../pipeline/paths.ts';
import { budgetsFor } from '../pipeline/records.ts';
import { runKhronos } from './khronos.ts';
import { evaluate, type KhronosSummary } from './rules.ts';

export interface TierValidation {
  tier: QualityTier;
  file: string;
  bytes: number;
  issues: Issue[];
  khronos: KhronosSummary | null;
  inspection: Inspection;
}

export function worstStatus(issues: Issue[]): 'passed' | 'passed-with-warnings' | 'failed' {
  if (issues.some((i) => i.severity === 'error')) return 'failed';
  if (issues.some((i) => i.severity === 'warning')) return 'passed-with-warnings';
  return 'passed';
}

async function readDocument(io: NodeIO, bytes: Uint8Array) {
  return io.readBinary(bytes);
}

export async function validateTier(
  env: EnvironmentDefinition,
  tier: QualityTier,
  ktxAvailable: boolean,
  root: string = REPO_ROOT,
): Promise<TierValidation> {
  const relative = `${assetPaths(env.id, env.version).optimizedDir}/${tier}.glb`;
  const bytes = new Uint8Array(await readFile(fromRepoPath(relative, root)));
  let khronos: KhronosSummary | null = null;
  try {
    khronos = await runKhronos(bytes);
  } catch {
    khronos = null;
  }
  const io = await createIO();
  const doc = await readDocument(io, bytes);
  const inspection = inspectDocument(doc);
  const budget = budgetsFor(env)[tier];
  const issues = evaluate({
    env,
    inspection,
    nodeNames: doc
      .getRoot()
      .listNodes()
      .map((n) => n.getName()),
    budgetChecks: checkBudgets(inspection, budget, bytes.byteLength),
    khronos,
    ktxAvailable,
  });
  return { tier, file: relative, bytes: bytes.byteLength, issues, khronos, inspection };
}
