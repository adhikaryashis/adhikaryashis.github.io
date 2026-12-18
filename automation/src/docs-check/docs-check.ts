/**
 * Finds `npm run <script>` references in Markdown and reports the ones that do
 * not exist, so docs never point at commands that fail. Pure: no file access.
 */

export interface ScriptReference {
  /** Script name as written (e.g. `test:unit`); a trailing `*` names a family (`asset:*`). */
  script: string;
  /** Workspace named with -w / --workspace, or null for the root package. */
  workspace: string | null;
  /** 1-based line number in the Markdown file. */
  line: number;
}

// `npm run [-w <ws> | --workspace[=| ]<ws>] <name>`; also accepts the flag after the name.
const NPM_RUN_RE =
  /\bnpm\s+run\s+(?:(?:-w|--workspace)(?:=|\s+)(\S+)\s+)?([A-Za-z0-9][\w:.-]*\*?)(?:\s+(?:-w|--workspace)(?:=|\s+)([^\s`'"]+))?/g;

/** Every `npm run` reference in a Markdown document. */
export function findNpmRunReferences(markdown: string): ScriptReference[] {
  const refs: ScriptReference[] = [];
  const lines = markdown.split(/\r?\n/);
  lines.forEach((text, index) => {
    for (const match of text.matchAll(NPM_RUN_RE)) {
      const raw = match[2] ?? '';
      // Sentence punctuation is not part of a script name ("run `npm run lint`.").
      const script = raw.replace(/[.:,;]+$/, '');
      if (!script) continue;
      const workspace = (match[1] ?? match[3] ?? null)?.replace(/[`'".,;:]+$/, '') ?? null;
      refs.push({ script, workspace, line: index + 1 });
    }
  });
  return refs;
}

/** Exact match, or for `family:*` at least one script with that prefix. */
export function scriptExists(script: string, available: ReadonlySet<string>): boolean {
  if (!script.endsWith('*')) return available.has(script);
  const prefix = script.slice(0, -1);
  return [...available].some((name) => name.startsWith(prefix) && name !== prefix);
}

export interface MissingScript extends ScriptReference {
  file: string;
}

/**
 * References whose script is not defined. `scripts` maps a workspace name
 * (package name, or "." for the root) to its script names.
 */
export function findMissingScripts(
  file: string,
  refs: ScriptReference[],
  scripts: ReadonlyMap<string, ReadonlySet<string>>,
): MissingScript[] {
  const missing: MissingScript[] = [];
  for (const ref of refs) {
    const available = scripts.get(ref.workspace ?? '.');
    if (!available || !scriptExists(ref.script, available)) missing.push({ ...ref, file });
  }
  return missing;
}
