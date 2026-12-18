import { createHash } from 'node:crypto';

const EXECUTABLE_TYPES = new Set(['', 'text/javascript', 'application/javascript', 'module']);
const SCRIPT_RE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const TYPE_RE = /\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
const SRC_RE = /\bsrc\s*=/i;

/** SHA-256 CSP source expressions for every inline, executable <script> in the document. */
export function collectInlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  for (const match of html.matchAll(SCRIPT_RE)) {
    const attributes = match[1] ?? '';
    const body = match[2] ?? '';
    if (SRC_RE.test(attributes)) continue;
    const typeMatch = TYPE_RE.exec(attributes);
    const type = (typeMatch?.[1] ?? typeMatch?.[2] ?? typeMatch?.[3] ?? '').trim().toLowerCase();
    if (!EXECUTABLE_TYPES.has(type)) continue; // e.g. application/ld+json is data, not script
    const digest = createHash('sha256').update(body, 'utf8').digest('base64');
    hashes.add(`'sha256-${digest}'`);
  }
  return [...hashes].sort();
}

export interface CspOptions {
  scriptHashes: string[];
}

/**
 * Builds the policy. Notes:
 * - 'wasm-unsafe-eval' is required to compile the self-hosted Draco/Basis WASM decoders.
 * - worker-src blob: is required because three.js decoders spawn workers from Blob URLs.
 * - style-src 'unsafe-inline' is required for animation libraries that write inline styles.
 * - frame-ancestors / HSTS cannot be delivered via <meta> (GitHub Pages limitation; documented).
 */
export function buildCsp({ scriptHashes }: CspOptions): string {
  const directives: Array<[string, string[]]> = [
    ['default-src', ["'self'"]],
    ['script-src', ["'self'", "'wasm-unsafe-eval'", ...scriptHashes]],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'data:', 'blob:']],
    ['font-src', ["'self'"]],
    ['connect-src', ["'self'", 'data:', 'blob:']],
    ['media-src', ["'self'"]],
    ['worker-src', ["'self'", 'blob:']],
    ['manifest-src', ["'self'"]],
    ['frame-src', ["'none'"]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
  ];
  return directives.map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');
}

const EXISTING_CSP_RE = /<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*>\s*/gi;

/** Inserts the CSP as the first element of <head> (replacing any previous injection). */
export function injectCspMeta(html: string, csp: string): string {
  const cleaned = html.replace(EXISTING_CSP_RE, '');
  const meta = `<meta http-equiv="Content-Security-Policy" content="${csp.replace(/"/g, '&quot;')}">`;
  const headMatch = /<head\b[^>]*>/i.exec(cleaned);
  if (!headMatch) throw new Error('Cannot inject CSP: document has no <head>');
  const insertAt = headMatch.index + headMatch[0].length;
  return `${cleaned.slice(0, insertAt)}${meta}${cleaned.slice(insertAt)}`;
}
