import type { Metadata } from 'next';
import { brand, isPlaceholder } from '@/brand';
import { absoluteUrl, routePath } from './site';

export interface PageMetaInput {
  title: string;
  description: string;
  /** Route path, e.g. "/projects/courtyard-residence". */
  path: string;
  /** Root-relative OG image; defaults to the page's generated card (see ogImagePath). */
  image?: string;
  imageAlt?: string;
  type?: 'website' | 'article';
}

export const DEFAULT_OG_IMAGE = '/og/default.jpg';

/**
 * Generated share card for a route: `/` → `/og/index.jpg`, `/projects/a` →
 * `/og/projects/a.jpg`. The cards are rendered after the static export by
 * `automation/src/og/build-og.ts` from each page's own title and description.
 */
export function ogImagePath(path: string): string {
  const slug = path.replace(/^\/+|\/+$/g, '');
  return `/og/${slug || 'index'}.jpg`;
}

/** The brand name for og:site_name, omitted while it is still a placeholder. */
export const ogSiteName: string | undefined = isPlaceholder(brand.identity.name)
  ? undefined
  : brand.identity.name;

/** Builds consistent page metadata with absolute canonical/OG URLs (base path included). */
export function pageMetadata({
  title,
  description,
  path,
  image,
  imageAlt,
  type = 'website',
}: PageMetaInput): Metadata {
  const url = absoluteUrl(routePath(path));
  const ogImage = absoluteUrl(image ?? ogImagePath(path));
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      ...(ogSiteName ? { siteName: ogSiteName } : {}),
      type,
      locale: 'en',
      images: [{ url: ogImage, width: 1200, height: 630, alt: imageAlt ?? title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
    },
  };
}
