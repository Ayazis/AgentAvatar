// Vite: the dev server (npm run dev) and the build for GitHub Pages (npm run build, into _site/).
// Only Rosie v2 (index.html, src/, styles/) is bundled; the deploy workflow copies versions/ and assets/ next to it.
import { defineConfig } from 'vite';
import { mkdirSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve, extname } from 'node:path';

// Dev only: POST /__save?name=<file>.png with a data URL saves a capture into docs/reference/ (reference frames,
// see docs/plans/rebuild-plan.md). Names are letters, digits, dot, dash and underscore only.
const saveCaptures = () => ({
  name: 'rosie-save-captures',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__save', (req, res) => {
      const name = new URL(req.url, 'http://x').searchParams.get('name') || '';
      if (req.method !== 'POST' || !/^[\w.-]+\.png$/.test(name)) { res.statusCode = 400; res.end('bad request'); return; }
      let body = '';
      req.on('data', c => { body += c; });
      req.on('end', () => {
        const dir = resolve(import.meta.dirname, 'docs/reference');
        mkdirSync(dir, { recursive: true });
        writeFileSync(resolve(dir, name), Buffer.from(body.replace(/^data:image\/png;base64,/, ''), 'base64'));
        res.end('saved ' + name);
      });
    });
  },
});

// Dev only: the earlier versions in versions/ are served as they are, not through Vite (their pages load three.js
// from unpkg with their own import maps, which Vite's HTML transform would break).
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
                '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.mp4': 'video/mp4' };
const rawVersions = () => ({
  name: 'rosie-raw-versions',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (!path.startsWith('/versions/') && !(path.startsWith('/assets/') && req.headers.referer?.includes('/versions/'))) return next();
      let file = resolve(import.meta.dirname, '.' + path);
      if (!file.startsWith(import.meta.dirname)) return next();
      if (existsSync(file) && statSync(file).isDirectory()) file = resolve(file, 'index.html');
      if (!existsSync(file)) return next();
      res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(file));
    });
  },
});

export default defineConfig({
  base: './',
  publicDir: false,
  server: { port: 8770, strictPort: true },
  build: { outDir: '_site', assetsDir: 'build', emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1500,
           rollupOptions: { input: { main: resolve(import.meta.dirname, 'index.html'), checks: resolve(import.meta.dirname, 'checks.html') } } },
  test: { include: ['tests/**/*.test.js'] },
  plugins: [rawVersions(), saveCaptures()],
});
