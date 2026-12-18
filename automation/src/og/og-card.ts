/**
 * Open Graph share cards (1200 × 630), rendered as SVG with every glyph
 * converted to vector paths (opentype.js + the site's own OFL fonts), so the
 * output is identical on every machine — no system fonts involved.
 *
 * Pure: takes parsed fonts and page facts, returns SVG text. File access and
 * rasterisation live in build-og.ts.
 */

export interface GlyphFont {
  getPath(
    text: string,
    x: number,
    y: number,
    fontSize: number,
  ): { toPathData(decimals?: number): string };
  getAdvanceWidth(text: string, fontSize: number): number;
}

export interface CardFonts {
  sans: GlyphFont;
  mono: GlyphFont;
  serifItalic: GlyphFont;
}

export interface CardColors {
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  secondary: string;
}

export interface CardInput {
  /** Route path without base path, e.g. "/projects/courtyard-residence/". */
  path: string;
  title: string;
  description: string;
  /** Brand name, or null while it is still a placeholder (nothing is invented). */
  brandName: string | null;
  descriptor: string;
}

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;

const SECTION_EYEBROWS: Readonly<Record<string, [index: string, detail: string]>> = {
  about: ['About the studio', 'About'],
  services: ['Services', 'Service'],
  projects: ['Sample concept studies', 'Concept study'],
  gallery: ['3D gallery', '3D environment'],
  studio: ['Custom Studio', 'Custom Studio'],
  materials: ['Materials', 'Material'],
  contact: ['Start a project', 'Contact'],
  privacy: ['Privacy', 'Privacy'],
};

/** Route path → file slug under /og/ ("/" → "index"). Mirrors ogImagePath() in the web app. */
export function cardSlug(path: string): string {
  const slug = path.replace(/^\/+|\/+$/g, '');
  return slug || 'index';
}

export function cardEyebrow(path: string): string {
  const segments = path.split('/').filter(Boolean);
  const [section, detail] = segments;
  if (!section) return 'Studio';
  const known = SECTION_EYEBROWS[section];
  if (known) return detail ? known[1] : known[0];
  return section.replace(/-/g, ' ');
}

/** Sample work is always labelled as sample work (AGENTS.md §2.5). */
export function isSampleRoute(path: string): boolean {
  const segments = path.split('/').filter(Boolean);
  return (segments[0] === 'projects' || segments[0] === 'gallery') && segments.length >= 1;
}

/** Greedy word wrap by measured advance width; the last line gets an ellipsis if text remains. */
export function wrapText(
  font: GlyphFont,
  text: string,
  size: number,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let index = 0;
  for (; index < words.length; index += 1) {
    const word = words[index] ?? '';
    const candidate = current ? `${current} ${word}` : word;
    if (font.getAdvanceWidth(candidate, size) <= maxWidth || !current) {
      current = candidate;
      continue;
    }
    lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && current) {
    lines.push(current);
    current = '';
    index = words.length;
  }
  if (index < words.length && lines.length) {
    let last = lines[lines.length - 1] ?? '';
    while (last && font.getAdvanceWidth(`${last}…`, size) > maxWidth)
      last = last.replace(/\s*\S+$/, '');
    lines[lines.length - 1] = `${last.replace(/[,.;:—–-]$/, '')}…`;
  }
  return lines;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Tracked (letter-spaced) uppercase mono text as one path. */
function trackedPath(
  font: GlyphFont,
  text: string,
  x: number,
  y: number,
  size: number,
  tracking: number,
): string {
  let cursor = x;
  const parts: string[] = [];
  for (const char of text.toUpperCase()) {
    if (char !== ' ') parts.push(font.getPath(char, cursor, y, size).toPathData(2));
    cursor += font.getAdvanceWidth(char, size) + tracking;
  }
  return parts.join(' ');
}

function trackedWidth(font: GlyphFont, text: string, size: number, tracking: number): number {
  let width = 0;
  for (const char of text.toUpperCase()) width += font.getAdvanceWidth(char, size) + tracking;
  return width - tracking;
}

/** Receding colonnade of nested apertures — the site's portal motif, varied per page. */
function portalDrawing(path: string, colors: CardColors): string {
  const seed = hash(path);
  const count = 4 + (seed % 4);
  const arched = (seed >> 3) % 2 === 0;
  const vx = 968;
  const vy = 352;
  const floor = 570;
  const scaleStep = 0.74 + ((seed >> 5) % 5) * 0.02;
  const point = (x: number, y: number, s: number): [number, number] => [
    vx + (x - vx) * s,
    vy + (y - vy) * s,
  ];
  const outer = { x0: vx - 196, x1: vx + 196, top: 92 };
  const inner = { x0: vx - 112, x1: vx + 112, top: 214 };
  const out: string[] = [];

  // Floor joints converging on the vanishing point.
  for (const x of [outer.x0, inner.x0, vx, inner.x1, outer.x1]) {
    out.push(
      `<line x1="${x}" y1="${floor}" x2="${vx}" y2="${vy}" stroke="${colors.line}" stroke-width="1"/>`,
    );
  }

  for (let i = count - 1; i >= 0; i -= 1) {
    const s = scaleStep ** i;
    const opacity = (0.95 - i * 0.11).toFixed(2);
    const [ox0, oy0] = point(outer.x0, outer.top, s);
    const [ox1, oy1] = point(outer.x1, floor, s);
    const [ix0, iy0] = point(inner.x0, inner.top, s);
    const [ix1, iy1] = point(inner.x1, floor, s);
    const radius = (ix1 - ix0) / 2;
    const aperture = arched
      ? `M${ix0.toFixed(1)} ${iy1.toFixed(1)} V${(iy0 + radius).toFixed(1)} A${radius.toFixed(1)} ${radius.toFixed(1)} 0 0 1 ${ix1.toFixed(1)} ${(iy0 + radius).toFixed(1)} V${iy1.toFixed(1)} Z`
      : `M${ix0.toFixed(1)} ${iy1.toFixed(1)} V${iy0.toFixed(1)} H${ix1.toFixed(1)} V${iy1.toFixed(1)} Z`;
    const frame = `M${ox0.toFixed(1)} ${oy1.toFixed(1)} V${oy0.toFixed(1)} H${ox1.toFixed(1)} V${oy1.toFixed(1)} Z`;
    // Solid wall with the aperture cut out (even-odd), lit faintly with depth.
    out.push(
      `<path d="${frame} ${aperture}" fill="${colors.surface}" fill-rule="evenodd" stroke="${colors.ink}" stroke-opacity="${opacity}" stroke-width="${(1.6 * s + 0.4).toFixed(2)}"/>`,
    );
    if (i === count - 1) {
      out.unshift(`<path d="${aperture}" fill="url(#light)"/>`);
    }
  }

  // Scale bar (architectural annotation).
  const barY = 590;
  out.push(
    `<line x1="${outer.x0}" y1="${barY}" x2="${outer.x1}" y2="${barY}" stroke="${colors.muted}" stroke-width="1"/>`,
  );
  for (let k = 0; k <= 4; k += 1) {
    const x = outer.x0 + ((outer.x1 - outer.x0) * k) / 4;
    out.push(
      `<line x1="${x}" y1="${barY - 6}" x2="${x}" y2="${barY + 6}" stroke="${colors.muted}" stroke-width="1"/>`,
    );
  }
  return out.join('');
}

export function renderCardSvg(input: CardInput, fonts: CardFonts, colors: CardColors): string {
  const left = 72;
  const textWidth = 640;
  const eyebrow = cardEyebrow(input.path);
  const sample = isSampleRoute(input.path);

  const titleSize = input.title.length > 48 ? 54 : 64;
  const titleLines = wrapText(fonts.sans, input.title, titleSize, textWidth, 3);
  const titleLead = titleSize * 1.1;
  const titleTop = 206;
  const descSize = 25;
  const descTop = titleTop + titleLines.length * titleLead + 34;
  const descLines = wrapText(
    fonts.sans,
    input.description,
    descSize,
    textWidth - 20,
    titleLines.length > 2 ? 2 : 3,
  );

  const paths: string[] = [];
  paths.push(
    `<path d="${trackedPath(fonts.mono, eyebrow, left, 132, 17, 3.2)}" fill="${colors.accent}"/>`,
  );
  titleLines.forEach((line, i) => {
    paths.push(
      `<path d="${fonts.sans.getPath(line, left - 3, titleTop + i * titleLead, titleSize).toPathData(2)}" fill="${colors.ink}"/>`,
    );
  });
  descLines.forEach((line, i) => {
    paths.push(
      `<path d="${fonts.sans.getPath(line, left, descTop + i * descSize * 1.42, descSize).toPathData(2)}" fill="${colors.muted}"/>`,
    );
  });

  // Footer: brand (only when configured) or the descriptor in the editorial serif.
  const footerY = 566;
  // Descriptor's first clause only (the full line is often the page description).
  const footer = input.brandName ?? input.descriptor.split(/\s[—–]\s/)[0] ?? input.descriptor;
  const footerSize = input.brandName ? 30 : 26;
  const footerLine =
    wrapText(fonts.serifItalic, footer, footerSize, textWidth - (sample ? 210 : 0), 1)[0] ?? '';
  paths.push(
    `<path d="${fonts.serifItalic.getPath(footerLine, left, footerY, footerSize).toPathData(2)}" fill="${colors.ink}"/>`,
  );

  let badge = '';
  if (sample) {
    const label = 'Sample concept';
    const width = trackedWidth(fonts.mono, label, 14, 2.2) + 28;
    const x = left + textWidth - width;
    badge = `<rect x="${x.toFixed(1)}" y="${footerY - 26}" width="${width.toFixed(1)}" height="34" fill="none" stroke="${colors.accent}" stroke-width="1.2"/><path d="${trackedPath(fonts.mono, label, x + 14, footerY - 4, 14, 2.2)}" fill="${colors.accent}"/>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}">
<defs><linearGradient id="light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colors.accent}" stop-opacity="0.55"/><stop offset="1" stop-color="${colors.accent}" stop-opacity="0.12"/></linearGradient></defs>
<rect width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${colors.surface}"/>
<rect x="24" y="24" width="${CARD_WIDTH - 48}" height="${CARD_HEIGHT - 48}" fill="none" stroke="${colors.line}" stroke-width="1"/>
<line x1="${left}" y1="${footerY - 52}" x2="${left + textWidth}" y2="${footerY - 52}" stroke="${colors.line}" stroke-width="1"/>
<rect x="${left}" y="88" width="28" height="3" fill="${colors.accent}"/>
${portalDrawing(input.path, colors)}
${paths.join('\n')}
${badge}
</svg>`;
}

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X'))
      return String.fromCodePoint(parseInt(entity.slice(2), 16));
    if (entity.startsWith('#')) return String.fromCodePoint(parseInt(entity.slice(1), 10));
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Reads og:title and the description from an exported page. */
export function pageFacts(html: string): { title: string; description: string } | null {
  const meta = (attr: string, value: string): string | undefined => {
    const pattern = new RegExp(
      `<meta\\s+(?:[^>]*?\\s)?${attr}="${value}"\\s+content="([^"]*)"`,
      'i',
    );
    const alt = new RegExp(`<meta\\s+content="([^"]*)"\\s+(?:[^>]*?\\s)?${attr}="${value}"`, 'i');
    return pattern.exec(html)?.[1] ?? alt.exec(html)?.[1];
  };
  const title = meta('property', 'og:title') ?? /<title>([^<]*)<\/title>/i.exec(html)?.[1];
  const description = meta('name', 'description') ?? meta('property', 'og:description') ?? '';
  if (!title) return null;
  return { title: decodeEntities(title), description: decodeEntities(description) };
}
