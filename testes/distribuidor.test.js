// Teste do api/distribuidor.js com um Blob falso em memória. Rodar: node testes/distribuidor.test.js
import assert from 'node:assert/strict';
import { POST, blob, push } from '../api/distribuidor.js';
push.avisar = async function () {}; push.depois = function () {};   // os avisos têm teste próprio (testes/avisos.test.js)

const mem = new Map();
let n = 0;
const sem = function (e) { return String(e || '').replace(/"/g, ''); };
blob.get = async function (c, op) {
  const arq = mem.get(c);
  if (!arq) return null;
  if (op.ifNoneMatch && sem(op.ifNoneMatch) === arq.etag) return { statusCode: 304, stream: null };
  return { statusCode: 200, stream: new Response(arq.corpo).body, blob: { etag: '"' + arq.etag + '"' } };
};
blob.put = async function (c, corpo, op) {
  const arq = mem.get(c);
  if (arq && !op.allowOverwrite) throw new Error('já existe');
  if (op.ifMatch && (!arq || sem(op.ifMatch) !== arq.etag)) { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; throw e; }
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) });
  return { etag: 'e' + n };   // sem aspas, como a Vercel às vezes devolve
};
async function chamar(corpo) {
  const r = await POST(new Request('http://x/api/distribuidor', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
}
const estado = (h) => ({ redes: [], marketing: [], consultores: [], ultimoConsultor: '', historico: h });

let r = await chamar({ acao: 'ler' });
assert.deepEqual(r.json, { estado: null, etag: null });

// Beatriz cria; Giovana, que ainda não tinha versão, não sobrescreve
r = await chamar({ acao: 'salvar', estado: estado([{ id: 'a' }]) });
assert.equal(r.status, 200); const e1 = r.json.etag;
assert.equal((await chamar({ acao: 'salvar', estado: estado([]) })).status, 409);

// Leitura com a versão atual (com ou sem aspas): nada mudou
assert.deepEqual((await chamar({ acao: 'ler', etag: e1 })).json, { igual: true });
r = await chamar({ acao: 'ler' });
assert.equal(r.json.estado.historico[0].id, 'a');
assert.deepEqual((await chamar({ acao: 'ler', etag: r.json.etag })).json, { igual: true });

// Duas gravações em cima da mesma versão: a segunda leva 409 e precisa reler
assert.equal((await chamar({ acao: 'salvar', etag: r.json.etag, estado: estado([{ id: 'b' }, { id: 'a' }]) })).status, 200);
assert.equal((await chamar({ acao: 'salvar', etag: e1, estado: estado([{ id: 'c' }, { id: 'a' }]) })).status, 409);
assert.equal((await chamar({ acao: 'ler' })).json.estado.historico[0].id, 'b');

assert.equal((await chamar({ acao: 'salvar', etag: 'x', estado: { historico: [] } })).status, 400);
assert.equal((await chamar({ acao: 'apagar' })).status, 400);

// Conversão: a planilha importada fica no servidor para toda a equipe (arquivo à parte do estado da fila)
assert.deepEqual((await chamar({ acao: 'lerConversao' })).json, { conversao: null });
assert.equal((await chamar({ acao: 'salvarConversao', conversao: { data: { leads: 'x' }, cfg: {} } })).status, 400);
assert.equal((await chamar({ acao: 'salvarConversao', conversao: { data: { leads: [{ id: '1', c: 'Ana' }], sheets: [] }, cfg: { internos: ['Ana'], min: 3 } } })).status, 200);
assert.equal((await chamar({ acao: 'lerConversao' })).json.conversao.data.leads[0].c, 'Ana');
console.log('ok: api/distribuidor');
