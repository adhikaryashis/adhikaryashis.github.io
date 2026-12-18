/**
 * A small static server that mimics GitHub Pages behaviour closely enough for
 * system tests:
 *   - optional base path mount (project sites: /<repo>/...)
 *   - directory → index.html, and `/dir` → 301 `/dir/` when a directory exists
 *   - `/page` → `/page.html` fallback (Pages serves extensionless .html)
 *   - unknown paths → `404.html` with status 404
 *   - gzip for text responses, short Cache-Control (Pages uses ~10 minutes)
 *   - no rewrites, no custom headers, no SPA fallback
 *
 *   node tests/support/gh-pages-server.ts --dir apps/web/out --port 4173 [--base /repo]
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createGzip } from 'node:zlib';
import path from 'node:path';
import { parseArgs } from 'node:util';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

const COMPRESSIBLE =
  /^(text\/|application\/(json|xml|manifest\+json|wasm)|image\/svg\+xml|model\/gltf\+json)/;

export interface ServerOptions {
  dir: string;
  port: number;
  base: string;
}

function resolveFile(root: string, relative: string): string | null {
  const target = path.normalize(path.join(root, relative));
  if (!target.startsWith(root)) return null; // traversal guard
  return target;
}

function send(req: IncomingMessage, res: ServerResponse, file: string, status = 200): void {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] ?? 'application/octet-stream';
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'max-age=600',
    'Access-Control-Allow-Origin': '*',
  };
  const acceptsGzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
  if (acceptsGzip && COMPRESSIBLE.test(type)) {
    headers['Content-Encoding'] = 'gzip';
    headers.Vary = 'Accept-Encoding';
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return void res.end();
    createReadStream(file).pipe(createGzip()).pipe(res);
    return;
  }
  headers['Content-Length'] = String(statSync(file).size);
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return void res.end();
  createReadStream(file).pipe(res);
}

export function startServer({ dir, port, base }: ServerOptions) {
  const root = path.resolve(dir);
  const basePath = base.replace(/\/+$/, '');
  const notFound = path.join(root, '404.html');

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400).end('Bad request');
      return;
    }

    const fail404 = () => {
      if (existsSync(notFound)) send(req, res, notFound, 404);
      else res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
    };

    if (basePath) {
      if (pathname === basePath) {
        res.writeHead(301, { Location: `${basePath}/${url.search}` }).end();
        return;
      }
      if (!pathname.startsWith(`${basePath}/`)) return fail404();
      pathname = pathname.slice(basePath.length);
    }

    const target = resolveFile(root, pathname);
    if (!target) return fail404();

    if (existsSync(target) && statSync(target).isDirectory()) {
      if (!url.pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${url.pathname}/${url.search}` }).end();
        return;
      }
      const index = path.join(target, 'index.html');
      return existsSync(index) ? send(req, res, index) : fail404();
    }
    if (existsSync(target)) return send(req, res, target);
    if (existsSync(`${target}.html`)) return send(req, res, `${target}.html`);
    return fail404();
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`GitHub Pages-like server: http://127.0.0.1:${port}${basePath}/ → ${root}`);
  });
  return server;
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  const { values } = parseArgs({
    options: {
      dir: { type: 'string' },
      port: { type: 'string', default: '4173' },
      base: { type: 'string', default: '' },
    },
  });
  if (!values.dir) {
    console.error('Usage: gh-pages-server.ts --dir <dir> [--port 4173] [--base /repo]');
    process.exit(1);
  }
  if (!existsSync(path.join(values.dir, 'index.html'))) {
    console.error(`✖ ${values.dir}/index.html not found — run the corresponding build first.`);
    process.exit(1);
  }
  startServer({ dir: values.dir, port: Number(values.port), base: values.base ?? '' });
}
