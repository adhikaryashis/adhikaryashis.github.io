import type { MetadataRoute } from 'next';
import { absoluteUrl, routePath } from '@/lib/site';
import { allRoutes } from '@/lib/site-map';

export const dynamic = 'force-static';

const PRIORITY: Record<string, number> = {
  '/': 1,
  '/services/': 0.8,
  '/projects/': 0.8,
  '/gallery/': 0.8,
  '/contact/': 0.7,
};

export default function sitemap(): MetadataRoute.Sitemap {
  return allRoutes().map((path) => ({
    url: absoluteUrl(routePath(path)),
    changeFrequency: 'monthly',
    priority: PRIORITY[path] ?? (path === '/privacy/' ? 0.2 : 0.6),
  }));
}
