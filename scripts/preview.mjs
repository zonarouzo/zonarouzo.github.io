// ローカル確認用の簡易サーバー: npm run preview  →  http://localhost:8000/
// BASE=/repo-name/ を指定すると、リポジトリ名付きURLでの動作も確認できる。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { OUT_DIR } from './lib/data.mjs';

const PORT = Number(process.env.PORT || 8000);
const BASE = (process.env.BASE || '/').replace(/\/?$/, '/');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const send404 = () => {
    res.writeHead(404, { 'content-type': TYPES['.html'] });
    res.end(fs.readFileSync(path.join(OUT_DIR, '404.html')));
  };
  if (!p.startsWith(BASE)) return send404();
  let file = path.join(OUT_DIR, p.slice(BASE.length));
  if (!file.startsWith(OUT_DIR)) return send404();
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    if (!p.endsWith('/')) { res.writeHead(301, { location: p + '/' }); return res.end(); }
    file = path.join(file, 'index.html');
  }
  if (!fs.existsSync(file)) return send404();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`http://localhost:${PORT}${BASE}`));
