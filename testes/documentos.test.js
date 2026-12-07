// Teste do api/documentos.js com o banco falso em memória. Rodar: node testes/documentos.test.js
import assert from 'node:assert/strict';
import { blob } from '../api/_comum.js';
import { POST, registro } from '../api/documentos.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';

const mem = new Map();
let n = 0, corrida = false;
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  const v = mem.get(c);
  if (corrida) { corrida = false; mem.set(c, { corpo: JSON.stringify({ docs: [{ id: 'outro', tipo: 'termo', cliente: 'Outro', dados: {} }] }), etag: 'x' + (++n) }); }
  const agora = mem.get(c);
  if ((agora && !op.allowOverwrite) || (op.ifMatch && (!agora || agora.etag !== op.ifMatch))) { const e = new Error('versão'); e.name = 'BlobPreconditionFailedError'; throw e; }
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) });
  return { etag: 'e' + n };
};
const log = [];
registro.depois = function () {};
registro.registrar = async function (req, quem, f, a) { log.push(a); };

const chamar = async function (c) {
  const r = await POST(new Request('http://x/api/documentos', { method: 'POST', body: JSON.stringify(c) }));
  return { status: r.status, j: await r.json() };
};
const email = 'Ana@RevendaMais.com.br';
logar(sessoes, null);
assert.equal((await chamar({ acao: 'listar', email: email })).status, 401);                       // ninguém logado
logar(sessoes, { email: 'ana@revendamais.com.br', papel: 'sdr', permissoes: ['distribuidor'] });
assert.equal((await chamar({ acao: 'listar', email: email })).status, 403);                       // sem nada do Hub
logar(sessoes, { email: 'ana@revendamais.com.br', papel: 'consultor', permissoes: ['hub.propostas'] });

let r = await chamar({ acao: 'listar', email: email });
assert.deepEqual(r.j.docs, []);
assert.equal((await chamar({ acao: 'guardar', email: email, doc: { tipo: 'xx', dados: {} } })).status, 400);

r = await chamar({ acao: 'guardar', email: email, doc: { tipo: 'proposta', cliente: 'Loja A', numero: '2612123', dados: { cliente: 'Loja A', total: 10 } } });
assert.equal(r.status, 200); assert.equal(r.j.docs.length, 1); assert.equal(r.j.docs[0].dados, undefined);   // a lista não traz os dados
corrida = true;   // outro aparelho grava no meio: repete e não perde nenhum dos dois
r = await chamar({ acao: 'guardar', email: email, doc: { tipo: 'termoIa', cliente: 'Loja B', dados: { nome: 'Loja B' } } });
assert.deepEqual(r.j.docs.map(function (x) { return x.cliente; }), ['Loja B', 'Outro']);
assert.ok(log.includes('Gerou Termo de Adesão IA: Loja B'));

const id = r.j.docs[0].id;
r = await chamar({ acao: 'ler', email: 'ana@revendamais.com.br', id: id });
assert.deepEqual(r.j.doc.dados, { nome: 'Loja B' });
assert.equal((await chamar({ acao: 'ler', email: email, id: 'nada' })).status, 404);
r = await chamar({ acao: 'apagar', email: email, id: id });
assert.deepEqual(r.j.docs.map(function (x) { return x.cliente; }), ['Outro']);
// Outra pessoa logada não vê os documentos da Ana, mesmo mandando o e-mail dela
logar(sessoes, { email: 'bruno@revendamais.com.br', papel: 'consultor', permissoes: ['hub.crm'] });
assert.deepEqual((await chamar({ acao: 'listar', email: 'ana@revendamais.com.br' })).j.docs, []);
console.log('ok: api/documentos');
