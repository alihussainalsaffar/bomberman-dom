import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const startPort = Number(process.env.PORT) || 3000;
const root = process.cwd();
const publicRoot = join(root, 'public');

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.ttf': 'font/ttf',
  '.wav': 'audio/wav'
};

function resolveFile(urlPath) {
  const cleanPath = normalize(decodeURIComponent(urlPath.split('?')[0]));

  if (cleanPath === '/' || cleanPath === '\\') {
    return join(root, 'index.html');
  }

  return join(publicRoot, cleanPath);
}

function createStaticServer() {
  return createServer((request, response) => {
    const filePath = resolveFile(request.url || '/');

    if (
      !filePath.startsWith(root) ||
      !existsSync(filePath) ||
      !statSync(filePath).isFile()
    ) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }

    response.writeHead(200, {
      'Content-Type':
        contentTypes[extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });

    createReadStream(filePath).pipe(response);
  });
}

function listen(port) {
  const server = createStaticServer();

  server
    .once('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        listen(port + 1);
        return;
      }

      throw error;
    })
    .listen(port, () => {
      console.log(`Bomberman is running at http://localhost:${port}`);
    });
}

listen(startPort);
