// Servidor local para testar o hub inteiro sem a Vercel: node testes/servidor.mjs  →  http://localhost:4173
// Serve as páginas (com endereços limpos, como a Vercel) e chama as funções de api/ com o Blob guardado
// em memória (some ao parar). IA, transcrição e Teams precisam das chaves de verdade e não rodam aqui.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blob } from '../api/_comum.js';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const porta = Number(process.env.PORTA) || 4173;

// Blob falso: mesmo comportamento de versão (etag) e de "não sobrescrever" do Vercel Blob
const mem = new Map();
let n = 0;
const sem = function (e) { return String(e || '').replace(/^W\//, '').replace(/"/g, ''); };
const falha = function () { const e = new Error('versão'); e.name = 'BlobPreconditionFailedError'; return e; };
blob.get = async function (c, op) {
  const v = mem.get(c);
  if (!v) return null;
  if (op && op.ifNoneMatch && sem(op.ifNoneMatch) === v.etag) return { statusCode: 304 };
  return { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: '"' + v.etag + '"' } };
};
blob.put = async function (c, corpo, op) {
  const v = mem.get(c);
  if (v && !op.allowOverwrite) throw falha();
  if (op.ifMatch && (!v || sem(op.ifMatch) !== v.etag)) throw falha();
  const etag = 'e' + (++n);
  mem.set(c, { corpo: corpo, etag: etag });
  return { etag: etag };
};
blob.list = async function (op) { return { blobs: [...mem.keys()].filter(function (k) { return k.startsWith(op.prefix); }).map(function (k) { return { pathname: k }; }), hasMore: false }; };
blob.del = async function (c) { mem.delete(c); };

const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', json: 'application/json' };

http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://localhost:' + porta);
  const rota = url.pathname.match(/^\/api\/([a-z-]+)$/);
  if (rota) {
    const arq = path.join(raiz, 'api', rota[1] + '.js');
    if (rota[1].startsWith('_') || !fs.existsSync(arq)) { res.writeHead(404); res.end('{}'); return; }
    const modulo = await import(arq);
    const partes = [];
    for await (const p of req) partes.push(p);
    const pedido = new Request(url, { method: req.method, headers: { host: req.headers.host, 'content-type': req.headers['content-type'] || '', 'user-agent': req.headers['user-agent'] || '' },
      body: req.method === 'GET' ? undefined : Buffer.concat(partes) });
    const fn = modulo[req.method];
    const r = fn ? await fn(pedido) : new Response('Método não aceito.', { status: 405 });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let f = decodeURIComponent(url.pathname);
  if (f === '/') f = '/index.html';
  if (!path.extname(f)) f += '.html';   // como o cleanUrls da Vercel
  const arq = path.join(raiz, f);
  if (!arq.startsWith(raiz) || !fs.existsSync(arq)) { res.writeHead(404); res.end('Não encontrado.'); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).slice(1)] || 'application/octet-stream' });
  fs.createReadStream(arq).pipe(res);
}).listen(porta, function () { console.log('Hub Comercial local em http://localhost:' + porta); });
