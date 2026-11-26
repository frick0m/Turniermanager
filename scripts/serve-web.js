// Kleiner Entwicklungsserver: liefert web/ unter http://localhost:5173 aus,
// damit die Oberfläche im Browser mit der Speicher-Implementierung läuft.
// ES-Module funktionieren nicht über file://, daher dieser Server.
// Nur für die Entwicklung, nicht Teil des Builds. Lauscht nur auf localhost.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mimeTypeFor } from '../electron/app-protocol.js';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');
const PORT = Number(process.env.PORT ?? 5173);

function resolveRequest(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(urlPath, 'http://localhost').pathname);
  } catch {
    return null;
  }
  if (pathname.includes('\0')) return null;
  if (pathname.endsWith('/')) pathname += 'index.html';
  const resolved = path.resolve(WEB_ROOT, `.${pathname}`);
  const relative = path.relative(WEB_ROOT, resolved);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolved;
}

const server = createServer(async (request, response) => {
  const filePath = resolveRequest(request.url ?? '/');
  if (!filePath) {
    response.writeHead(404).end('Nicht gefunden');
    return;
  }
  try {
    const body = await readFile(filePath);
    response.writeHead(200, { 'content-type': mimeTypeFor(filePath), 'cache-control': 'no-store' });
    response.end(body);
  } catch {
    response.writeHead(404).end('Nicht gefunden');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Turniermanager (Browser, Speicher-Implementierung): http://localhost:${PORT}/`);
});
