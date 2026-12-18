import {
  brand,
  configuredEmail,
  configuredPhone,
  configuredSocialLinks,
  isPlaceholder,
} from '@/brand';
import type { BrandConfig } from '@/brand/schema';
import { absoluteUrl, routePath, SITE_URL } from './site';

/**
 * schema.org JSON-LD builders. Only configured brand facts are emitted —
 * placeholders are omitted, never published as structured data.
 */

type JsonLd = Record<string, unknown>;

const configured = (value: string | null | undefined): string | undefined =>
  value == null || isPlaceholder(value) ? undefined : value;

/** Removes undefined fields and empty arrays so the output stays minimal. */
function compact<T extends JsonLd>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0),
    ),
  ) as T;
}

export function creatorJsonLd(config: BrandConfig = brand): JsonLd {
  return { '@type': 'Person', name: config.credit.name, url: config.credit.url };
}

/** WebSite + (when the name is configured) the studio as a ProfessionalService. */
export function siteJsonLd(config: BrandConfig = brand, siteUrl: string = SITE_URL): JsonLd {
  const name = configured(config.identity.name);
  const graph: JsonLd[] = [
    compact({
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: `${siteUrl}/`,
      name,
      description: config.identity.descriptor,
      inLanguage: 'en',
      creator: creatorJsonLd(config),
      publisher: name ? { '@id': `${siteUrl}/#studio` } : undefined,
    }),
  ];
  if (name) {
    const address = compact({
      '@type': 'PostalAddress',
      streetAddress: configured(config.location.streetAddress),
      postalCode: configured(config.location.postalCode),
      addressLocality: configured(config.location.city),
      addressRegion: configured(config.location.region),
      addressCountry: configured(config.location.country),
    });
    graph.push(
      compact({
        '@type': 'ProfessionalService',
        '@id': `${siteUrl}/#studio`,
        name,
        legalName: configured(config.registration.legalName),
        description: config.identity.descriptor,
        slogan: configured(config.identity.tagline),
        url: `${siteUrl}/`,
        email: configuredEmail(config) ?? undefined,
        telephone: configuredPhone(config) ?? undefined,
        address: Object.keys(address).length > 1 ? address : undefined,
        areaServed: configured(config.location.serviceArea),
        sameAs: configuredSocialLinks(config).map((link) => link.url),
        knowsAbout: [
          'Interior architecture',
          'Interior design',
          'Turnkey execution',
          '3D visualization',
        ],
      }),
    );
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

export interface Crumb {
  name: string;
  /** Omitted for the current page (schema.org allows the last item without a URL). */
  path?: string;
}

export function breadcrumbJsonLd(crumbs: readonly Crumb[], siteUrl: string = SITE_URL): JsonLd {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      ...(crumb.path ? { item: absoluteUrl(routePath(crumb.path), siteUrl) } : {}),
    })),
  };
}

/** Serialises JSON-LD safely for an inline <script type="application/ld+json">. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
