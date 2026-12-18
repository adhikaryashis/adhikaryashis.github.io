import { brandConfig as rawBrand } from '@brand-config';
import { brandSchema, isPlaceholder, themeSchema, type BrandConfig } from './schema';
import { brandTheme as rawTheme } from './theme';

/**
 * The ONLY import path for brand identity. Validated at module load, which
 * happens at build time (Server Components) — an invalid brand fails the build.
 * `@brand-config` resolves to ./brand.config.ts (or the E2E fixture in test builds).
 */
export const brand: BrandConfig = brandSchema.parse(rawBrand);
export const theme = themeSchema.parse(rawTheme);

export { isPlaceholder };

/** Contact email usable for mailto composition (null while unconfigured). */
export function configuredEmail(config: BrandConfig = brand): string | null {
  return isPlaceholder(config.contact.email) ? null : config.contact.email;
}

/** Phone number usable for tel: links (null while unconfigured). */
export function configuredPhone(config: BrandConfig = brand): string | null {
  return isPlaceholder(config.contact.phone) ? null : config.contact.phone;
}

/** Social links with real URLs only; placeholders are not rendered as links. */
export function configuredSocialLinks(config: BrandConfig = brand) {
  return config.social.filter((link) => !isPlaceholder(link.url));
}

/** Human-readable location line, e.g. "[CITY], [COUNTRY]". */
export function locationLine(config: BrandConfig = brand): string {
  return [config.location.city, config.location.country].join(', ');
}
