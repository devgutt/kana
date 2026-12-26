import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import http from 'node:http';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.js';

const PUBLIC = new URL('../public/', import.meta.url);

test('serves the app and nothing outside public', async (t) => {
  const server = createApp();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const { port } = server.address();
  const page = await fetch(`http://127.0.0.1:${port}`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /text\/html/);
  const raw = (path) => new Promise((resolve, reject) =>
    http.get({ host: '127.0.0.1', port, path }, (r) => { r.resume(); resolve(r.statusCode); }).on('error', reject));
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%2fserver.js', '/nope', '/%ZZ']) assert.equal(await raw(p), 404, p);
});

test('the offline copy has every file in public', async () => {
  const code = await readFile(new URL('sw.js', PUBLIC), 'utf8');
  const { FILES, SOUNDS, WORDS } = new Function('self', `${code}; return { FILES, SOUNDS, WORDS };`)({ addEventListener() {} });
  const onDisk = (await readdir(PUBLIC, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && f.name !== '.DS_Store')
    .map((f) => relative(fileURLToPath(PUBLIC), join(f.parentPath, f.name)));
  assert.deepEqual([...FILES, ...SOUNDS, ...WORDS].sort(), ['./', ...onDisk.filter((f) => f !== 'sw.js')].sort());
  assert.equal(code.match(/const VERSION = 'dev';/g)?.length, 1); // publishing replaces this line
});

test('nothing uses an absolute path, because the site lives in a subfolder', async () => {
  for (const f of ['index.html', 'app.js', 'speech.js', 'words.js', 'manifest.webmanifest', 'sw.js']) {
    assert.doesNotMatch(await readFile(new URL(f, PUBLIC), 'utf8'), /(?:href|src|start_url|scope|fetch|register)"?\s*[=:(]\s*["'`]\//, f);
  }
});
