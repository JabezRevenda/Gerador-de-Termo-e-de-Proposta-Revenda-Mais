// Servidor local para testar o hub inteiro sem a Vercel: node testes/servidor.mjs  →  http://localhost:4173
// Serve as páginas (com endereços limpos e o middleware de login, como a Vercel) e chama as funções de api/
// com o Blob e a tabela de usuários guardados em memória (somem ao parar). IA, transcrição e Teams precisam
// das chaves de verdade e não rodam aqui. Usuários de teste: veja USUARIOS abaixo (aparecem ao subir).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.env.SESSAO_SEGREDO = process.env.SESSAO_SEGREDO || 'segredo-local';
const { blob } = await import('../api/_comum.js');
const { banco, hashSenha } = await import('../api/_sessao.js');
const { bancoEmMemoria } = await import('./falsos.js');
const { default: middleware, config: configMiddleware } = await import('../middleware.js');

// Usuários de teste (só existem neste servidor local). Ana Souza é a pessoa dos vídeos tutoriais.
const USUARIOS = [
  { email: 'admin@revendamais.com.br', nome: 'Admin Local', papel: 'admin', permissoes: [] },
  { email: 'ana.souza@revendamais.com.br', nome: 'Ana Souza', fone: '(41) 99999-1234', papel: 'gestor', permissoes: [] },
  { email: 'consultor@revendamais.com.br', nome: 'Ramon Souza', papel: 'consultor', permissoes: ['hub.renovacao', 'hub.crm', 'hub.propostas', 'hub.termoIa', 'hub.controle', 'calculadora', 'processos', 'distribuidor', 'distribuidor.editar'] },
  { email: 'externo@revendamais.com.br', nome: 'Carla Dias', papel: 'externo', permissoes: [] },
  { email: 'sdr@revendamais.com.br', nome: 'Beatriz Lima', papel: 'sdr', permissoes: ['calculadora', 'processos', 'distribuidor', 'distribuidor.editar', 'distribuidor.distribuir'] }
];
export const SENHA_LOCAL = 'Revenda2026';
bancoEmMemoria(banco);
const { PAPEIS } = await import('../api/_permissoes.js');
const hash = await hashSenha(SENHA_LOCAL);
for (const u of USUARIOS) {
  const papel = PAPEIS.find(function (p) { return p.id === u.papel; });
  await banco.criar(Object.assign({}, u, { permissoes: u.papel === 'admin' ? [] : (u.permissoes.length ? u.permissoes : papel.permissoes), senha_hash: hash, criado_por: 'servidor local' }));
}
const protegida = function (p) {
  return configMiddleware.matcher.some(function (m) { return m.endsWith(':caminho*') ? p.startsWith(m.replace(':caminho*', '')) : m === p; });
};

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

const TIPOS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json' };

http.createServer(async function (req, res) {
  const url = new URL(req.url, 'http://localhost:' + porta);
  const rota = url.pathname.match(/^\/api\/([a-z-]+)$/);
  if (rota) {
    const arq = path.join(raiz, 'api', rota[1] + '.js');
    if (rota[1].startsWith('_') || !fs.existsSync(arq)) { res.writeHead(404); res.end('{}'); return; }
    const modulo = await import(arq);
    const partes = [];
    for await (const p of req) partes.push(p);
    const pedido = new Request(url, { method: req.method, headers: { host: req.headers.host, 'content-type': req.headers['content-type'] || '', 'user-agent': req.headers['user-agent'] || '', cookie: req.headers.cookie || '', origin: req.headers.origin || '' },
      body: req.method === 'GET' ? undefined : Buffer.concat(partes) });
    const fn = modulo[req.method];
    const r = fn ? await fn(pedido) : new Response('Método não aceito.', { status: 405 });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
    return;
  }
  let f = decodeURIComponent(url.pathname);
  if (protegida(f)) {   // como na Vercel: sem login, vai para /entrar
    const m = await middleware(new Request(url, { headers: { cookie: req.headers.cookie || '' } }));
    if (!m.headers.get('x-middleware-next')) { res.writeHead(m.status, { Location: m.headers.get('location') }); res.end(); return; }
  }
  if (f === '/') f = '/index.html';
  if (!path.extname(f)) f += '.html';   // como o cleanUrls da Vercel
  const arq = path.join(raiz, f);
  if (!arq.startsWith(raiz) || !fs.existsSync(arq)) { res.writeHead(404); res.end('Não encontrado.'); return; }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arq).slice(1)] || 'application/octet-stream' });
  fs.createReadStream(arq).pipe(res);
}).listen(porta, function () {
  console.log('Hub Comercial local em http://localhost:' + porta);
  console.log('Entre com um destes (senha ' + SENHA_LOCAL + '): ' + USUARIOS.map(function (u) { return u.email + ' (' + u.papel + ')'; }).join(', '));
});
