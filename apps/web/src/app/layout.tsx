import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { brand, theme } from '@/brand';
import { fontVariables } from '@/brand/fonts';
import '@/design-system/styles/global.css';
// The root not-found boundary is part of every page's tree: bundling its styles
// (and the primitives it uses, ~2 KB gzip together) with the layout stops Next
// preloading a stylesheet that then goes unused (a console warning on every page).
import '@/design-system/primitives/typography.module.css';
import '@/design-system/visuals/drawing.module.css';
import '@/features/legal/not-found.module.css';
import { SiteFooter } from '@/features/layout/SiteFooter';
import { SiteHeader, SkipLink } from '@/features/layout/SiteHeader';
import { PREFERENCES_BOOTSTRAP_SCRIPT } from '@/features/preferences/logic/preferences';
import { SiteLoader } from '@/features/loader/SiteLoader';
import { LOADER_FLAG, LOADER_SCRIPT } from '@/features/loader/loader-script';
import { ServiceWorkerRegistrar } from '@/features/pwa/ServiceWorkerRegistrar';
import { MotionProvider } from '@/motion/MotionProvider';
import { RevealObserver } from '@/motion/RevealObserver';
import { SITE_URL } from '@/lib/site';
import { DEFAULT_OG_IMAGE, ogSiteName } from '@/lib/seo';
import { siteJsonLd } from '@/lib/structured-data';
import { JsonLd } from '@/design-system/components/JsonLd';

export const metadata: Metadata = {
  metadataBase: new URL(`${SITE_URL}/`),
  title: {
    default: `${brand.identity.name} — Interior Architecture & Turnkey Design`,
    template: `%s — ${brand.identity.name}`,
  },
  description: brand.identity.descriptor,
  applicationName: brand.identity.name,
  authors: [{ name: brand.credit.name, url: brand.credit.url }],
  creator: brand.credit.name,
  keywords: [
    'interior architecture',
    'interior design',
    'turnkey interiors',
    '3D room planner',
    'virtual interior gallery',
    'material library',
  ],
  robots: { index: true, follow: true, 'max-image-preview': 'large' },
  referrer: 'strict-origin-when-cross-origin',
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    ...(ogSiteName ? { siteName: ogSiteName } : {}),
    type: 'website',
    images: [{ url: `${SITE_URL}${DEFAULT_OG_IMAGE}`, width: 1200, height: 630 }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f2efe9' },
    { media: '(prefers-color-scheme: dark)', color: '#0e0e0d' },
  ],
};

const brandColorCss = `:root{--brand-primary:${theme.colors.primary};--brand-secondary:${theme.colors.secondary};}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={fontVariables}
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: PREFERENCES_BOOTSTRAP_SCRIPT + LOADER_FLAG + LOADER_SCRIPT,
          }}
        />
        <style dangerouslySetInnerHTML={{ __html: brandColorCss }} />
        <JsonLd data={siteJsonLd()} />
      </head>
      <body>
        <SiteLoader />
        <SkipLink />
        <MotionProvider>
          <SiteHeader />
          <main id="main" tabIndex={-1}>
            {children}
          </main>
          <SiteFooter />
        </MotionProvider>
        <RevealObserver />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
