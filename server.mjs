import researchHandler from './server/research-handler.js';
import chatHandler from './server/chat-handler.js';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderDocument } from './server/render-document.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8' };
http.createServer(async (request, response) => {
  try {
    if(new URL(request.url,'http://localhost').pathname==='/api/chat'){await chatHandler(request,response);return;}
    if(new URL(request.url,'http://localhost').pathname==='/api/research'){await researchHandler(request,response);return;}
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405); response.end(); return; }
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const relative = ['/', '/admin', '/admin/'].includes(pathname) ? 'index.html' : pathname.slice(1);
    const allowed = relative === 'index.html' || /^(src|data|public)\//.test(relative);
    const filename = resolve(root, relative);
    if (!allowed || !filename.startsWith(resolve(root) + sep) || !types[extname(filename)]) {
      response.writeHead(404); response.end('Not found'); return;
    }
    const body = relative==='index.html'?renderDocument(await readFile(filename,'utf8'),JSON.parse(await readFile(resolve(root,'data/terms.json'),'utf8'))):await readFile(filename);
    response.writeHead(200, { 'Content-Type': types[extname(filename)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404); response.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`커피 언어 실험 → http://localhost:${port}`));
