/**
 * `npm run docs:check` — fails when any Markdown file names an `npm run <script>`
 * that does not exist in the root package.json (or in the named workspace).
 *
 *   node automation/src/docs-check/run.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, toRepoPath } from '../pipeline/paths.ts';
import { findMissingScripts, findNpmRunReferences, type MissingScript } from './docs-check.ts';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'coverage',
  'playwright-report',
  'test-results',
  'blob-report',
  '.lighthouseci',
  '.playwright-mcp',
  '.ruff_cache',
  '.venv',
  '.work',
  '.pytest_cache',
]);

function* markdownFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || /^out(-|$)/.test(entry.name)) continue;
      yield* markdownFiles(path.join(dir, entry.name));
    } else if (entry.name.endsWith('.md')) {
      yield path.join(dir, entry.name);
    }
  }
}

interface PackageJson {
  name?: string;
  workspaces?: string[];
  scripts?: Record<string, string>;
}

function readPackage(file: string): PackageJson {
  return JSON.parse(readFileSync(file, 'utf8')) as PackageJson;
}

/** Root scripts under ".", plus each workspace's scripts under its package name and path. */
function collectScripts(): Map<string, Set<string>> {
  const root = readPackage(path.join(REPO_ROOT, 'package.json'));
  const scripts = new Map<string, Set<string>>([['.', new Set(Object.keys(root.scripts ?? {}))]]);
  for (const pattern of root.workspaces ?? []) {
    const dirs = pattern.endsWith('/*')
      ? readdirSync(path.join(REPO_ROOT, pattern.slice(0, -2)), { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => `${pattern.slice(0, -2)}/${d.name}`)
      : [pattern];
    for (const dir of dirs) {
      let pkg: PackageJson;
      try {
        pkg = readPackage(path.join(REPO_ROOT, dir, 'package.json'));
      } catch {
        continue;
      }
      const names = new Set(Object.keys(pkg.scripts ?? {}));
      scripts.set(dir, names);
      if (pkg.name) scripts.set(pkg.name, names);
    }
  }
  return scripts;
}

const scripts = collectScripts();
const missing: MissingScript[] = [];
let files = 0;
let references = 0;
for (const file of markdownFiles(REPO_ROOT)) {
  const refs = findNpmRunReferences(readFileSync(file, 'utf8'));
  files += 1;
  references += refs.length;
  missing.push(...findMissingScripts(toRepoPath(file), refs, scripts));
}

if (missing.length > 0) {
  console.error(`✖ ${missing.length} Markdown reference(s) to npm scripts that do not exist:`);
  for (const m of missing) {
    const where = m.workspace ? ` (workspace ${m.workspace})` : '';
    console.error(`  ${m.file}:${m.line}  npm run ${m.script}${where}`);
  }
  process.exit(1);
}
console.log(
  `✔ docs:check — ${references} npm script reference(s) in ${files} Markdown file(s) all exist`,
);
