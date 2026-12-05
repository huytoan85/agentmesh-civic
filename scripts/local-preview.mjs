import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = resolve(fileURLToPath(import.meta.url), '..');
const DOCS_DIR = join(__dirname, '..', 'docs');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export function createStaticServer() {
  return http.createServer(async (req, res) => {
    const cleanPath = (req.url || '/').split('?')[0];
    const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    const target = resolve(DOCS_DIR, rel);
    if (!target.startsWith(DOCS_DIR) || !existsSync(target)) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
    const content = await readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[extname(target)] || 'application/octet-stream',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(content);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const port = Number(process.env.PORT || 8093);
  const srv = createStaticServer();
  srv.listen(port, '127.0.0.1', () => {
    console.log(`AgentMesh Civic serving docs/ at http://127.0.0.1:${srv.address().port}`);
  });
}
