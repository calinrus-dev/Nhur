import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
const root = path.resolve('apps/expo/dist');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.wav': 'audio/wav',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
};
const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('\0')) throw new Error('Invalid path');
  } catch {
    res.writeHead(400).end();
    return;
  }

  const target = path.resolve(root, '.' + pathname);
  const relative = path.relative(root, target);
  if (relative === '..' || relative.startsWith('..' + path.sep)) {
    res.writeHead(403).end();
    return;
  }

  try {
    let file = target;
    try {
      if ((await stat(file)).isDirectory())
        file = path.join(file, 'index.html');
    } catch {
      file = target + '.html';
    }
    const content = await readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(content);
  } catch {
    const documentRequest = (req.headers['sec-fetch-dest'] === 'document' ||
      req.headers.accept?.includes('text/html')) && !path.extname(pathname) &&
      !/^\/(?:_expo|assets)(?:\/|$)/.test(pathname);
    if (documentRequest) {
      try {
        const content = await readFile(path.join(root, '+not-found.html'));
        res.writeHead(404, {
          'Content-Type': types['.html'],
          'Cache-Control': 'no-store',
        });
        res.end(content);
        return;
      } catch {
        // An incomplete export may not have a 404 document yet.
      }
    }
    res
      .writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      .end('Página no encontrada');
  }
});
server.listen(4178, '127.0.0.1', () =>
  console.log('Nhur web preview: http://127.0.0.1:4178'),
);
