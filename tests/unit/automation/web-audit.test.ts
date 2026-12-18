import { describe, expect, it } from 'vitest';
import {
  checkRouteBudget,
  classifyRoute,
  detectBasePath,
  extractPageAssets,
  findThirdPartyInCss,
  findThirdPartyRequests,
  KIB,
  looksLikeThreeChunk,
  routeFromHtmlPath,
  toOutputPath,
} from '../../../automation/src/web-audit/audit.ts';

const SITE = new Set(['https://studio.example']);

const PAGE = `<!DOCTYPE html><html><head>
<link rel="stylesheet" href="/repo/_next/static/chunks/a.css" data-precedence="next"/>
<link rel="preload" href="/repo/_next/static/chunks/b.css" as="style"/>
<link rel="preload" as="script" fetchPriority="low" href="/repo/_next/static/chunks/late.js"/>
<link rel="canonical" href="https://studio.example/repo/"/>
<link rel="author" href="https://avishakeadhikary.github.io"/>
<script src="/repo/_next/static/chunks/main.js" async=""></script>
<script src="/repo/_next/static/chunks/legacy.js" noModule=""></script>
<script src="/repo/_next/static/chunks/late.js" async=""></script>
<script type="application/ld+json">{"url":"https://schema.org"}</script>
</head><body><a href="https://elsewhere.example/">credit</a>
<img src="/repo/media/a.avif" srcset="/repo/media/a-640.avif 640w, /repo/media/a-1280.avif 1280w" alt=""/>
</body></html>`;

describe('routes', () => {
  it('maps export files to routes', () => {
    expect(routeFromHtmlPath('index.html')).toBe('/');
    expect(routeFromHtmlPath('about/index.html')).toBe('/about/');
    expect(routeFromHtmlPath('gallery\\living-pavilion\\index.html')).toBe(
      '/gallery/living-pavilion/',
    );
    expect(routeFromHtmlPath('404.html')).toBe('/404.html');
  });

  it('classifies routes by budget', () => {
    expect(classifyRoute('/')).toBe('home');
    expect(classifyRoute('/gallery/')).toBe('gallery');
    expect(classifyRoute('/gallery/living-pavilion/')).toBe('gallery');
    expect(classifyRoute('/studio/')).toBe('studio');
    expect(classifyRoute('/projects/x/')).toBe('content');
  });
});

describe('extractPageAssets', () => {
  it('collects module JS and stylesheets once, skipping noModule', () => {
    expect(extractPageAssets(PAGE)).toEqual({
      scripts: ['/repo/_next/static/chunks/late.js', '/repo/_next/static/chunks/main.js'],
      styles: ['/repo/_next/static/chunks/a.css', '/repo/_next/static/chunks/b.css'],
    });
  });
});

describe('base path and output paths', () => {
  it('infers the base path from _next URLs', () => {
    expect(detectBasePath(['/repo/_next/static/x.js'])).toBe('/repo');
    expect(detectBasePath(['/_next/static/x.js'])).toBe('');
    expect(detectBasePath(['https://cdn.example/_next/x.js'])).toBe('');
  });

  it('maps URLs to files inside out/', () => {
    expect(toOutputPath('/repo/_next/static/x.js?v=1', '/repo', '/')).toBe('_next/static/x.js');
    expect(toOutputPath('/_next/static/x.js', '', '/about/')).toBe('_next/static/x.js');
    expect(toOutputPath('img/a%20b.avif', '/repo', '/about/')).toBe('about/img/a b.avif');
    expect(toOutputPath('https://cdn.example/x.js', '', '/')).toBeNull();
    expect(toOutputPath('data:image/png;base64,AAAA', '', '/')).toBeNull();
  });
});

describe('findThirdPartyRequests', () => {
  it('ignores own-origin, outbound links and metadata links', () => {
    expect(findThirdPartyRequests(PAGE, SITE)).toEqual([]);
  });

  it('flags third-party scripts, styles, fonts, images and CSS urls', () => {
    const html = `
      <script src="https://cdn.example/lib.js"></script>
      <link rel="stylesheet" href="//fonts.example/css"/>
      <link rel="preconnect" href="https://fonts.example"/>
      <img src="/ok.avif" srcset="https://img.example/a.avif 1x"/>
      <video poster="https://img.example/p.jpg"></video>
      <div style="background:url(&quot;https://img.example/bg.png&quot;)"></div>
      <style>@import "https://fonts.example/x.css";</style>
      <link rel="canonical" href="https://other.example/"/>`;
    expect(findThirdPartyRequests(html, SITE).map((r) => r.url)).toEqual([
      'https://cdn.example/lib.js',
      '//fonts.example/css',
      'https://fonts.example',
      'https://img.example/a.avif',
      'https://img.example/p.jpg',
      'https://fonts.example/x.css',
      'https://img.example/bg.png',
    ]);
  });

  it('allows absolute URLs on the site origin', () => {
    expect(findThirdPartyRequests('<img src="https://studio.example/a.png">', SITE)).toEqual([]);
  });

  it('checks CSS url() and @import', () => {
    const css = `@font-face{src:url(/f.woff2)}.a{background:url('https://x.example/a.png')}@import 'https://y.example/b.css';`;
    expect(findThirdPartyInCss(css, SITE)).toEqual([
      'https://x.example/a.png',
      'https://y.example/b.css',
    ]);
  });
});

describe('checkRouteBudget', () => {
  it('applies the content-page 150 KB JS exception', () => {
    expect(
      checkRouteBudget({ route: '/about/', html: 10 * KIB, js: 150 * KIB, css: 10 * KIB }),
    ).toEqual([]);
    expect(
      checkRouteBudget({ route: '/about/', html: 10 * KIB, js: 151 * KIB, css: 10 * KIB }),
    ).toMatchObject([{ metric: 'js', limit: 150 * KIB }]);
  });

  it('uses the home and gallery budgets, and HTML/CSS limits everywhere', () => {
    expect(checkRouteBudget({ route: '/', html: 1, js: 170 * KIB, css: 1 })).toEqual([]);
    expect(checkRouteBudget({ route: '/gallery/x/', html: 1, js: 400 * KIB, css: 1 })).toEqual([]);
    const v = checkRouteBudget({
      route: '/gallery/',
      html: 61 * KIB,
      js: 451 * KIB,
      css: 41 * KIB,
    });
    expect(v.map((x) => x.metric)).toEqual(['html', 'js', 'css']);
  });
});

describe('looksLikeThreeChunk', () => {
  it('recognises three.js renderer code', () => {
    expect(looksLikeThreeChunk('class X{} console.warn("THREE.WebGLRenderer: lost")')).toBe(true);
    expect(looksLikeThreeChunk('export const a = 1')).toBe(false);
  });
});
