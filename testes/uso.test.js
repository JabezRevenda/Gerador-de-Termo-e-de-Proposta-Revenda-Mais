// Custo da IA (api/_uso.js): grava os números no nome do arquivo e soma lendo só a lista. Rodar: node testes/uso.test.js
import assert from 'node:assert/strict';
const U = await import('../api/_uso.js');

const nomes = [];
U.blob.put = async function (nome) { nomes.push(nome); return {}; };
U.blob.list = async function (op) { return { blobs: nomes.filter(function (n) { return n.startsWith(op.prefix); }).map(function (n) { return { pathname: n }; }), hasMore: false }; };

// 20 mil tokens lidos e 6 mil escritos: 20000 × 4 + 6000 × 20 = 200 mil → US$ 0,20
await U.registrarUso('crm', 'Marina Costa', { entrada: 20000, saida: 6000, cacheLeitura: 0, cacheEscrita: 0 });
await U.registrarUso('teams', 'joao@revendamais.com.br', { entrada: 1000, saida: 500, cacheLeitura: 10000, cacheEscrita: 0 });
await U.registrarUso('crm', '', undefined);   // sem números: não grava
assert.equal(nomes.length, 2);
const lista = await U.listarUso();
assert.equal(lista.length, 2);
const crm = lista.find(function (x) { return x.origem === 'crm'; });
assert.equal(crm.quem, 'marina-costa'); assert.equal(crm.tokensEntrada, 20000); assert.equal(crm.custo.toFixed(4), '0.2000');
const teams = lista.find(function (x) { return x.origem === 'teams'; });
assert.equal(teams.tokensEntrada, 11000); assert.equal(teams.custo.toFixed(4), '0.0160');   // 4000 + 10000 + 2000 (cache a 0,20)

U.blob.put = async function () { throw new Error('caiu'); };
const err = console.error; console.error = function () {};
await U.registrarUso('crm', 'x', { entrada: 1, saida: 1, cacheLeitura: 0, cacheEscrita: 0 });   // não derruba a análise
console.error = err;
console.log('ok: uso da IA');
