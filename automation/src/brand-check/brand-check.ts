/**
 * Lists the brand values that are still `[PLACEHOLDER]`s. Works on the source
 * text of the brand config (no import), so it runs with plain Node type stripping
 * and reports exact key paths and line numbers. Pure: no file access.
 */

export interface Placeholder {
  /** Key path inside the config object, e.g. `identity.values[0].title`. */
  key: string;
  value: string;
  line: number;
}

/** A string is unconfigured when it contains a `[UPPER CASE …]` placeholder token. */
export function isPlaceholder(value: string): boolean {
  return /\[[A-Z][A-Z0-9 &'’—–\-/.]*\]/.test(value);
}

interface Frame {
  type: 'object' | 'array';
  /** Path of this container, e.g. `identity.values[0]`. */
  path: string;
  /** Object: key whose value is being read. Array: index of the current element. */
  key: string | null;
  index: number;
}

const leafPath = (frame: Frame | undefined): string => {
  if (!frame) return '';
  if (frame.type === 'array') return `${frame.path}[${frame.index}]`;
  return frame.path ? `${frame.path}.${frame.key ?? ''}` : (frame.key ?? '');
};

/**
 * Scans the first object literal passed to `defineBrand(…)` (or the first object
 * literal in the file) with a small tokenizer: strings, comments, keys, nesting.
 */
export function findPlaceholders(source: string): Placeholder[] {
  const found: Placeholder[] = [];
  const anchor = source.indexOf('defineBrand(');
  let i = source.indexOf('{', anchor === -1 ? 0 : anchor);
  if (i === -1) return found;

  const lineAt = (pos: number) => source.slice(0, pos).split('\n').length;
  const stack: Frame[] = [];

  while (i < source.length) {
    const char = source[i] ?? '';
    const next = source[i + 1] ?? '';
    const top = stack.at(-1);

    if (char === '/' && next === '/') {
      const end = source.indexOf('\n', i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 2;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      const start = i;
      let value = '';
      i += 1;
      while (i < source.length && source[i] !== char) {
        if (source[i] === '\\') {
          value += source[i + 1] ?? '';
          i += 2;
        } else {
          value += source[i];
          i += 1;
        }
      }
      i += 1;
      if (top?.type === 'object' && top.key === null) {
        top.key = value; // quoted key
      } else if (isPlaceholder(value)) {
        found.push({ key: leafPath(top) || '(root)', value, line: lineAt(start) });
      }
      continue;
    }
    if (/[A-Za-z_$]/.test(char)) {
      let ident = '';
      while (i < source.length && /[\w$]/.test(source[i] ?? '')) {
        ident += source[i];
        i += 1;
      }
      if (top?.type === 'object' && top.key === null) top.key = ident;
      continue;
    }
    if (char === '{' || char === '[') {
      stack.push({
        type: char === '{' ? 'object' : 'array',
        path: leafPath(top),
        key: null,
        index: 0,
      });
    } else if (char === '}' || char === ']') {
      stack.pop();
      if (stack.length === 0) break;
    } else if (char === ',' && top) {
      if (top.type === 'object') top.key = null;
      else top.index += 1;
    }
    i += 1;
  }
  return found;
}

/** Markdown for $GITHUB_STEP_SUMMARY. */
export function renderBrandSummary(file: string, placeholders: Placeholder[]): string {
  if (placeholders.length === 0) {
    return `### Brand check\n\nNo placeholders remain in \`${file}\`.\n`;
  }
  const rows = placeholders
    .map((p) => `| \`${p.key}\` | ${p.value.replace(/\|/g, '\\|')} | ${p.line} |`)
    .join('\n');
  return [
    '### Brand check',
    '',
    `${placeholders.length} brand value(s) in \`${file}\` are still placeholders. They show on the site as written until the owner supplies them.`,
    '',
    '| Key | Placeholder | Line |',
    '|---|---|---|',
    rows,
    '',
  ].join('\n');
}
