// Transcrição das ligações (api/transcrever.js) com o Deepgram falso. Rodar: node testes/transcrever.test.js
import assert from 'node:assert/strict';
const T = await import('../api/transcrever.js');
const U = await import('../api/_uso.js');
const { sessoes } = await import('../api/_sessao.js');
const { logar } = await import('./falsos.js');
logar(sessoes, { nome: 'Marina Costa', email: 'marina@x.com', papel: 'consultor', permissoes: ['hub.crm'] });
U.blob.get = async function () { return null; };   // o registro de acessos lê o arquivo do dia
const gravados = [];
U.blob.put = async function (nome) { gravados.push(nome); return {}; };

let ultimo = null, responde = { status: 200, corpo: { metadata: { duration: 125.4 }, results: { utterances: [
  { speaker: 0, transcript: 'Bom dia, aqui é a Marina da Revenda Mais.' }, { speaker: 0, transcript: 'Tem um minuto?' }, { speaker: 1, transcript: 'Tenho, pode falar.' }] } } };
globalThis.fetch = async function (url, op) { ultimo = { url: url, op: op }; return new Response(JSON.stringify(responde.corpo), { status: responde.status }); };
const chamar = async function (corpo, tipo, chave) {
  if (chave === undefined) process.env.DEEPGRAM_API_KEY = 'dg-falsa'; else delete process.env.DEEPGRAM_API_KEY;
  const r = await T.POST(new Request('http://x/api/transcrever?quem=Marina%20Costa', { method: 'POST', body: corpo, headers: { 'content-type': tipo, host: 'x' } }));
  return { status: r.status, json: await r.json() };
};

assert.equal((await chamar('{}', 'application/json', null)).status, 503);   // sem a chave
let r = await chamar(JSON.stringify({ url: 'https://exemplo.com/ligacao.mp4' }), 'application/json');
assert.equal(r.status, 200);
assert.equal(r.json.texto, 'Falante 1: Bom dia, aqui é a Marina da Revenda Mais. Tem um minuto?\nFalante 2: Tenho, pode falar.');
assert.match(ultimo.url, /model=nova-3&language=pt-BR/); assert.equal(ultimo.op.headers.Authorization, 'Token dg-falsa');
assert.equal(JSON.parse(ultimo.op.body).url, 'https://exemplo.com/ligacao.mp4');
await new Promise(function (ok) { setTimeout(ok, 20); });
assert.match(gravados[0], /_transcricao_125_0_0_0_marina-costa_deepgram-nova-3\.txt$/);   // custo: segundos de áudio

r = await chamar(new Uint8Array([1, 2, 3]), 'audio/wav');   // trecho cortado no navegador
assert.equal(r.status, 200); assert.equal(ultimo.op.headers['Content-Type'], 'audio/wav');
assert.equal((await chamar(JSON.stringify({ url: 'ftp://x' }), 'application/json')).status, 400);
assert.equal((await chamar('x', 'text/plain')).status, 400);
responde = { status: 400, corpo: { err_msg: 'could not fetch' } };
r = await chamar(JSON.stringify({ url: 'https://drive.com/privado' }), 'application/json');
assert.equal(r.status, 400); assert.match(r.json.erro, /sem pedir login/);
responde = { status: 401, corpo: {} };
assert.match((await chamar(new Uint8Array([1]), 'audio/wav')).json.erro, /inválida/);

// Painel: transcrição conta por minuto
U.blob.list = async function () { return { blobs: gravados.map(function (n) { return { pathname: n }; }), hasMore: false }; };
const uso = (await U.listarUso())[0];
assert.equal(uso.segundos, 125); assert.equal(uso.entrada, 0); assert.equal(uso.custo.toFixed(4), (125 / 60 * 0.0043).toFixed(4));
console.log('ok: api/transcrever');
