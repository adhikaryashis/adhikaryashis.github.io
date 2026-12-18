import { describe, expect, it } from 'vitest';
import {
  findPlaceholders,
  isPlaceholder,
  renderBrandSummary,
} from '../../../automation/src/brand-check/brand-check.ts';

const CONFIG = `import { defineBrand } from './schema';

/** Placeholders in [BRACKETS] are intentionally unconfigured. */
export const brandConfig = defineBrand({
  identity: {
    name: '[COMPANY NAME]',
    descriptor: 'Interior architecture, design and execution.',
    manifesto: ['[OPENING]', 'A real sentence.', "[PROMISE]"],
    values: [
      { title: '[VALUE 1]', description: 'Configured.' },
      { title: 'Care', description: '[VALUE 2 — DESCRIPTION]' },
    ],
  },
  logo: { wordmark: '[COMPANY NAME]', src: null, alt: '[COMPANY NAME] — home' },
  // social: [{ url: '[IGNORED IN COMMENT]' }],
  credit: { name: 'Someone', url: 'https://example.com/a,b' },
});
`;

describe('isPlaceholder', () => {
  it('detects bracketed upper-case tokens anywhere in the value', () => {
    expect(isPlaceholder('[COMPANY NAME]')).toBe(true);
    expect(isPlaceholder('[COMPANY NAME] — home')).toBe(true);
    expect(isPlaceholder('[SERVICE AREA — TO BE CONFIRMED]')).toBe(true);
    expect(isPlaceholder('Interior design')).toBe(false);
    expect(isPlaceholder('[lowercase note]')).toBe(false);
  });
});

describe('findPlaceholders', () => {
  it('reports key paths, array indices and line numbers', () => {
    expect(findPlaceholders(CONFIG)).toEqual([
      { key: 'identity.name', value: '[COMPANY NAME]', line: 6 },
      { key: 'identity.manifesto[0]', value: '[OPENING]', line: 8 },
      { key: 'identity.manifesto[2]', value: '[PROMISE]', line: 8 },
      { key: 'identity.values[0].title', value: '[VALUE 1]', line: 10 },
      { key: 'identity.values[1].description', value: '[VALUE 2 — DESCRIPTION]', line: 11 },
      { key: 'logo.wordmark', value: '[COMPANY NAME]', line: 14 },
      { key: 'logo.alt', value: '[COMPANY NAME] — home', line: 14 },
    ]);
  });

  it('returns nothing for a fully configured brand', () => {
    expect(findPlaceholders("defineBrand({ identity: { name: 'Atelier' } })")).toEqual([]);
  });
});

describe('renderBrandSummary', () => {
  it('renders a Markdown table, escaping pipes', () => {
    const md = renderBrandSummary('brand.ts', [{ key: 'a.b', value: '[X | Y]', line: 3 }]);
    expect(md).toContain('| `a.b` | [X \\| Y] | 3 |');
    expect(md).toContain('1 brand value(s)');
  });

  it('says when nothing remains', () => {
    expect(renderBrandSummary('brand.ts', [])).toContain('No placeholders remain');
  });
});
