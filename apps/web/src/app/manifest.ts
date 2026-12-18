import type { MetadataRoute } from 'next';
import { brand, theme } from '@/brand';
import { withBasePath } from '@/lib/base-path';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: brand.identity.name,
    short_name: brand.identity.name,
    description: brand.identity.descriptor,
    start_url: withBasePath('/'),
    scope: withBasePath('/'),
    display: 'standalone',
    background_color: '#f2efe9',
    theme_color: theme.colors.primary,
    icons: [{ src: withBasePath('/icon.svg'), sizes: 'any', type: 'image/svg+xml' }],
  };
}
