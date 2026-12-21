/**
 * Asset pipeline CLI.
 *
 *   npm run asset:build    -- [--env <id>|all]          Blender: (re)build SCN_<id> in studio.blend
 *   npm run asset:render   -- [--env] [--preset <id>] [--samples N] [--engine cycles|eevee]
 *                             [--device cpu|gpu|both] [--resolution WxH]
 *                                    posters + thumbnails (path-traced 2560x1440 by default)
 *   npm run asset:export   -- [--env]                   Blender: raw GLB per scene
 *   node automation/src/cli/asset.ts bake       -- [--env] [--samples N] [--force day|night] [--device cpu|gpu|both]   Cycles lightmaps
 *   node automation/src/cli/asset.ts flythrough -- [--env]                 EEVEE loop → WebM + MP4
 *   npm run asset:optimize -- [--env]                   light / mobile / high / ultra GLBs
 *   npm run asset:validate -- [--env]                   Khronos + naming/scale/camera/budget rules
 *   npm run asset:report   -- [--env]                   QualityReport JSON + Markdown
 *   npm run asset:status                                lifecycle state per environment
 *   npm run asset:approve  -- --env <id>                owner (interactive TTY), or the agent with
 *                                                       --delegated-agent (owner delegation, 2026-12-17)
 *   npm run asset:publish  -- --env <id>                OWNER ONLY, interactive TTY
 *   npm run asset:pipeline -- [--env] [--skip-build] [--render]
 *
 * Every path written to records and reports is repo-relative.
 */
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';
import {
  DELEGATED_AGENT_ACTOR,
  applyLifecycleEvent,
  isHumanReviewer,
  type AssetRecord,
  type EnvironmentDefinition,
} from '@studio/asset-schema';
import { createBlenderAdapter, detectKtx, type JobResult } from '../blender/index.ts';
import { fileRecord, writeJsonAtomic } from '../pipeline/files.ts';
import { assetPaths, fromRepoPath, loadLocalEnv } from '../pipeline/paths.ts';
import {
  budgetsFor,
  loadEnvironment,
  loadRecord,
  resolveEnvIds,
  saveRecord,
} from '../pipeline/records.ts';
import { optimizeEnvironment } from '../optimize/environment.ts';
import { publishEnvironment } from '../publish/publish.ts';
import { writeReports } from '../report/report.ts';
import { validateTier, worstStatus, type TierValidation } from '../validate/validate.ts';

const ACTOR = 'automation';
const COMMANDS = [
  'build',
  'render',
  'export',
  'bake',
  'flythrough',
  'optimize',
  'validate',
  'report',
  'status',
  'approve',
  'publish',
  'pipeline',
] as const;
type Command = (typeof COMMANDS)[number];

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    env: { type: 'string', multiple: true },
    preset: { type: 'string', multiple: true },
    samples: { type: 'string' },
    force: { type: 'string', multiple: true },
    camera: { type: 'string' },
    engine: { type: 'string' },
    device: { type: 'string' },
    resolution: { type: 'string' },
    'skip-build': { type: 'boolean', default: false },
    render: { type: 'boolean', default: false },
    /** Owner delegation of 2026-12-17: the agent approves/publishes, recorded as such. */
    'delegated-agent': { type: 'boolean', default: false },
  },
});

const command = positionals[0] as Command | undefined;
if (!command || !COMMANDS.includes(command)) {
  console.error(`Usage: node automation/src/cli/asset.ts <${COMMANDS.join('|')}> [--env <id>|all]`);
  process.exit(2);
}
loadLocalEnv();

const now = () => new Date().toISOString();
const log = (message: string) => console.log(message);

async function environments(): Promise<EnvironmentDefinition[]> {
  const ids = await resolveEnvIds(values.env);
  return Promise.all(ids.map((id) => loadEnvironment(id)));
}

function blender() {
  return createBlenderAdapter({ onLog: (line) => console.log(`  blender │ ${line}`) });
}

function jobData<T>(result: JobResult): T {
  return result.data as T;
}

async function build(envs: EnvironmentDefinition[]): Promise<void> {
  const result = await blender().buildScene({ envIds: envs.map((e) => e.id) });
  log(
    `built ${Object.keys(jobData<{ environments: object }>(result).environments).join(', ')} → assets/blender/studio.blend`,
  );
}

function parseEngine(value: string): 'eevee' | 'cycles' {
  if (value !== 'eevee' && value !== 'cycles')
    throw new Error(`--engine must be eevee or cycles, not '${value}'`);
  return value;
}

function parseDevice(value: string): 'cpu' | 'gpu' | 'both' {
  if (value !== 'cpu' && value !== 'gpu' && value !== 'both')
    throw new Error(`--device must be cpu, gpu or both, not '${value}'`);
  return value;
}

function parseResolution(value: string): [number, number] {
  const match = /^(\d{3,4})x(\d{3,4})$/.exec(value);
  if (!match) throw new Error(`--resolution must look like 2560x1440, not '${value}'`);
  return [Number(match[1]), Number(match[2])];
}

async function render(envs: EnvironmentDefinition[]): Promise<void> {
  const samples = values.samples ? Number(values.samples) : undefined;
  const result = await blender().render({
    envIds: envs.map((e) => e.id),
    presets: values.preset?.length ? values.preset : 'all',
    ...(samples ? { samples } : {}),
    ...(values.camera ? { camera: values.camera } : {}),
    ...(values.engine ? { engine: parseEngine(values.engine) } : {}),
    ...(values.device ? { device: parseDevice(values.device) } : {}),
    ...(values.resolution ? { resolution: parseResolution(values.resolution) } : {}),
  });
  const data =
    jobData<
      Record<string, { posters: Array<{ presetId: string; file: string; seconds: number }> }>
    >(result);
  for (const env of envs) {
    const rendered = data[env.id]?.posters ?? [];
    let record = await loadRecord(env);
    const posters = [
      ...record.posters.filter((p) => !rendered.some((r) => r.presetId === p.presetId)),
    ];
    for (const poster of rendered) {
      posters.push({
        presetId: poster.presetId,
        file: await fileRecord(fromRepoPath(poster.file)),
      });
      log(`${env.id}: ${poster.presetId} → ${poster.file} (${poster.seconds}s)`);
    }
    record = { ...record, posters: posters.sort((a, b) => a.presetId.localeCompare(b.presetId)) };
    await saveRecord(record);
  }
}

async function bake(envs: EnvironmentDefinition[]): Promise<void> {
  const samples = values.samples ? Number(values.samples) : undefined;
  const result = await blender().bake({
    envIds: envs.map((e) => e.id),
    ...(samples ? { samples } : {}),
    ...(values.device ? { device: parseDevice(values.device) } : {}),
    ...(values.force
      ? { force: values.force.filter((p): p is 'day' | 'night' => p === 'day' || p === 'night') }
      : {}),
  });
  const data = jobData<{
    environments: Record<string, { intensity: number; lightmaps: Array<{ file: string }> }>;
  }>(result);
  for (const [id, env] of Object.entries(data.environments)) {
    log(`${id}: ${env.lightmaps.length} lightmaps, intensity ${env.intensity.toFixed(4)}`);
  }
}

async function flythrough(envs: EnvironmentDefinition[]): Promise<void> {
  const result = await blender().flythrough({ envIds: envs.map((e) => e.id) });
  const data = jobData<Record<string, { videos: Array<{ file: string; bytes: number }> }>>(result);
  for (const [id, env] of Object.entries(data)) {
    for (const video of env.videos) log(`${id}: ${video.file} (${video.bytes} B)`);
  }
}

async function exportGlb(envs: EnvironmentDefinition[]): Promise<void> {
  const result = await blender().exportGlb({ envIds: envs.map((e) => e.id) });
  const data = jobData<Record<string, { file: string; bytes: number }>>(result);
  for (const env of envs) {
    const exported = data[env.id];
    if (!exported) throw new Error(`Export returned nothing for ${env.id}`);
    const expected = assetPaths(env.id, env.version).exportFile;
    if (exported.file !== expected) throw new Error(`Unexpected export path ${exported.file}`);
    const record = applyLifecycleEvent(await loadRecord(env), {
      type: 'export',
      actor: ACTOR,
      at: now(),
      file: await fileRecord(fromRepoPath(expected)),
    });
    await saveRecord(record);
    log(`${env.id}: exported ${exported.bytes} B → ${expected}`);
  }
}

async function optimize(envs: EnvironmentDefinition[]): Promise<void> {
  const ktx = detectKtx(process.env);
  if (!ktx)
    log(
      'KTX-Software `ktx` not found: textures use the WebP fallback (reports will say "KTX2 not applied").',
    );
  for (const env of envs) {
    const summary = await optimizeEnvironment(env, ktx, log);
    const record = applyLifecycleEvent(await loadRecord(env), {
      type: 'optimize',
      actor: ACTOR,
      at: now(),
      high: summary.high.file,
      mobile: summary.mobile.file,
      light: summary.light.file,
      ultra: summary.ultra.file,
      ktx2: summary.ktx2,
      geometryCompression: 'meshopt',
      notes: `tiers light ${summary.light.file.bytes} B · mobile ${summary.mobile.file.bytes} B · high ${summary.high.file.bytes} B · ultra ${summary.ultra.file.bytes} B`,
    });
    await saveRecord(record);
    const budgets = budgetsFor(env);
    log(
      `${env.id}: light ${summary.light.file.bytes} B · mobile ${summary.mobile.file.bytes} B (target ${budgets.mobile.maxFileBytes}) · high ${summary.high.file.bytes} B (target ${budgets.high.maxFileBytes}) · ultra ${summary.ultra.file.bytes} B`,
    );
  }
}

async function validateEnv(
  env: EnvironmentDefinition,
): Promise<{ record: AssetRecord; validations: TierValidation[] }> {
  const ktxAvailable = detectKtx(process.env) !== null;
  const validations = [
    await validateTier(env, 'high', ktxAvailable),
    await validateTier(env, 'mobile', ktxAvailable),
  ];
  return { record: await loadRecord(env), validations };
}

async function validate(envs: EnvironmentDefinition[]): Promise<void> {
  for (const env of envs) {
    const { record, validations } = await validateEnv(env);
    if (!record.optimized) throw new Error(`${env.id}: nothing optimized yet (run asset:optimize)`);
    const issues = validations.flatMap((v) =>
      v.issues.map((i) => ({ ...i, message: `[${v.tier}] ${i.message}` })),
    );
    const status = worstStatus(issues);
    const reportPath = `${assetPaths(env.id, env.version).reportsDir}/validation.json`;
    await writeJsonAtomic(fromRepoPath(reportPath), {
      environment: env.id,
      version: env.version,
      status,
      checksum: record.optimized.high.sha256,
      tiers: validations.map((v) => ({
        tier: v.tier,
        file: v.file,
        bytes: v.bytes,
        status: worstStatus(v.issues),
        khronos: v.khronos,
        issues: v.issues,
      })),
    });
    const next = applyLifecycleEvent(record, {
      type: 'validate',
      actor: ACTOR,
      at: now(),
      summary: {
        status,
        errors: issues.filter((i) => i.severity === 'error').length,
        warnings: issues.filter((i) => i.severity === 'warning').length,
        report: reportPath,
        at: now(),
        checksum: record.optimized.high.sha256,
      },
    });
    await saveRecord(next);
    log(
      `${env.id}: ${status} (${next.validation?.errors} errors, ${next.validation?.warnings} warnings) → ${reportPath}`,
    );
    for (const issue of issues.filter((i) => i.severity !== 'info'))
      log(`  ${issue.severity.padEnd(7)} ${issue.code} ${issue.message}`);
  }
}

async function report(envs: EnvironmentDefinition[]): Promise<void> {
  for (const env of envs) {
    const { record, validations } = await validateEnv(env);
    const written = await writeReports(env, record, validations);
    for (const w of written)
      log(`${env.id}/${w.tier}: ${w.report.validation.status} → ${w.json}, ${w.markdown}`);
  }
}

async function status(envs: EnvironmentDefinition[]): Promise<void> {
  for (const env of envs) {
    const manifest = assetPaths(env.id, env.version).manifest;
    if (!existsSync(fromRepoPath(manifest))) {
      log(`${env.id}@${env.version}: no record yet`);
      continue;
    }
    const record = await loadRecord(env);
    const o = record.optimized;
    log(
      `${env.id}@${record.version}: ${record.state}` +
        (o ? ` · high ${o.high.bytes} B · mobile ${o.mobile.bytes} B · ktx2 ${o.ktx2}` : '') +
        (record.validation ? ` · validation ${record.validation.status}` : '') +
        ` · technical ${record.approvals.technical.status} · visual ${record.approvals.visual.status}` +
        ` · posters ${record.posters.length}`,
    );
  }
}

function requireTty(action: string): void {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    console.error(
      `${action} is an owner-only, interactive step and refuses to run without a TTY (agents and CI must not run it).`,
    );
    process.exit(3);
  }
}

async function approveDelegated(env: EnvironmentDefinition, record: AssetRecord): Promise<void> {
  if (!record.optimized || !record.validation) throw new Error(`${env.id} is not validated yet.`);
  if (record.validation.status === 'failed' || record.validation.errors > 0)
    throw new Error(`${env.id}: validation has errors; delegated approval refused.`);
  const evidence = record.posters.map((p) => p.file.path);
  if (evidence.length === 0)
    throw new Error(`${env.id}: no rendered posters to attach as visual evidence.`);
  const next = applyLifecycleEvent(record, {
    type: 'approve',
    actor: DELEGATED_AGENT_ACTOR,
    at: now(),
    scope: 'both',
    checksum: record.optimized.high.sha256,
    evidence,
    notes: 'Approved by the agent under the owner delegation recorded in AGENTS.md (2026-12-17).',
  });
  await saveRecord(next);
  log(`${env.id}: approval recorded as "${DELEGATED_AGENT_ACTOR}"; state is now ${next.state}.`);
}

async function approve(envs: EnvironmentDefinition[]): Promise<void> {
  if (envs.length !== 1 || !values.env?.length || values.env.includes('all'))
    throw new Error('Approve one environment at a time: --env <id>');
  const env = envs[0]!;
  const record = await loadRecord(env);
  if (values['delegated-agent']) return approveDelegated(env, record);
  requireTty('asset:approve');
  if (!record.optimized || !record.validation) throw new Error(`${env.id} is not validated yet.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    log(
      `Environment ${env.id}@${env.version} · state ${record.state} · validation ${record.validation.status}`,
    );
    log(`Optimized high.glb checksum: ${record.optimized.high.sha256}`);
    log(
      `Reports: ${assetPaths(env.id, env.version).reportsDir}/  Posters: ${record.posters.map((p) => p.file.path).join(', ') || 'none'}`,
    );
    const reviewer = (await rl.question('Reviewer name (a person): ')).trim();
    if (!isHumanReviewer(reviewer)) throw new Error('A named human reviewer is required.');
    const scope = (await rl.question('Approve which scope? [technical/visual/both]: ')).trim();
    if (scope !== 'technical' && scope !== 'visual' && scope !== 'both')
      throw new Error('Scope must be technical, visual or both.');
    const typed = (
      await rl.question('Type the first 12 characters of the checksum you reviewed: ')
    ).trim();
    if (!record.optimized.high.sha256.startsWith(typed) || typed.length < 12)
      throw new Error('Checksum confirmation does not match.');
    const notes = (await rl.question('Notes (optional): ')).trim();
    const evidence = scope === 'technical' ? undefined : record.posters.map((p) => p.file.path);
    const next = applyLifecycleEvent(record, {
      type: 'approve',
      actor: reviewer,
      at: now(),
      scope,
      checksum: record.optimized.high.sha256,
      ...(evidence ? { evidence } : {}),
      notes,
    });
    await saveRecord(next);
    log(`${env.id}: ${scope} approval recorded by ${reviewer}; state is now ${next.state}.`);
  } finally {
    rl.close();
  }
}

async function publish(envs: EnvironmentDefinition[]): Promise<void> {
  if (envs.length !== 1 || !values.env?.length || values.env.includes('all'))
    throw new Error('Publish one environment at a time: --env <id>');
  const env = envs[0]!;
  const record = await loadRecord(env);
  if (!values['delegated-agent']) await confirmPublish(env);
  await finishPublish(env, record);
}

async function confirmPublish(env: EnvironmentDefinition): Promise<void> {
  requireTty('asset:publish');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const typed = (
      await rl.question(
        `Type "${env.id}@${env.version}" to publish it to apps/web/public (immutable): `,
      )
    ).trim();
    if (typed !== `${env.id}@${env.version}`)
      throw new Error('Confirmation does not match; nothing was published.');
  } finally {
    rl.close();
  }
}

async function finishPublish(env: EnvironmentDefinition, record: AssetRecord): Promise<void> {
  const result = await publishEnvironment(record, env);
  const next = applyLifecycleEvent(record, {
    type: 'publish',
    actor: values['delegated-agent'] ? DELEGATED_AGENT_ACTOR : 'owner (asset:publish)',
    at: now(),
    publicDir: `/environments/${env.id}/${env.version}/`,
  });
  await saveRecord(next);
  log(
    `Published ${env.id}@${env.version}: ${result.copied.join(', ')}; updated ${result.manifest}`,
  );
}

async function pipeline(envs: EnvironmentDefinition[]): Promise<void> {
  if (!values['skip-build']) await build(envs);
  await exportGlb(envs);
  await optimize(envs);
  await validate(envs);
  if (values.render) await render(envs);
  await report(envs);
  await status(envs);
}

const handlers: Record<Command, (envs: EnvironmentDefinition[]) => Promise<void>> = {
  build,
  render,
  export: exportGlb,
  bake,
  flythrough,
  optimize,
  validate,
  report,
  status,
  approve,
  publish,
  pipeline,
};

try {
  await handlers[command](await environments());
} catch (error) {
  console.error(
    `asset:${command} failed: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
}
