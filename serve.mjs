// Local preview of site/ (pretty URLs, 404 pages, basic _redirects). Usage: node serve.mjs [port]
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = join(process.cwd(), 'site');
const port = Number(process.argv[2] || 4321);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const redirects = readFileSync(join(root, '_redirects'), 'utf8').split('\n').filter((l) => l.startsWith('/') && / 301/.test(l)).map((l) => l.trim().split(/\s+/));

async function file(p) { try { const s = await stat(p); return s.isFile() ? p : (await stat(join(p, 'index.html'))).isFile() ? join(p, 'index.html') : null; } catch { return null; } }

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = decodeURIComponent(url.pathname);
  if (req.method === 'POST') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok'); } // stands in for Netlify Forms
  const r = redirects.find(([from]) => from === path || from === path.replace(/\/$/, ''));
  if (r) { res.writeHead(301, { location: r[1] }); return res.end(); }
  const target = normalize(join(root, path));
  if (!target.startsWith(root)) { res.writeHead(403); return res.end(); }
  let f = await file(target);
  if (f && !path.endsWith('/') && f.endsWith('index.html') && !path.endsWith('index.html')) { res.writeHead(301, { location: path + '/' }); return res.end(); }
  let status = 200;
  if (!f) { status = 404; f = join(root, '404.html'); }
  let body = await readFile(f);
  const headers = { 'content-type': types[extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' };
  if (/\.(html|css|js|svg|xml|txt|json|webmanifest)$/.test(f) && /gzip/.test(req.headers['accept-encoding'] || '')) { body = gzipSync(body); headers['content-encoding'] = 'gzip'; } // like Netlify
  res.writeHead(status, headers);
  res.end(body);
}).listen(port, () => console.log(`http://localhost:${port}`));
