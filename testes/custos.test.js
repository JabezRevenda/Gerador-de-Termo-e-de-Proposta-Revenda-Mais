// Painel de custos (api/custos.js) com Blob e Banco Central falsos. Rodar: node testes/custos.test.js
import assert from 'node:assert/strict';
const U = await import('../api/_uso.js');
const { POST } = await import('../api/custos.js');
const { sessoes } = await import('../api/_sessao.js');
const { logar } = await import('./falsos.js');
logar(sessoes, { papel: 'consultor', permissoes: ['hub.crm'] });
assert.equal((await POST(new Request('http://x/api/custos', { method: 'POST', body: '{}', headers: { host: 'x' } }))).status, 403);
logar(sessoes, { papel: 'gestor', permissoes: ['custos'] });
U.blob.list = async function () { return { blobs: [{ pathname: 'uso/2026-11/1796000000000_crm_20000_5000_0_0_ana_claude-sonnet-5-5.txt' }], hasMore: false }; };
globalThis.fetch = async function () { return new Response(JSON.stringify({ value: [{ cotacaoVenda: 5.5, dataHoraCotacao: '2026-11-27 13:00:00' }] })); };
let r = await POST(new Request('http://x/api/custos', { method: 'POST', body: '{}', headers: { host: 'x' } }));
let j = await r.json();
assert.equal(r.status, 200); assert.equal(j.uso[0].custo.toFixed(2), '0.09'); assert.equal(j.dolar.valor, 5.5); assert.ok(j.precos['claude-sonnet-5-5']);
r = await POST(new Request('http://x/api/custos', { method: 'POST', body: '{}', headers: { host: 'x', origin: 'https://outro.site' } }));
assert.equal(r.status, 403);
globalThis.fetch = async function () { throw new Error('sem rede'); };   // BC fora do ar: segue em dólar
j = await (await POST(new Request('http://x/api/custos', { method: 'POST', body: '{}', headers: { host: 'x' } }))).json();
assert.equal(j.dolar, null); assert.equal(j.uso.length, 1);
console.log('ok: api/custos');
