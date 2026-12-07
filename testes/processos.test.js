// Teste do api/processos.js com um Blob falso em memória. Rodar: node testes/processos.test.js
import assert from 'node:assert/strict';
import { POST, GET, blob } from '../api/processos.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';
logar(sessoes, { papel: 'gestor', permissoes: ['processos.editar'] });

const mem = new Map();
let n = 0;
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  const v = mem.get(c);
  if (v && !op.allowOverwrite) { const e = new Error('existe'); e.name = 'BlobPreconditionFailedError'; throw e; }
  if (op.ifMatch && (!v || v.etag !== op.ifMatch)) { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; throw e; }
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) }); return { etag: 'e' + n };
};
blob.del = async function (c) { mem.delete(c); };
async function chamar(corpo) {
  const r = await POST(new Request('http://x/api/processos', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
}

assert.deepEqual((await chamar({ acao: 'ler' })).json, { itens: {} });
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:intro', valor: 'Olá, time' })).status, 200);
await chamar({ acao: 'salvar', chave: 'cfg:dir', valor: '[]' });
// Duas pessoas salvando chaves diferentes ao mesmo tempo: as duas ficam
await Promise.all([chamar({ acao: 'salvar', chave: 'a', valor: '1' }), chamar({ acao: 'salvar', chave: 'b', valor: '2' })]);
let itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(itens['txt:intro'], 'Olá, time'); assert.equal(itens.a, '1'); assert.equal(itens.b, '2');

// Print grande vai para arquivo à parte e volta como endereço
const print = 'data:image/png;base64,' + Buffer.alloc(60000, 7).toString('base64');
const r = await chamar({ acao: 'salvar', chave: 'shot-1', valor: print });
assert.match(r.json.valor, /^\/api\/processos\?arquivo=shot-1&v=\d+$/);
itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(itens['shot-1'], r.json.valor);
const img = await GET(new Request('http://x' + r.json.valor));
assert.equal(img.headers.get('content-type'), 'image/png'); assert.equal((await img.arrayBuffer()).byteLength, 60000);
// Remover o print apaga o arquivo
await chamar({ acao: 'salvar', chave: 'shot-1', valor: '' });
assert.equal((await chamar({ acao: 'ler' })).json.itens['shot-1'], '');
assert.equal([...mem.keys()].some(function (k) { return k.startsWith('processos/arquivos/'); }), false);
assert.equal((await GET(new Request('http://x/api/processos?arquivo=nada'))).status, 404);

// Quem edita: abas, páginas, simulados e imagens dos textos
const sim = JSON.stringify({ defs: { pol: { t: 'Política', ic: '📋', d: '', qs: [{ q: 'Qual?', o: ['A', 'B'], c: 1, e: '' }] } }, ord: [], del: [] });
assert.equal((await chamar({ acao: 'salvar', chave: 'cfg:sim', valor: sim })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'cfg:abas:t1', valor: '{"ext":[{"id":"a1","t":"Notas"}]}' })).status, 200);
const foto = 'data:image/jpeg;base64,' + Buffer.alloc(60000, 3).toString('base64');
const ri = await chamar({ acao: 'salvar', chave: 'img:x1', valor: foto });
assert.match(ri.json.valor, /^\/api\/processos\?arquivo=img%3Ax1&v=\d+$/);   // imagem grande do texto vai para arquivo à parte
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:t1.aba.a1', valor: '<p>Oi</p><img data-img="img:x1" alt="">' })).status, 200);
itens = (await chamar({ acao: 'ler' })).json.itens;
assert.equal(JSON.parse(itens['cfg:sim']).defs.pol.qs[0].c, 1);
assert.equal(itens['img:x1'], ri.json.valor);

assert.equal((await chamar({ acao: 'salvar', chave: '', valor: 'x' })).status, 400);
assert.equal((await chamar({ acao: 'apagar' })).status, 400);

// Quem só vê: grava o próprio progresso e resultado de simulado, mais nada
logar(sessoes, { email: 'Bia@RevendaMais.com.br'.toLowerCase(), papel: 'consultor', permissoes: ['processos'] });
assert.equal((await chamar({ acao: 'salvar', chave: 'vistos:bia-revendamais-com-br', valor: '{"a":1}' })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'vistos:ana-revendamais-com-br', valor: '{}' })).status, 403);
assert.equal((await chamar({ acao: 'salvar', chave: 'res:abc', valor: '{"n":"Bia"}' })).status, 200);
assert.equal((await chamar({ acao: 'salvar', chave: 'res:abc', valor: '' })).status, 403);   // apagar resultado é de quem edita
assert.equal((await chamar({ acao: 'salvar', chave: 'txt:intro', valor: 'mudei' })).status, 403);
for (const chave of ['cfg:sim', 'cfg:onbq', 'cfg:abas:t1', 'cfg:nav', 'img:x2']) assert.equal((await chamar({ acao: 'salvar', chave, valor: '{}' })).status, 403, chave);
assert.equal((await chamar({ acao: 'ler' })).json.itens['txt:intro'], 'Olá, time');
logar(sessoes, { papel: 'sdr', permissoes: ['distribuidor'] });
assert.equal((await chamar({ acao: 'ler' })).status, 403);
assert.equal((await GET(new Request('http://x/api/processos?arquivo=a'))).status, 403);
console.log('ok: api/processos');
