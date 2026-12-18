import type { Route } from 'next';

/**
 * Typed hrefs for dynamic routes. Wrapper components (LinkButton, IntentLink)
 * accept a non-generic `Route`, which can't infer dynamic segments, so the
 * cast lives here — once — next to the route each builder targets. Every slug
 * passed here is also a `generateStaticParams` entry, and the system crawl
 * test verifies each emitted link resolves.
 */
export const projectHref = (slug: string) => `/projects/${slug}` as Route;
export const serviceHref = (slug: string) => `/services/${slug}` as Route;
export const environmentHref = (id: string) => `/gallery/${id}` as Route;
