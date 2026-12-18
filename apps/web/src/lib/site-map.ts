import { galleryEnvironments } from '@/content/environments';
import { projects } from '@/content/projects';
import { services } from '@/content/services';

/**
 * Every pre-rendered public route, as root-relative paths with trailing slash.
 * Single source for sitemap.xml and for the system tests that crawl the export.
 */
export function allRoutes(): string[] {
  return [
    '/',
    '/about/',
    '/services/',
    ...services.map((service) => `/services/${service.slug}/`),
    '/projects/',
    ...projects.map((project) => `/projects/${project.slug}/`),
    '/materials/',
    '/gallery/',
    ...galleryEnvironments.map((environment) => `/gallery/${environment.id}/`),
    '/studio/',
    '/contact/',
    '/privacy/',
  ];
}
