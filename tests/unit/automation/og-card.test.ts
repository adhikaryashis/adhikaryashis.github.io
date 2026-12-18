import { describe, expect, it } from 'vitest';
import {
  cardEyebrow,
  cardSlug,
  decodeEntities,
  isSampleRoute,
  pageFacts,
  renderCardSvg,
  wrapText,
  type GlyphFont,
} from '../../../automation/src/og/og-card.ts';
import { ogImagePath } from '@/lib/seo';

/** Monospace stand-in: every character is 0.5 em wide. */
const font: GlyphFont = {
  getAdvanceWidth: (text, size) => text.length * size * 0.5,
  getPath: (text, x, y) => ({ toPathData: () => `M${x} ${y}h${text.length}` }),
};

describe('OG card paths', () => {
  it.each(['/', '/about/', '/projects/courtyard-residence/', '/gallery/living-pavilion'])(
    '%s matches the URL the page metadata points at',
    (route) => {
      expect(`/og/${cardSlug(route)}.jpg`).toBe(ogImagePath(route));
    },
  );
});

describe('OG card content', () => {
  it('labels sample work as sample work', () => {
    expect(isSampleRoute('/projects/courtyard-residence/')).toBe(true);
    expect(isSampleRoute('/gallery/living-pavilion/')).toBe(true);
    expect(isSampleRoute('/services/space-planning/')).toBe(false);
    const svg = renderCardSvg(
      {
        path: '/projects/a/',
        title: 'A',
        description: 'B',
        brandName: null,
        descriptor: 'Interior design — built with care',
      },
      { sans: font, mono: font, serifItalic: font },
      {
        surface: '#fff',
        ink: '#000',
        muted: '#333',
        line: '#ccc',
        accent: '#863',
        secondary: '#345',
      },
    );
    expect(svg).toContain('stroke="#863"');
    expect(svg.startsWith('<svg')).toBe(true);
  });

  it('names sections and detail pages', () => {
    expect(cardEyebrow('/services/')).toBe('Services');
    expect(cardEyebrow('/services/space-planning/')).toBe('Service');
    expect(cardEyebrow('/gallery/living-pavilion/')).toBe('3D environment');
  });

  it('wraps by measured width and ellipsises overflow', () => {
    const lines = wrapText(font, 'one two three four five six seven eight', 10, 60, 2);
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(font.getAdvanceWidth(line, 10)).toBeLessThanOrEqual(60);
    expect(lines[1]?.endsWith('…')).toBe(true);
    expect(wrapText(font, 'short', 10, 60, 2)).toEqual(['short']);
  });

  it('reads the page title and description from exported HTML', () => {
    const html =
      '<head><title>X — Y</title><meta name="description" content="Rooms &amp; light"/><meta property="og:title" content="Living &#x27;Pavilion&#x27;"/></head>';
    expect(pageFacts(html)).toEqual({ title: "Living 'Pavilion'", description: 'Rooms & light' });
    expect(decodeEntities('&lt;b&gt; &#8212;')).toBe('<b> —');
  });
});
