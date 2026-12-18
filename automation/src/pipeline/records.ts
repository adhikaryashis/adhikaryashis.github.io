/** Asset records (assets/manifests/<id>.asset.json) and environment definitions. */
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_ENVIRONMENT_BUDGETS,
  DEFAULT_HERO_BUDGETS,
  assetRecordSchema,
  createAssetRecord,
  environmentDefinitionSchema,
  type AssetBudgets,
  type AssetRecord,
  type EnvironmentDefinition,
} from '@studio/asset-schema';
import { readJson, writeJsonAtomic } from './files.ts';
import { REPO_ROOT, assetPaths, fromRepoPath } from './paths.ts';

export async function listEnvironmentIds(root: string = REPO_ROOT): Promise<string[]> {
  const dir = path.join(root, 'assets', 'environments');
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isDirectory() && existsSync(path.join(dir, e.name, 'environment.json')))
    .map((e) => e.name)
    .sort();
}

/** Resolves `--env` values ("all" or ids) against the environments on disk. */
export async function resolveEnvIds(
  requested: string[] | undefined,
  root: string = REPO_ROOT,
): Promise<string[]> {
  const known = await listEnvironmentIds(root);
  if (!requested || requested.length === 0 || requested.includes('all')) return known;
  for (const id of requested)
    if (!known.includes(id))
      throw new Error(`Unknown environment "${id}" (known: ${known.join(', ')})`);
  return requested;
}

export async function loadEnvironment(
  id: string,
  root: string = REPO_ROOT,
): Promise<EnvironmentDefinition> {
  return environmentDefinitionSchema.parse(
    await readJson(fromRepoPath(`assets/environments/${id}/environment.json`, root)),
  );
}

export function budgetsFor(env: Pick<EnvironmentDefinition, 'kind' | 'budgets'>): AssetBudgets {
  return env.budgets ?? (env.kind === 'hero' ? DEFAULT_HERO_BUDGETS : DEFAULT_ENVIRONMENT_BUDGETS);
}

export async function loadRecord(
  env: EnvironmentDefinition,
  root: string = REPO_ROOT,
): Promise<AssetRecord> {
  const paths = assetPaths(env.id, env.version);
  const file = fromRepoPath(paths.manifest, root);
  if (existsSync(file)) {
    const record = assetRecordSchema.parse(await readJson(file));
    if (record.version === env.version) return record;
    if (record.state !== 'published') {
      throw new Error(
        `${paths.manifest} tracks version ${record.version}, but environment.json is ${env.version}. Resolve the version first.`,
      );
    }
  }
  return createAssetRecord({
    assetId: env.id,
    version: env.version,
    kind: env.kind,
    blendFile: paths.blendFile,
    scene: env.blender.scene,
    definition: paths.definition,
  });
}

export async function saveRecord(record: AssetRecord, root: string = REPO_ROOT): Promise<string> {
  const relative = assetPaths(record.assetId, record.version).manifest;
  await writeJsonAtomic(fromRepoPath(relative, root), assetRecordSchema.parse(record));
  return relative;
}
