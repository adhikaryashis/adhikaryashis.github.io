import { z } from 'zod';

/**
 * Brand configuration contract. Every brand-dependent component reads the
 * validated object exported from `src/brand/index.ts` — never a literal.
 *
 * Unconfigured values are explicit bracketed placeholders, e.g. "[COMPANY NAME]".
 * Optional business facts (address, registration) are `null` until supplied and
 * are then simply omitted from pages and structured data — never invented.
 */

const PLACEHOLDER_RE = /^\[[^\]]+\]$/;

/** True when a value is an unconfigured "[PLACEHOLDER]". */
export function isPlaceholder(value: string | null | undefined): boolean {
  return value == null || PLACEHOLDER_RE.test(value.trim());
}

const text = z.string().trim().min(1);
const httpsUrl = z
  .string()
  .trim()
  .refine(
    (v) => isPlaceholder(v) || /^https:\/\/[^\s]+$/.test(v),
    'Must be an https:// URL or a [PLACEHOLDER]',
  );
const emailOrPlaceholder = z
  .string()
  .trim()
  .refine(
    (v) => isPlaceholder(v) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    'Must be an email address or a [PLACEHOLDER]',
  );
const phoneOrPlaceholder = z
  .string()
  .trim()
  .refine(
    (v) => isPlaceholder(v) || /^\+?[0-9 ()-]{6,}$/.test(v),
    'Must be a phone number or a [PLACEHOLDER]',
  );

export const coreValueSchema = z.object({ title: text, description: text });

export const socialLinkSchema = z.object({
  platform: z.enum([
    'instagram',
    'linkedin',
    'pinterest',
    'behance',
    'youtube',
    'x',
    'facebook',
    'houzz',
  ]),
  label: text,
  url: httpsUrl,
});

export const brandSchema = z.object({
  identity: z.object({
    name: text,
    shortName: text,
    tagline: text,
    /** Plain-language statement of what the studio does (shown in the hero). */
    descriptor: text,
    mission: text,
    vision: text,
    manifesto: z.array(text).min(1),
    values: z.array(coreValueSchema).min(1),
  }),
  logo: z.object({
    /** Text wordmark rendered until a logo file is supplied. */
    wordmark: text,
    /** Path inside `public/` to an SVG logo, or null to use the wordmark. */
    src: z.string().nullable(),
    alt: text,
  }),
  contact: z.object({
    email: emailOrPlaceholder,
    phone: phoneOrPlaceholder,
    hours: text,
  }),
  location: z.object({
    city: text,
    region: text,
    country: text,
    /** Full street address; null until supplied. Never invented. */
    streetAddress: z.string().nullable(),
    postalCode: z.string().nullable(),
    serviceArea: text,
  }),
  social: z.array(socialLinkSchema),
  /**
   * Site design and engineering credit. Owner-approved public attribution
   * (shown in the footer and in author/creator metadata) — not brand identity.
   */
  credit: z.object({
    name: text,
    url: httpsUrl,
  }),
  registration: z.object({
    legalName: z.string().nullable(),
    companyNumber: z.string().nullable(),
    taxId: z.string().nullable(),
  }),
});

export type BrandConfig = z.infer<typeof brandSchema>;

export const themeSchema = z.object({
  /** Placeholder brand colours — swap when the identity is decided. */
  colors: z.object({
    primary: z.string().regex(/^#[0-9a-f]{6}$/i),
    secondary: z.string().regex(/^#[0-9a-f]{6}$/i),
  }),
});

export type BrandTheme = z.infer<typeof themeSchema>;

/** Identity helper for authoring with type-checking. Validation runs in `index.ts` and tests. */
export function defineBrand(config: BrandConfig): BrandConfig {
  return config;
}

export function defineTheme(theme: BrandTheme): BrandTheme {
  return theme;
}
