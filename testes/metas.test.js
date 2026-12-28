// Teste das metas do time: api/_metas.js (chamado pelo api/controle.js) e as contas e a leitura das planilhas de metas.js.
// Nomes e lojas inventados. Rodar: node testes/metas.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { mock } from 'node:test';
import { POST, blob, registro } from '../api/controle.js';
import { sessoes, banco } from '../api/_sessao.js';
import { LINHAS, REGRAS, VERSAO, CAMINHO, caminhoLinhas, comparar } from '../api/_metas.js';
import { bancoEmMemoria, logar } from './falsos.js';

const hoje = function (d) { mock.timers.setTime(Date.parse(d + 'T15:00:00Z')); };
mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T15:00:00Z') });   // o comercial só vê o mês atual: o teste não pode depender do dia

const mem = new Map();
let n = 0, atrapalhar = null;   // atrapalhar: roda uma vez, no meio de uma gravação (outra pessoa salvando junto)
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  if (atrapalhar && c === CAMINHO) { const f = atrapalhar; atrapalhar = null; await f(); }
  const v = mem.get(c), falha = function () { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; return e; };
  if (v && !op.allowOverwrite) throw falha();
  if (op.ifMatch && (!v || v.etag !== op.ifMatch)) throw falha();
  const etag = 'e' + (++n);
  mem.set(c, { corpo: corpo, etag: etag });
  return { etag: etag };
};
const eventos = [];
registro.depois = function () {};
registro.registrar = function (req, quem, ferramenta, textos) { eventos.push([ferramenta].concat(textos)); };

bancoEmMemoria(banco);
const usuario = async function (nome, email, papel, permissoes) { return banco.criar({ nome: nome, email: email, papel: papel, permissoes: permissoes || ['hub.controle'] }); };
const gestor = await usuario('Gestora Teste', 'gestora@x.com', 'gestor', ['gestao']);
const bia = await usuario('Bia Moura', 'bia@x.com', 'consultor'), caio = await usuario('Caio Prado', 'caio@x.com', 'externo');
await usuario('Sdr Teste', 'sdr@x.com', 'sdr');
const chamar = async function (quem, corpo) {
  logar(sessoes, quem);
  const r = await POST(new Request('http://x/api/controle', { method: 'POST', body: JSON.stringify(Object.assign({ v: VERSAO }, corpo)) }));
  return { status: r.status, json: await r.json() };
};
const gravar = async function (corpo) { return chamar(gestor, Object.assign({ acao: 'metas-gravar' }, corpo)); };

/* ---------- Quem pode ---------- */
assert.equal((await chamar(null, { acao: 'metas-ler' })).status, 401);
for (const quem of [bia, caio]) for (const acao of ['metas-ler', 'metas-gravar']) assert.equal((await chamar(quem, { acao: acao })).status, 403);
assert.equal((await chamar({ nome: 'X', email: 'x@x.com', papel: 'personalizado', permissoes: ['processos'] }, { acao: 'metas-minhas' })).status, 403);

/* ---------- O time vem de Usuários ---------- */
let r = await chamar(gestor, { acao: 'metas-ler' });
assert.equal(r.status, 200);
assert.deepEqual(r.json.pessoas.map(function (p) { return [p.id, p.grupo]; }), [['bia-moura', 'interno'], ['caio-prado', 'externo']]);   // gestor e SDR não entram sozinhos
assert.deepEqual(r.json.logins.map(function (u) { return u.email; }), ['gestora@x.com', 'sdr@x.com']);
assert.equal(mem.size, 0);   // só ler não grava nada

/* ---------- Planilhas, nomes e metas de uma vez ---------- */
const linha = function (r_, d, c) { return { c: c, l: 'Loja ' + c, r: r_, d: d, x: 'Plano' }; };
r = await gravar({
  novos: [{ ref: 'dora', nome: 'Dora Lins', grupo: 'externo' }],
  nomes: { 'BIA': 'bia-moura', 'BIA MOURA': 'bia-moura', 'CAIO - BH': 'caio-prado', 'DORA': 'novo:dora', 'FULANO': '' },
  meses: { '2026-12': { 'bia-moura': { meta: { novas: 10, ia: 1, renov: 5, reun: 20 }, real: { renov: 5 } }, 'novo:dora': { meta: { novas: 4 }, pesos: { novas: 100, ia: 0, renov: 0, reun: 0 } } } },
  planilhas: [
    { tipo: 'vendas', mes: '2026-12', arquivo: 'v.xlsx', linhas: [linha('BIA MOURA', '2026-12-02', '1'), linha('BIA', '2026-12-03', '2'), linha('DORA', '2026-12-04', '3'), linha('FULANO', '2026-12-04', '4'), linha('SICRANO', '2026-12-05', '5')] },
    { tipo: 'reunioes', mes: '2026-12', arquivo: 'r.xlsx', linhas: [linha('BIA', '2026-12-02', '1'), linha('BIA', '2026-12-02', '1'), linha('BIA', '2026-12-09', '1'), linha('CAIO - BH', '2026-12-10', '9')] }
  ]
});
assert.equal(r.status, 200, r.json.erro);
let dez = r.json.meses['2026-12'];
assert.deepEqual(dez['bia-moura'].real, { novas: 2, ia: 0, renov: 5, reun: 3 });   // dois nomes na planilha, a mesma pessoa
assert.deepEqual(dez['bia-moura'].pesos, { novas: 50, ia: 10, renov: 20, reun: 20 });
assert.equal(dez['dora-lins'].real.novas, 1); assert.equal(dez['dora-lins'].pesos.novas, 100);
assert.equal(dez['caio-prado'].real.reun, 1); assert.equal(dez['caio-prado'].lido.novas, 0);   // tem planilha e não vendeu: 0, não vazio
assert.deepEqual(r.json.ate['2026-12'], { novas: '2026-12-05', reun: '2026-12-10' });
assert.equal(r.json.nomes.fulano, ''); assert.equal(r.json.nomes.sicrano, undefined);
assert.equal(eventos[0][0], 'gestao'); assert.ok(eventos[0].some(function (t) { return /Subiu a planilha de vendas de dez\/2026: 5 novas, 5 no mês/.test(t); }));

// A mesma loja no mesmo dia pode contar uma vez só
r = await gravar({ regras: { repetida: 'uma' } });
assert.equal(r.json.meses['2026-12']['bia-moura'].real.reun, 2);
await gravar({ regras: { repetida: 'todas' } });

// O que a gestão digita vale mais do que a planilha; apagar volta para a planilha
r = await gravar({ meses: { '2026-12': { 'bia-moura': { real: { novas: 7 } } } } });
assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 7); assert.equal(r.json.meses['2026-12']['bia-moura'].lido.novas, 2);
r = await gravar({ meses: { '2026-12': { 'bia-moura': { real: { novas: '' } } } } });
assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 2);

// A gestão sobe o relatório do mês inteiro de novo: compara, soma só o que veio a mais e não tira nada
const reun = [linha('BIA', '2026-12-02', '1'), linha('BIA', '2026-12-02', '1'), linha('BIA', '2026-12-09', '1'), linha('CAIO - BH', '2026-12-10', '9')];
const subir = function (tipo, linhas, extra) { return Object.assign({ planilhas: [Object.assign({ tipo: tipo, mes: '2026-12', arquivo: 'x.xlsx', linhas: linhas }, extra)] }); };
const confere = async function (tipo, linhas) { const x = await chamar(gestor, Object.assign({ acao: 'metas-conferir' }, subir(tipo, linhas))); assert.equal(x.status, 200, x.json.erro); return x.json.planilhas[0]; };
assert.equal((await chamar(bia, Object.assign({ acao: 'metas-conferir' }, subir('reunioes', reun)))).status, 403);
r = await gravar(subir('reunioes', reun));   // a mesma planilha: nada novo, nada muda (nem as repetidas dela)
assert.deepEqual(r.json.entraram, [{ tipo: 'reunioes', mes: '2026-12', novas: 0 }]);
assert.equal(r.json.meses['2026-12']['bia-moura'].real.reun, 3); assert.equal(r.json.planilhas['2026-12'].reunioes.linhas, 4);
const mais = reun.concat([linha('BIA MOURA', '2026-12-15', '7'), linha('CAIO - BH', '2026-12-16', '8')]), foto = JSON.stringify([...mem]);
assert.deepEqual(await confere('reunioes', mais), { tipo: 'reunioes', mes: '2026-12', novas: 2, ja: 4, total: 6, ficaram: 0, quais: [] });
assert.equal(JSON.stringify([...mem]), foto);   // conferir não grava
r = await gravar(subir('reunioes', mais));
assert.equal(r.json.entraram[0].novas, 2); assert.equal(r.json.meses['2026-12']['bia-moura'].real.reun, 4); assert.equal(r.json.meses['2026-12']['caio-prado'].real.reun, 2); assert.equal(r.json.ate['2026-12'].reun, '2026-12-16');
// O nome mudou de jeito na planilha, mas é a mesma pessoa, loja e dia: não conta de novo
r = await gravar(subir('reunioes', mais.map(function (l) { return l.r === 'BIA' ? Object.assign({}, l, { r: 'Bia Moura' }) : l; })));
assert.equal(r.json.entraram[0].novas, 0); assert.equal(r.json.meses['2026-12']['bia-moura'].real.reun, 4);
// Veio uma planilha com menos linhas: as que faltam continuam contando, a não ser que a gestão mande tirar
let q = await confere('vendas', [linha('BIA', '2026-12-11', '8')]);
assert.deepEqual([q.novas, q.ja, q.total, q.ficaram], [1, 0, 6, 5]); assert.equal(q.quais[0].l, 'Loja 1');
r = await gravar(subir('vendas', [linha('BIA', '2026-12-11', '8')]));
assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 3); assert.equal(r.json.meses['2026-12']['bia-moura'].real.reun, 4);
// Corrigiu à mão e depois entrou coisa nova: soma por cima da correção
await gravar({ meses: { '2026-12': { 'bia-moura': { real: { novas: 5 } } } } });
r = await gravar(subir('vendas', [linha('BIA', '2026-12-11', '8'), linha('BIA', '2026-12-12', '10')]));
assert.equal(r.json.meses['2026-12']['bia-moura'].lido.novas, 4); assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 6);
await gravar({ meses: { '2026-12': { 'bia-moura': { real: { novas: '' } } } } });
r = await gravar(subir('vendas', [linha('BIA', '2026-12-11', '8')], { trocar: true }));
assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 1); assert.equal(r.json.planilhas['2026-12'].vendas.linhas, 1);
// Digitado antes de existir planilha: vale o maior dos dois, sem somar em dobro
await gravar({ meses: { '2026-10': { 'bia-moura': { meta: { novas: 8 }, real: { novas: 2 } } } } });
const out = [1, 2, 3].map(function (n) { return Object.assign(linha('BIA', '2026-10-0' + n, String(n))); });
r = await gravar({ planilhas: [{ tipo: 'vendas', mes: '2026-10', arquivo: 'o.xlsx', linhas: out }] });
assert.equal(r.json.meses['2026-10']['bia-moura'].real.novas, 3);
// Duas pessoas subindo juntas: as novas das duas entram
atrapalhar = function () { return gravar({ planilhas: [{ tipo: 'vendas', mes: '2026-10', arquivo: 'o.xlsx', linhas: out.concat([linha('BIA', '2026-10-08', '20')]) }] }); };
r = await gravar({ planilhas: [{ tipo: 'vendas', mes: '2026-10', arquivo: 'o.xlsx', linhas: out.concat([linha('BIA', '2026-10-09', '21')]) }] });
assert.equal(r.json.entraram[0].novas, 1); assert.equal(r.json.meses['2026-10']['bia-moura'].real.novas, 5);

// Importação: soVazios não troca o que já foi lançado
r = await gravar({ soVazios: true, meses: { '2026-12': { 'bia-moura': { meta: { novas: 99 } } }, '2026-11': { 'bia-moura': { meta: { novas: 8 }, real: { novas: 6 } } } } });
assert.equal(r.json.meses['2026-12']['bia-moura'].meta.novas, 10);
r = await gravar({ soVazios: true, meses: { '2026-12': { 'bia-moura': { real: { novas: 50 } } }, '2026-11': {} } });
assert.equal(r.json.meses['2026-12']['bia-moura'].real.novas, 1);   // nem passa por cima do que veio da planilha
assert.equal(r.json.meses['2026-11']['bia-moura'].real.novas, 6);

/* ---------- Tudo ou nada ---------- */
const antes = JSON.stringify([...mem]);
for (const ruim of [
  { meses: { '2026-12': { 'bia-moura': { meta: { novas: -1 } } } } }, { meses: { '2026-13': {} } }, { meses: { '2026-12': { 'nao-existe': {} } } }, { regras: { amarelo: 120 } }, { regras: { tetos: { reun: 50 } } },
  { novos: [{ email: 'ninguem@x.com' }] }, { planilhas: [{ tipo: 'vendas', mes: '2026-12', linhas: [linha('BIA', '2026-11-30', '1')] }] }, { planilhas: [{ tipo: 'custos', mes: '2026-12', linhas: [] }] },
  { planilhas: [{ tipo: 'vendas', mes: '2026-12', linhas: [linha('BIA', '2026-12-30', '1')] }], nomes: { BIA: 'nao-existe' } }
]) assert.equal((await gravar(ruim)).status, 400, JSON.stringify(ruim));
assert.equal(JSON.stringify([...mem]), antes);

// Duas pessoas da gestão salvando juntas: as duas mudanças ficam
atrapalhar = function () { return gravar({ meses: { '2026-12': { 'dora-lins': { meta: { novas: 6 } } } } }); };
r = await gravar({ meses: { '2026-12': { 'bia-moura': { real: { ia: 1 } } } } });
assert.equal(r.json.meses['2026-12']['dora-lins'].meta.novas, 6); assert.equal(r.json.meses['2026-12']['bia-moura'].real.ia, 1);

/* ---------- Cada um vê só a sua ---------- */
r = await chamar(bia, { acao: 'metas-minhas', id: 'dora-lins' });
assert.equal(r.json.pessoa.id, 'bia-moura'); assert.deepEqual(Object.keys(r.json).sort(), ['ate', 'hoje', 'meses', 'pessoa', 'regras']);
assert.equal(r.json.meses['2026-12'].real.novas, 1); assert.ok(!JSON.stringify(r.json).includes('ora'), 'nada de outra pessoa');
r = await chamar(bia, { acao: 'metas-linhas', mes: '2026-12' });
assert.equal(r.json.vendas.length, 1); assert.equal(r.json.reunioes.length, 4); assert.equal(r.json.reunioes[0].r, undefined);
assert.equal((await chamar(bia, { acao: 'metas-linhas', mes: '2026-12', id: 'dora-lins' })).status, 400);
assert.equal((await chamar(gestor, { acao: 'metas-linhas', mes: '2026-12', id: 'caio-prado' })).json.reunioes.length, 2);
assert.equal((await chamar(gestor, { acao: 'metas-minhas' })).json.pessoa, null);   // não está no time
// Só o mês atual: os outros meses, nem os dela, só a gestão vê
r = await chamar(bia, { acao: 'metas-minhas' });
assert.deepEqual([Object.keys(r.json.meses), Object.keys(r.json.ate)], [['2026-12'], ['2026-12']]);
assert.ok((await chamar(gestor, { acao: 'metas-ler' })).json.meses['2026-10']['bia-moura']);
assert.equal((await chamar(bia, { acao: 'metas-linhas', mes: '2026-10' })).status, 403);
assert.equal((await chamar(gestor, { acao: 'metas-linhas', mes: '2026-10', id: 'bia-moura' })).json.vendas.length, 5);
hoje('2027-01-04');   // virou o mês: dezembro sai da tela dela
assert.deepEqual((await chamar(bia, { acao: 'metas-minhas' })).json.meses, {}); assert.equal((await chamar(bia, { acao: 'metas-linhas', mes: '2026-12' })).status, 403);
hoje('2026-12-22');

/* ---------- Tirar um indicador só de uma pessoa ---------- */
const pesosDe = function (x, m, id) { return x.json.meses[m][id].pesos; };
eventos.length = 0;
r = await gravar({ meses: { '2026-12': { 'bia-moura': { pesos: { novas: 62.5, ia: 12.5, renov: 25, reun: 0 } } } } });
assert.deepEqual(pesosDe(r, '2026-12', 'bia-moura'), { novas: 62.5, ia: 12.5, renov: 25, reun: 0 });
assert.deepEqual(pesosDe(r, '2026-10', 'bia-moura'), { novas: 50, ia: 10, renov: 20, reun: 20 });   // os meses de antes não mudam
assert.deepEqual(pesosDe(r, '2026-12', 'caio-prado'), { novas: 50, ia: 10, renov: 20, reun: 20 });   // nem as outras pessoas
assert.match(JSON.stringify(eventos), /Bia Moura em dez\/2026: .*tirou Reuniões/);
assert.equal((await chamar(bia, { acao: 'metas-minhas' })).json.meses['2026-12'].pesos.reun, 0);
// Continua sem o indicador nos meses seguintes, até a gestão mudar
r = await gravar({ meses: { '2027-01': { 'bia-moura': { meta: { novas: 9 } } }, '2027-02': { 'bia-moura': { meta: { novas: 9 } } } } });
assert.equal(pesosDe(r, '2027-01', 'bia-moura').reun, 0);
eventos.length = 0;
r = await gravar({ meses: { '2027-02': { 'bia-moura': { pesos: { novas: 50, ia: 10, renov: 20, reun: 20 } } } } });
assert.deepEqual([pesosDe(r, '2027-01', 'bia-moura').reun, pesosDe(r, '2027-02', 'bia-moura').reun], [0, 20]); assert.match(JSON.stringify(eventos), /voltou com Reuniões \(peso 20\)/);
// Mudou um peso só: o mês guarda os quatro, e mexer num mês de antes não desfaz a soma dele
r = await gravar({ meses: { '2027-01': { 'bia-moura': { pesos: { novas: 60, renov: 27.5 } } } } });
r = await gravar({ meses: { '2026-12': { 'bia-moura': { pesos: { novas: 50, ia: 10, renov: 20, reun: 20 } } } } });
assert.deepEqual(pesosDe(r, '2027-01', 'bia-moura'), { novas: 60, ia: 12.5, renov: 27.5, reun: 0 });
assert.equal((await gravar({ meses: { '2026-12': { 'bia-moura': { pesos: { novas: 0, ia: 0, renov: 0, reun: 0 } } } } })).status, 400);
// Sem o indicador só num mês: no seguinte ele volta, com os pesos de antes
const P4_ = { novas: 50, ia: 10, renov: 20, reun: 20 }, semReun_ = { novas: 62.5, ia: 12.5, renov: 25, reun: 0 }, noMes = async function (id, m, c_) { const x = await gravar({ meses: { [m]: { [id]: c_ } } }); assert.equal(x.status, 200, x.json.erro); return x; };
await noMes('caio-prado', '2027-01', { meta: { reun: 15 } });
eventos.length = 0;
r = await noMes('caio-prado', '2026-12', { pesos: semReun_, depois: P4_ });
assert.deepEqual([pesosDe(r, '2026-12', 'caio-prado'), pesosDe(r, '2027-01', 'caio-prado')], [semReun_, P4_]);
assert.deepEqual([r.json.meses['2026-12']['caio-prado'].depois, r.json.meses['2026-12']['caio-prado'].proprio, r.json.meses['2027-01']['caio-prado'].proprio], [P4_, true, undefined]);
assert.match(JSON.stringify(eventos), /Caio Prado em dez\/2026: .*tirou Reuniões, só neste mês; nos próximos, Lojas novas 50, IA 10, Renovações 20, Reuniões 20/);
const doCaio = (await chamar(caio, { acao: 'metas-minhas' })).json.meses;   // a pessoa vê o mês atual sem a linha, e nada do que vem depois
assert.deepEqual([Object.keys(doCaio), doCaio['2026-12'].pesos.reun, doCaio['2026-12'].depois, doCaio['2026-12'].proprio], [['2026-12'], 0, undefined, undefined]);
// Dali em diante: passa para os próximos; e o contrário, dezembro sem e janeiro com, sem mexer em dezembro
r = await noMes('caio-prado', '2026-12', { pesos: semReun_ }); assert.equal(pesosDe(r, '2027-01', 'caio-prado').reun, 0); assert.equal(r.json.meses['2026-12']['caio-prado'].depois, undefined);
r = await noMes('caio-prado', '2026-12', { pesos: semReun_, depois: P4_ }); assert.deepEqual([pesosDe(r, '2026-12', 'caio-prado').reun, pesosDe(r, '2027-01', 'caio-prado').reun], [0, 20]);
// Mudar só a meta não desfaz a escolha; pesos inválidos para os próximos não entram
r = await noMes('caio-prado', '2026-12', { meta: { novas: 8 } }); assert.equal(pesosDe(r, '2027-01', 'caio-prado').reun, 20);
for (const x of [{ novas: 0, ia: 0, renov: 0, reun: 0 }, { novas: 'x' }]) assert.equal((await gravar({ meses: { '2026-12': { 'caio-prado': { pesos: semReun_, depois: x } } } })).status, 400);
await noMes('caio-prado', '2026-12', { pesos: P4_ }); await noMes('caio-prado', '2027-01', { meta: { reun: '' } });
// Trocar o próprio nome no perfil não abre a calculadora de outra pessoa: a ligação é pelo e-mail
const esperto = await usuario('Dora Lins', 'esperto@x.com', 'consultor');
r = await chamar(esperto, { acao: 'metas-minhas' });
assert.notEqual(r.json.pessoa.id, 'dora-lins'); assert.deepEqual(r.json.meses, {});
await banco.apagar(esperto.id);
// ...e a gestão liga a pessoa ao login dela
const dora = await usuario('Dora Lins', 'dora@x.com', 'consultor');
r = await gravar({ pessoas: { 'dora-lins': { email: 'dora@x.com' } } });
assert.deepEqual(r.json.pessoas.filter(function (p) { return p.nome === 'Dora Lins'; }).map(function (p) { return [p.id, p.email, p.grupo]; }), [['dora-lins-2', 'dora@x.com', 'interno']]);   // o papel manda no grupo
assert.equal((await chamar(dora, { acao: 'metas-minhas' })).json.meses['2026-12'].meta.novas, 6);
// Fora do painel: a pessoa não vê; login desativado: fica marcado, sem perder os meses
await gravar({ pessoas: { 'dora-lins-2': { situacao: 'fora' } } });
assert.equal((await chamar(dora, { acao: 'metas-minhas' })).json.pessoa, null);
await banco.mudar(caio.id, { ativo: false });
r = await chamar(gestor, { acao: 'metas-ler' });
assert.equal(r.json.pessoas.find(function (p) { return p.id === 'caio-prado'; }).semLogin, true); assert.ok(r.json.meses['2026-12']['caio-prado']);
assert.ok(mem.has(caminhoLinhas('2026-12', 'vendas')));

/* ---------- O time vem de Usuários: interno e externo não dependem do papel ---------- */
const grupoDe = function (x, nome) { const p = x.json.pessoas.find(function (y) { return y.nome === nome; }); return p && !p.naoVende ? p.grupo : null; };
const chefe = await usuario('Chefe Vendas', 'chefe@x.com', 'admin', ['comercial.interno']), leo = await usuario('Leo Souza', 'leo@x.com', 'personalizado', ['hub.controle']);
await usuario('Fer Rocha', 'fer@x.com', 'consultor', ['hub.controle', 'comercial.externo']);
r = await chamar(gestor, { acao: 'metas-ler' });
assert.deepEqual([grupoDe(r, 'Chefe Vendas'), grupoDe(r, 'Fer Rocha'), grupoDe(r, 'Leo Souza')], ['interno', 'externo', null]);
assert.ok(r.json.logins.some(function (u) { return u.email === 'leo@x.com'; }));   // quem ficou de fora aparece para a gestão incluir
// Mudar no painel muda em Usuários, só a marca: papel e permissões ficam como estão
r = await gravar({ novos: [{ ref: 'l', email: 'leo@x.com', grupo: 'interno' }], nomes: { 'LEO - MATRIZ': 'novo:l' } });
assert.equal(grupoDe(r, 'Leo Souza'), 'interno');
let u = await banco.porId(leo.id);
assert.deepEqual([u.papel, u.permissoes], ['personalizado', ['hub.controle', 'comercial.interno']]);
const idLeo = r.json.pessoas.find(function (p) { return p.email === 'leo@x.com'; }).id;
r = await gravar({ pessoas: { [idLeo]: { grupo: 'externo' } } });
assert.equal(grupoDe(r, 'Leo Souza'), 'externo'); assert.deepEqual((await banco.porId(leo.id)).permissoes, ['hub.controle', 'comercial.externo']);
// Deixou de ser comercial em Usuários: sai do time e não vê mais a calculadora
await banco.mudar(leo.id, { permissoes: ['hub.controle', 'comercial.nao'] });
assert.equal(grupoDe(await chamar(gestor, { acao: 'metas-ler' }), 'Leo Souza'), null);
assert.equal((await chamar(await banco.porId(leo.id), { acao: 'metas-minhas' })).json.pessoa, null);
// Quem veio da calculadora antiga (sem usuário) é ligado ao administrador que também vende: junta tudo numa pessoa só
const outro = await usuario('Nina Prado Reis', 'nina@x.com', 'gestor', ['gestao']);
r = await gravar({ novos: [{ ref: 'n', nome: 'Nina', grupo: 'interno' }], meses: { '2026-12': { 'novo:n': { meta: { novas: 7 } } } } });
r = await gravar({ pessoas: { nina: { email: 'nina@x.com' } } });
assert.equal(r.json.pessoas.filter(function (p) { return /^Nina/.test(p.nome); }).length, 1); assert.equal(grupoDe(r, 'Nina Prado Reis'), 'interno'); assert.equal(r.json.meses['2026-12'].nina.meta.novas, 7);
// Nome antigo que é alguém que já está no time: fica o usuário, com o que ele já tinha; o que falta vem do nome antigo, inclusive o nome na planilha
await usuario('Malu', 'malu@x.com', 'consultor');
r = await gravar({ novos: [{ ref: 'm', nome: 'Maria Luz', grupo: 'externo' }], nomes: { 'MARIA LUZ - SUL': 'novo:m' }, meses: { '2026-11': { 'novo:m': { meta: { novas: 4 }, real: { novas: 3 } } }, '2026-12': { 'novo:m': { meta: { novas: 5, ia: 1 } }, malu: { meta: { novas: 9 } } } } });
r = await gravar({ pessoas: { 'maria-luz': { email: 'malu@x.com' } }, meses: { '2026-12': { 'maria-luz': { real: { ia: 1 } } } } });
assert.deepEqual(r.json.pessoas.filter(function (p) { return /^Mal|^Maria/.test(p.nome); }).map(function (p) { return [p.id, p.nome, p.grupo]; }), [['malu', 'Malu', 'interno']]);
assert.deepEqual([r.json.meses['2026-11'].malu.real.novas, r.json.meses['2026-12'].malu.meta, r.json.meses['2026-12'].malu.real.ia], [3, { novas: 9, ia: 1, renov: 0, reun: 0 }, 1]);
assert.equal(r.json.nomes['maria luz - sul'], 'malu'); assert.ok(!r.json.meses['2026-12']['maria-luz']);
assert.deepEqual((await banco.porId(outro.id)).permissoes, ['gestao', 'comercial.interno']);
// Erro no pedido não muda ninguém em Usuários
assert.equal((await gravar({ pessoas: { nina: { grupo: 'externo' } }, nomes: { X: 'nao-existe' } })).status, 400); assert.deepEqual((await banco.porId(outro.id)).permissoes, ['gestao', 'comercial.interno']);

/* ---------- A planilha de IA ---------- */
const ia = function (r_, d, c_, fim) { return Object.assign({ c: c_, l: 'Loja ' + c_, r: r_, d: d, x: fim ? 'cancelada' : '' }, fim ? { fim: fim } : {}); };
const iaDe = function (x, id) { return x.json.meses['2026-12'][id].real.ia; };
const lote = [ia('MALU', '2026-12-02', 'i1'), ia('MALU', '2026-12-03', 'i2', '2026-12-09'), ia('MALU', '2026-12-04', 'i3', 'sim'), ia('MALU', '2026-12-05', 'i4', '2027-01-08'), ia('SEM DONO', '2026-12-05', 'i5')];
await gravar({ nomes: { MALU: 'malu' }, meses: { '2026-12': { malu: { real: { ia: '' } } } } });
let conf = await confere('ia', lote);
assert.deepEqual([conf.novas, conf.total, conf.contam, conf.fora], [5, 5, 3, [1, 2]]);
assert.equal((await confere('vendas', [linha('BIA', '2026-12-28', '90')])).fora, undefined);
r = await gravar(subir('ia', lote));
assert.equal(r.status, 200, r.json.erro); assert.deepEqual(r.json.entraram, [{ tipo: 'ia', mes: '2026-12', novas: 5, mudou: false }]);
assert.equal(iaDe(r, 'malu'), 2);   // a cancelada no mesmo mês (ou sem data) não conta; a cancelada depois continua contando
assert.equal(r.json.ate['2026-12'].ia, '2026-12-05'); assert.equal(r.json.meses['2026-12']['bia-moura'].lido.ia, 0); assert.equal(iaDe(r, 'bia-moura'), 1);   // não está na planilha; o que a gestão tinha lançado fica
assert.ok(eventos[eventos.length - 1].some(function (t) { return /Subiu a planilha de IA de dez\/2026: 5 novas, 5 no mês, 2 canceladas não contam/.test(t); }));
// As outras duas opções da regra, sem subir de novo
assert.equal(iaDe(await gravar({ regras: { iaCancelada: 'nunca' } }), 'malu'), 1); assert.equal(iaDe(await gravar({ regras: { iaCancelada: 'sempre' } }), 'malu'), 4);
assert.equal((await gravar({ regras: { iaCancelada: 'xis' } })).json.regras.iaCancelada, 'mes');
// A mesma planilha de novo não soma; a que cancelou depois sai da conta, e uma nova entra
r = await gravar(subir('ia', lote)); assert.deepEqual(r.json.entraram, [{ tipo: 'ia', mes: '2026-12', novas: 0, mudou: false }]); assert.equal(iaDe(r, 'malu'), 2);
lote[0] = ia('MALU', '2026-12-02', 'i1', '2026-12-20');
r = await gravar(subir('ia', lote)); assert.deepEqual(r.json.entraram, [{ tipo: 'ia', mes: '2026-12', novas: 0, mudou: true }]); assert.equal(iaDe(r, 'malu'), 1);
// Digitar corrige, e a planilha soma por cima; apagar volta para a planilha
r = await gravar({ meses: { '2026-12': { malu: { real: { ia: 5 } } } } }); assert.equal(iaDe(r, 'malu'), 5);
r = await gravar(subir('ia', lote.concat([ia('MALU', '2026-12-21', 'i6')]))); assert.equal(iaDe(r, 'malu'), 6);
r = await gravar({ meses: { '2026-12': { malu: { real: { ia: '' } } } } }); assert.equal(iaDe(r, 'malu'), 2);
// O comercial confere as dele, com as que não contam marcadas
const daMalu = (await chamar({ nome: 'Malu', email: 'malu@x.com', papel: 'consultor', permissoes: ['hub.controle'] }, { acao: 'metas-linhas', mes: '2026-12' })).json;
assert.deepEqual(daMalu.ia.map(function (l) { return [l.c, l.x]; }), [['i1', 'cancelada (não conta)'], ['i2', 'cancelada (não conta)'], ['i3', 'cancelada (não conta)'], ['i4', 'cancelada'], ['i6', '']]);

/* ---------- Substituir e apagar ---------- */
const nov = { novas: 1 }, umaIA = [ia('MALU', '2026-12-10', 'z1')];
await gravar({ meses: { '2026-12': { malu: { real: { ia: 7, renov: 3 } } } } });
// Substituir: sai o que estava e a correção à mão daquele indicador; o resto do mês fica
r = await gravar(subir('ia', umaIA, { substituir: true }));
assert.deepEqual([iaDe(r, 'malu'), r.json.planilhas['2026-12'].ia.linhas, r.json.meses['2026-12'].malu.real.renov], [1, 1, 3]); assert.equal(r.json.meses['2026-12'].malu.meta.novas, 9);
assert.equal(r.json.meses['2026-12']['bia-moura'].ajuste.ia, undefined);
// Apagar uma planilha de um mês: some do painel e da calculadora, as outras e os outros meses ficam
const vendasDez = r.json.planilhas['2026-12'].vendas.linhas;
r = await gravar({ zerar: { meses: ['2026-12'], planilhas: ['ia'], real: ['ia'] } });
assert.equal(r.status, 200, r.json.erro); assert.equal(r.json.planilhas['2026-12'].ia, undefined); assert.equal(iaDe(r, 'malu'), 0); assert.equal(r.json.planilhas['2026-12'].vendas.linhas, vendasDez);
assert.ok(eventos[eventos.length - 1].some(function (t) { return t === 'Apagou a planilha de IA e o realizado lançado à mão em IA de dez/2026'; }));
r = await gravar(subir('ia', umaIA)); assert.equal(r.json.entraram[0].novas, 1); assert.equal(iaDe(r, 'malu'), 1);   // subir de novo conta como nova
// Pedido errado ou de quem não pode não apaga nada
const antesDe = JSON.stringify(mem.get('gestao/metas.json'));
for (const z of [{ meses: ['2026-13'], metas: true }, { planilhas: ['ia'] }, { meses: [], real: ['ia'] }]) assert.equal((await gravar({ zerar: z })).status, 400);
assert.equal((await chamar(bia, { acao: 'metas-gravar', zerar: { meses: 'todos', metas: true } })).status, 403);
assert.equal(JSON.stringify(mem.get('gestao/metas.json')), antesDe);
// Zerar um mês inteiro, com as metas: novembro continua
r = await gravar({ novos: [{ ref: 'a', nome: 'Nome Antigo', grupo: 'interno' }], meses: { '2026-11': { malu: { real: { novas: 3 } }, 'novo:a': { meta: nov } } } });
r = await gravar({ zerar: { meses: ['2026-12'], planilhas: ['vendas', 'reunioes', 'ia'], real: Object.keys(LINHAS), metas: true } });
assert.equal(r.json.meses['2026-12'], undefined); assert.equal(r.json.planilhas['2026-12'], undefined); assert.equal(r.json.meses['2026-11'].malu.real.novas, 3); assert.equal(r.json.nomes.malu, 'malu');
// Zerar tudo: ficam o time de Usuários e as regras; a próxima planilha começa do zero
r = await gravar({ regras: { tetos: { reun: 140 } }, zerar: { meses: 'todos', planilhas: ['vendas', 'reunioes', 'ia'], real: Object.keys(LINHAS), metas: true, nomes: true, soltos: true } });
assert.deepEqual([r.json.meses, r.json.planilhas, r.json.nomes, r.json.regras.tetos], [{}, {}, {}, { novas: 0, ia: 0, renov: 150, reun: 140 }]);
r = await gravar({ regras: { tetos: { reun: '', ia: 200 } } }); assert.deepEqual(r.json.regras.tetos, { novas: 0, ia: 200, renov: 150, reun: 0 });   // vazio: sem limite
assert.ok(eventos[eventos.length - 1].some(function (t) { return /limite por linha: Lojas novas sem limite, IA 200%, Renovações 150%, Reuniões sem limite/.test(t); }));
assert.ok(r.json.pessoas.length && r.json.pessoas.every(function (p) { return p.email; }));
r = await gravar(Object.assign(subir('vendas', [linha('BIA', '2026-12-02', '1')]), { nomes: { BIA: 'bia-moura' } }));
assert.deepEqual([r.json.entraram[0].novas, r.json.planilhas['2026-12'].vendas.linhas, r.json.meses['2026-12']['bia-moura'].real.novas], [1, 1, 1]);

// Regras gravadas quando o limite era um só: valem os limites de cada linha, sem a gestão precisar salvar de novo
const cru = JSON.parse(mem.get(CAMINHO).corpo); cru.regras = { verde: 90, amarelo: 80, teto: 150, tetoPor: 'linha' };
mem.set(CAMINHO, { corpo: JSON.stringify(cru), etag: '"velho"' });
r = await chamar(gestor, { acao: 'metas-ler' });
assert.deepEqual([r.json.regras.verde, r.json.regras.tetos, r.json.regras.teto, r.json.regras.tetoPor], [90, REGRAS.tetos, undefined, undefined]);
assert.deepEqual(REGRAS.tetos, { novas: 0, ia: 0, renov: 150, reun: 150 });   // salvar regras não muda o padrão

// Página aberta desde antes de a conta mudar (sem "v" ou com um menor): pede para recarregar, em vez de fazer a conta errada
for (const v of [undefined, VERSAO - 1]) for (const [quem, acao] of [[gestor, 'metas-ler'], [caio, 'metas-minhas']]) {
  r = await chamar(quem, { acao: acao, v: v });
  assert.deepEqual([r.status, r.json.codigo, r.json.regras], [409, 'recarregar', undefined]); assert.match(r.json.erro, /^A calculadora mudou.*F5/);
}
r = await gravar({ v: undefined, regras: { verde: 95 } });   // o que ela mandou gravar não se perde
assert.deepEqual([r.status, r.json.codigo], [409, 'recarregar']); assert.match(r.json.erro, /^Salvo\./);
assert.equal((await chamar(gestor, { acao: 'metas-ler' })).json.regras.verde, 95);
assert.equal((await chamar(bia, { acao: 'metas-ler', v: undefined })).status, 403);   // quem não pode continua sem poder

/* ---------- As contas (metas.js, a mesma no hub e no painel) ---------- */
const c = {};
vm.createContext(c);
vm.runInContext(fs.readFileSync(new URL('../precos.js', import.meta.url), 'utf8') + '\n' + fs.readFileSync(new URL('../metas.js', import.meta.url), 'utf8') + '\nthis.M = RMMetas;', c);
const M = c.M, puro = function (v) { return JSON.parse(JSON.stringify(v)); };   // o vm tem os próprios Array e Object
assert.deepEqual(puro(M.LINHAS).map(function (l) { return [l.k, l.nome, l.peso]; }), Object.keys(LINHAS).map(function (k) { return [k, LINHAS[k].nome, LINHAS[k].peso]; }));   // servidor e página com as mesmas linhas
assert.equal(M.VERSAO, VERSAO);

assert.deepEqual(puro(M.dias('2026-12', '2026-12-21')), { t: 22, p: 15, f: 7 });   // 23 dias de semana menos o Natal
assert.equal(M.dias('2026-12', '2026-12-31', ['2026-12-24', '2026-12-31']).t, 20);
assert.ok(M.feriados(2026).includes('2026-04-03') && M.feriados(2027).includes('2027-03-26'));   // Sexta-feira Santa

const regras = { verde: 100, amarelo: 85, tetos: { novas: 0, ia: 0, renov: 150, reun: 150 }, repetida: 'todas', feriados: [] };
assert.deepEqual(REGRAS.tetos, regras.tetos);

/* ---------- Você e a média do time (api/_metas.js), com a mesma conta da página ---------- */
{
  const gente = ['ana', 'beto', 'cida'], metaDe = { novas: 9, ia: 1, renov: 5, reun: 20 };
  const base = { pessoas: gente.map(function (g) { return { id: g, nome: g, email: g + '@x.com', grupo: 'interno', situacao: 'ativo' }; }), regras: Object.assign({}, REGRAS, { feriados: ['2026-12-24'] }), nomes: { ana: 'ana', beto: 'beto', cida: 'cida' },
    meses: { '2026-12': { ana: { meta: metaDe, real: { renov: 4, reun: 3 }, base: { reun: 2 } }, beto: { meta: metaDe, aus: 5, real: { renov: 20 } }, cida: { meta: metaDe, pesos: { novas: 80, ia: 20, renov: 0, reun: 0 } } } },
    planilhas: { '2026-12': { vendas: { ate: '2026-12-21', porNome: { ana: [1, 1], beto: [2, 2], cida: [1, 1] } }, reunioes: { ate: '2026-12-18', porNome: { ana: [2, 2] } } } } };
  const v = function (r_, d) { return { c: '1' + d, l: 'Loja', r: r_, d: d, x: '' }; };
  const linhas = { vendas: [v('ana', '2026-12-05'), v('beto', '2026-12-01'), v('beto', '2026-12-21'), v('cida', '2026-12-10')], reunioes: [v('ana', '2026-12-02'), v('ana', '2026-12-18')] };
  const x = comparar(base, '2026-12', 'ana', linhas), regs = (await import('../api/_metas.js')).doMes(base, '2026-12'), ctx = { regras: base.regras, hoje: '2026-12-22', ate: { '2026-12': { novas: '2026-12-21', reun: '2026-12-18' } } };
  const tot = gente.map(function (g) { return M.calcular(regs[g], '2026-12', ctx).total; }), casa = function (n_) { return Math.round(n_ * 10) / 10; };
  assert.equal(x.eu.at(-1), casa(tot[0])); assert.equal(x.time.at(-1), casa((tot[0] + tot[1] + tot[2]) / 3));   // o fim da linha é o resultado que a página mostra
  assert.deepEqual([x.dias.length, x.dias[0], x.dias.at(-1), x.n, x.semDia], [M.dias('2026-12', '2026-12-21').p, '2026-12-01', '2026-12-21', 3, true]);
  assert.equal(x.eu[0], 0); assert.equal(x.eu[1], 1); assert.equal(x.eu[x.dias.indexOf('2026-12-07')], 6.6);   // a venda de sábado aparece na segunda
  assert.ok(!/beto|cida/.test(JSON.stringify(x)));
  for (const [ano, m] of [[2026, '04'], [2027, '03'], [2028, '04'], [2026, '11']]) {   // os mesmos dias úteis da página, com a Sexta-feira Santa
    const mm = ano + '-' + m, fim = mm + '-28', b = { pessoas: base.pessoas, regras: REGRAS, nomes: {}, meses: { [mm]: base.meses['2026-12'] }, planilhas: { [mm]: { vendas: { ate: fim, porNome: {} } } } };
    const dias = comparar(b, mm, 'ana', {}).dias; assert.equal(dias.filter(function (y) { return y < fim; }).length, M.dias(mm, mm + '-27').p);
  }
  base.pessoas[2].situacao = 'fora';   // só duas pessoas: a média mostraria o número da outra
  assert.equal(comparar(base, '2026-12', 'ana', linhas), null);
}
const reg = function (meta, real, pesos, aus) { const f = function (l) { return { novas: l[0], ia: l[1], renov: l[2], reun: l[3] }; }; return { meta: f(meta), real: f(real), pesos: f(pesos || [50, 10, 20, 20]), aus: aus || 0 }; };
const ctx = { regras: regras, hoje: '2026-12-22', ate: { '2026-12': { novas: '2026-12-21', reun: '2026-12-21' } } };
let k = M.calcular(reg([11, 1, 5, 20], [9, 2, 5, 27]), '2026-11', ctx);   // mês fechado: 9/11, IA e reuniões acima da meta
assert.equal(k.aberto, false); assert.equal(k.total.toFixed(2), (9 / 11 * 50 + 2 * 10 + 20 + 1.35 * 20).toFixed(2)); assert.equal(k.st, 'ok');
// O limite é de cada linha: Lojas novas e IA não têm, Renovações e Reuniões contam até 150%, e a soma não tem
k = M.calcular(reg([9, 1, 4, 20], [5, 2, 5, 18]), '2026-11', ctx);   // a conta da planilha da gestão: 28 + 20 + 25 + 18 = 91
assert.deepEqual(puro(k.ls.map(function (l) { return Math.round(l.pts); })), [28, 20, 25, 18]); assert.equal(Math.round(k.total), 91);
k = M.calcular(reg([1, 1, 1, 1], [9, 9, 9, 9]), '2026-11', ctx);
assert.deepEqual(puro(k.ls.map(function (l) { return [l.pts, l.corte]; })), [[450, 0], [90, 0], [30, 150], [30, 150]]); assert.equal(k.total, 600);
k = M.calcular(reg([6, 0, 0, 0], [5, 0, 0, 0], [100, 0, 0, 0]), '2026-12', ctx);   // no mês em andamento a cor segue a projeção: 5 em 15 de 22 dias
assert.equal(Math.round(k.total), 83); assert.equal(Math.round(k.proj.total), 122); assert.equal(k.st, 'ok'); assert.equal(k.ls.length, 1);
assert.equal(M.calcular(reg([6, 0, 0, 0], [3, 0, 0, 0], [100, 0, 0, 0], 11), '2026-12', ctx).total, 100);   // metade do mês ausente, metade da meta
k = M.calcular(reg([6, 1, 1, 9], [0, 0, 0, 0]), '2027-01', ctx);
assert.equal(k.proj, null); assert.equal(M.rotulo(k), 'aguardando dados');   // sem planilha ainda, ninguém está "abaixo"
assert.equal(M.rotulo(M.calcular(reg([0, 0, 0, 0], [3, 0, 0, 0]), '2026-12', ctx)), 'sem meta');
assert.match(M.resumo('Bia Moura', M.calcular(reg([11, 1, 5, 20], [6, 0, 5, 20]), '2026-12', ctx)), /^Oi, Bia! Parcial de Dez\/2026: 67% da meta\.\nFaltam 5 em Lojas novas e 1 em IA\.\nRestam 7 dias úteis\. Maior impacto: cada entrega em IA soma 10 pts\.$/);

// Os números de um grupo (Visão geral e relatório): a soma é de quem tem a meta, a média é do % de cada um, e o resto fica à parte
{
  const um = function (r_) { return { reg: r_, c: M.calcular(r_, '2026-11', ctx) }; };
  const g = M.grupo([um(reg([10, 1, 4, 20], [5, 1, 4, 20])), um(reg([6, 0, 0, 0], [6, 2, 0, 0], [100, 0, 0, 0])), um(reg([0, 0, 0, 0], [3, 0, 0, 0])), { c: null, reg: undefined }]), L = puro(g.ls);
  assert.deepEqual([g.time, g.n, g.media, puro(g.st)], [4, 2, 87.5, { ok: 1, md: 0, no: 1, nd: 0 }]);   // 75% e 100%: sem meta não entra na média
  assert.deepEqual(L[0], { k: 'novas', nome: 'Lojas novas', n: 2, real: 11, meta: 16, fora: 3, pct: 68.75, falta: 5, media: 75 });
  assert.deepEqual([L[1].n, L[1].real, L[1].fora, L[1].falta], [1, 1, 2, 0]);   // a IA de quem não tem meta de IA fica fora da conta
  const nada = M.grupo([]); assert.deepEqual([nada.n, nada.vazio, nada.media, nada.proj, nada.ls[0].pct, nada.ls[0].media], [0, true, null, null, null, null]);
}

// Sem um indicador: a linha some mesmo com meta e com reuniões na planilha, e o peso vai para os outros
const P4 = { novas: 50, ia: 10, renov: 20, reun: 20 }, soma100 = function (o) { return Math.abs(Object.values(puro(o)).reduce(function (a, b) { return a + b; }, 0) - 100) < 1e-9; };
const semReun = M.trocarLinha(P4, 'reun', true);
assert.deepEqual(puro(semReun), { novas: 62.5, ia: 12.5, renov: 25, reun: 0 }); assert.deepEqual(puro(M.trocarLinha(semReun, 'reun', false)), P4);
['novas', 'ia', 'renov', 'reun'].forEach(function (x) { const o = M.trocarLinha(P4, x, true); assert.ok(soma100(o)); assert.deepEqual(puro(M.trocarLinha(o, x, false)), P4); });
assert.equal(M.trocarLinha({ novas: 100, ia: 0, renov: 0, reun: 0 }, 'novas', true), null);   // o único que a pessoa tem
k = M.calcular(reg([10, 1, 4, 20], [10, 1, 4, 0], [62.5, 12.5, 25, 0]), '2026-11', ctx);
assert.deepEqual(puro(k.ls.map(function (l) { return l.k; })), ['novas', 'ia', 'renov']); assert.equal(k.total, 100);

/* ---------- Ler as planilhas do Power BI ---------- */
const serie = function (d) { return Math.round((Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) - Date.UTC(1899, 11, 30)) / 864e5); };
let p = M.lerPlanilha([
  ['reve_cod', 'nome_fantasia', 'responsavel', 'data_cadastro', 'data_pagamento', 'data_venda', 'nome_plano'],
  [101, 'Loja Azul', 'BIA', serie('2026-11-20'), serie('2027-01-05'), serie('2026-12-03'), 'Plano 1.0'],   // o mês é o da venda, não o do pagamento
  [102, 'Loja Verde', 'CAIO - BH', serie('2026-11-20'), null, '30/11/2026', 'Plano 2.0'],
  [103, 'Loja Sem Dono', null, null, null, serie('2026-12-04'), 'Plano 1.0'],
  [null, null, null, null, null, null, null], ['Filtros aplicados:\nAno é 2026', null, null, null, null, null, null]
]);
assert.equal(p.tipo, 'vendas'); assert.deepEqual(Object.keys(p.meses).sort(), ['2026-11', '2026-12']); assert.equal(p.sem, 1); assert.match(p.filtros, /Ano é 2026/);
assert.deepEqual(puro(p.meses['2026-12']), [{ c: '101', l: 'Loja Azul', r: 'BIA', d: '2026-12-03', x: 'Plano 1.0' }]);
p = M.lerPlanilha([['reve_cod', 'nome_fantasia', 'status', 'data reunião', 'avaliador', 'responsável', 'nota', 'comentario'],
  [101, 'Loja Azul', 'ok', serie('2026-12-03'), 'Fulano', 'BIA', '⭐⭐⭐⭐⭐', ''], [101, 'Loja Azul', 'ok', serie('2026-12-03'), 'Outro', 'bia', '⭐⭐⭐⭐', '']]);
assert.equal(p.tipo, 'reunioes'); assert.equal(p.repetidas, 1); assert.equal(p.meses['2026-12'][0].x, 'nota 5');
assert.throws(function () { M.lerPlanilha([['a', 'b'], [1, 2]]); }, /Não reconheci/);
assert.throws(function () { M.lerPlanilha([['responsavel', 'data_venda']]); }, /nenhuma linha/);
// IA: o controle feito à mão. Conta o mês da contratação; cancelada pelo status, pela data ou pelas observações; data no futuro fica de fora
p = M.lerPlanilha([['Revendas que usam o produto IA SDR'], [], ['ID', 'Loja', 'Status Loja', 'Representante', 'Data Contratação', 'Data Cancelamento', 'Data Inicio Cobrança', 'Valor integral', 'Status IA SDR', 'Observações', null, 'Quantidade'],
  [1, '\tLoja Azul', 'Ativa', 'BIA ', serie('2026-12-02'), '\u00a0', null, 996, 'Ativo', null, null, 68],
  [2, 'Loja Verde', 'Ativa', 'CAIO', serie('2026-12-03'), serie('2026-12-10'), null, 996, 'cancelado', 'PAGO'],
  [3, 'Loja Cinza', 'Ativa', 'CAIO', serie('2026-11-05'), null, serie('2026-12-05'), 996, 'Ativo', 'Cancelado'],
  [4, 'Loja Rosa', 'Ativa', 'BIA', serie('2026-11-06'), serie('2026-12-14'), null, 996, 'Cancelado', 'Tirar desconto'],
  [5, 'Loja Lilás', 'Ativa', 'BIA', serie('2026-04-06'), null, null, 996, 'Teste', null],
  [6, 'Loja Torta', 'Ativa', 'BIA', serie('2029-12-10'), null, null, 996, 'Ativo', null],
  [null, null, null, null, null, null, null, 5976]], { hoje: '2026-12-22', notas: { 3: 'contou no mês passado' } });
assert.equal(p.tipo, 'ia'); assert.equal(p.sem, 0); assert.deepEqual(Object.keys(p.meses).sort(), ['2026-04', '2026-11', '2026-12']);
assert.deepEqual(puro(p.meses['2026-12']), [{ c: '1', l: 'Loja Azul', r: 'BIA', d: '2026-12-02', x: '' }, { c: '2', l: 'Loja Verde', r: 'CAIO', d: '2026-12-03', x: 'cancelada em 10/12', fim: '2026-12-10' }]);
assert.deepEqual(puro(p.meses['2026-11'].map(function (l) { return l.fim; })), ['sim', '2026-12-14']); assert.equal(p.meses['2026-04'][0].x, 'teste');
assert.deepEqual(puro(p.futuras.map(function (l) { return l.l; })), ['Loja Torta']); assert.deepEqual(puro(p.notas), [{ d: '2026-12-02', l: 'Loja Azul', r: 'BIA', t: 'contou no mês passado' }]);
// A aba do TI, com as datas de quando o produto mudou de código, não é a de IA
assert.throws(function () { M.lerPlanilha([['reve_cod', 'reve_fantasia', 'status', 'representante', 'data_contratacao_produto', 'data_cancelamento_produto'], [1, 'Loja', 'Ativa', 'BIA', serie('2026-10-01'), null]]); }, /aba Controle/);
// A última IA não diz até quando a planilha foi atualizada: não mexe no ritmo
k = M.calcular(reg([6, 1, 0, 0], [5, 1, 0, 0]), '2026-12', ctx);
assert.deepEqual(puro(M.calcular(reg([6, 1, 0, 0], [5, 1, 0, 0]), '2026-12', Object.assign({}, ctx, { ate: { '2026-12': { novas: '2026-12-21', reun: '2026-12-21', ia: '2026-12-02' } } }))), puro(k));
assert.equal(M.dataDe('32/13/2026'), ''); assert.equal(M.dataDe('5/1/27'), '2027-01-05'); assert.equal(M.dataDe(12), '');

// Quem é quem: um nome dentro do outro é certo; só o primeiro nome é palpite; dois candidatos, a gestão escolhe; nenhum, é gente nova
const time = [{ id: 'lara', nome: 'Lara Recife' }, { id: 'ze', nome: 'Zé Moura' }, { id: 'lia1', nome: 'Lia Reis' }, { id: 'lia2', nome: 'Lia Costa' }];
assert.deepEqual(puro(M.sugerir('LARA - RECIFE PE', time)), { id: 'lara', certo: true });
assert.deepEqual(puro(M.sugerir('ZE DA SILVA', time)), { id: 'ze', certo: false });
assert.deepEqual(puro(M.sugerir('LIA', time)), { certo: false });
// Nome igual ganha de parecido; apelido é só palpite, e só com um candidato
const us = [{ id: 'a', nome: 'Leonardo' }, { id: 'b', nome: 'Leonardo Alves' }, { id: 'c', nome: 'Malu' }, { id: 'd', nome: 'Nando Reis' }];
assert.deepEqual(puro(M.sugerir('LEONARDO', us)), { id: 'a', certo: true }); assert.deepEqual(puro(M.sugerir('MARIA LUCIA', us)), { id: 'c', certo: false });
assert.deepEqual(puro(M.sugerir('Leo', us)), { certo: false }); assert.deepEqual(puro(M.sugerir('Leo', us.slice(1))), { id: 'b', certo: false });
assert.equal(M.sugerir('MARIA CLARA', us), null); assert.equal(M.sugerir('LEO SOUZA', us.slice(1)), null);
 assert.deepEqual(puro(M.sugerir('LIA COSTA', time)), { id: 'lia2', certo: true }); assert.equal(M.sugerir('OUTRA PESSOA', time), null);

// Calculadora antiga
const a = M.lerAntiga([{ tabela: 'vendedores', dados: [
  { id: 'v1', nome: 'Bia', equipe: 'Inside Sales', ativo: true, perfil: 'vendedor', pesos: { lojas: 1 }, metas: { lojas: 5 } }, { id: 'v2', nome: 'Caio', equipe: 'Externos', ativo: true, perfil: 'vendedor', pesos: { lojas: 0.5, reunioes: 0.5 }, metas: { lojas: 4, reunioes: 9, outro: 1 } },
  { id: 'adm', nome: 'Adm', perfil: 'admin', ativo: true }] },
  { tabela: 'lancamentos', dados: '[{"vendedor_id":"v1","mes":"2026-11","meta":{"lojas":5},"real":{"lojas":1},"pesos":{"lojas":1},"override":0.9}]' }]);
assert.deepEqual(puro(a.pessoas).map(function (x) { return [x.ref, x.grupo]; }), [['v1', 'interno'], ['v2', 'externo']]);
assert.deepEqual(puro(a.meses['2026-11'].v1), { meta: { novas: 5 }, pesos: { novas: 100, ia: 0, renov: 0, reun: 0 }, real: { novas: 1 } });
assert.equal(a.ajustados, 1); assert.deepEqual(puro(a.deFora), ['outro']);
assert.throws(function () { M.lerAntiga([]); }, /calculadora antiga/);
console.log('ok: metas');
