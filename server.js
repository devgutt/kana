// Serves public/ on this computer, for trying out changes. The published app doesn't use it.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const PUBLIC_DIR = fileURLToPath(new URL('./public', import.meta.url));
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
};

export const createApp = () => createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = normalize(join(PUBLIC_DIR, decodeURIComponent(pathname === '/' ? '/index.html' : pathname)));
    if (!file.startsWith(PUBLIC_DIR + sep)) throw new Error('outside public');
    const content = await readFile(file);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(content);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  }
});

if (import.meta.main) {
  const port = Number(process.env.PORT) || 3000;
  const server = createApp();
  server.on('error', (err) => {
    console.error(err.code === 'EADDRINUSE'
      ? `Port ${port} is already in use. Try: PORT=3001 npm start` : err);
    process.exit(1);
  });
  server.listen(port, '127.0.0.1', () => console.log(`Kana is running at http://localhost:${port}`));
}
