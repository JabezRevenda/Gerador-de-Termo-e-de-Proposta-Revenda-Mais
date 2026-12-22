// Teste do Follow-up SDR: quem grava os ajustes da cadência (api/processos.js), as mensagens e as contas
// (cadencia-sdr.js), o padrão delas e a cadência na ficha do lead (distribuidor.html).
// Nomes inventados. Rodar: node testes/cadencia.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { POST, blob, registro } from '../api/processos.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';

const mem = new Map();
let n = 0;
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo) { mem.set(c, { corpo: corpo, etag: 'e' + (++n) }); return { etag: 'e' + n }; };
const eventos = [];
registro.depois = function () {};
registro.registrar = function (req, quem, ferramenta, textos) { eventos.push([].concat(textos).join(' / ')); };

const bia = { nome: 'Bia Lima', email: 'bia@x.com', papel: 'sdr', permissoes: ['processos'] };
const chamar = async function (quem, corpo) {
  logar(sessoes, quem);
  const r = await POST(new Request('http://x/api/processos', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
};

/* ---------- Ajustes na cadência: cada SDR grava os seus; os do time, só quem edita ---------- */
const salvar = async function (quem, chave, valor) { return (await chamar(quem, { acao: 'salvar', chave: chave, valor: valor })).status; };
assert.equal(await salvar(bia, 'cadsdr:bia-x-com', '{}'), 200); assert.equal(eventos.at(-1), 'Ajustou a própria cadência de SDR');
assert.equal(await salvar(bia, 'cadsdr:leo-x-com', '{}'), 403);
assert.equal(await salvar(bia, 'cadsdr:bia-x-com', 'x'.repeat(100001)), 403);
assert.equal(await salvar(bia, 'cfg:fs', '{}'), 403);
assert.equal(await salvar({ email: 'ed@x.com', papel: 'gestor', permissoes: ['processos.editar'] }, 'cfg:fs', '{}'), 200);

// Os leads não passam mais por aqui: as ações antigas não existem
assert.equal((await chamar(bia, { acao: 'cad-ler' })).status, 400);

/* ---------- As contas da página ---------- */
const html = fs.readFileSync(new URL('../processos.html', import.meta.url), 'utf8'), comum = fs.readFileSync(new URL('../cadencia-sdr.js', import.meta.url), 'utf8');
const trecho = function (t, de, ate) { const i = t.indexOf(de), f = t.indexOf(ate, i); assert.ok(i > 0 && f > i, de); return t.slice(i, f); };
const p = {};
vm.createContext(p);
vm.runInContext("const FU_RM='https://x';" + trecho(html, 'const FU_MAT=[', '\n];') + '\n];' + comum
  + trecho(html, 'const FS_SUG=', 'const FS_LAPIS=') + ';Object.assign(this, { FU_MAT, FS_TR, FS_SUG, FS_MODELOS, FS_BOAS, fsCfgOk, fsAplicar, fsNumeros, fsLista });', p);
const claro = function (v) { return JSON.parse(JSON.stringify(v)); };
const dias = function (L, id) { return claro(L.find(function (a) { return a.id === id; }).msgs.map(function (m) { return [m.id, m.dia]; })); };

// O mesmo processo nas três cadências: abertura, conteúdo, caso real, segunda tentativa e fechamento, nos mesmos dias
const padrao = p.fsAplicar(p.FS_TR, p.fsCfgOk({}), 'time');
assert.deepEqual(dias(padrao, 'rec'), [['m1', 0], ['m2', 0], ['valor', 3], ['caso', 6], ['t2', 10], ['diag', 14]]);
assert.deepEqual(dias(padrao, 'nao'), [['m1', 0], ['m2', 0], ['valor', 3], ['caso', 6], ['t2', 10], ['ult', 14], ['falta', null], ['ext', null]]);   // avulsos no fim
assert.deepEqual(dias(padrao, 'limbo'), [['m1', 0], ['m2', 0], ['valor', 3], ['caso', 6], ['t2', 10], ['fim', 14]]);

// O modelo 2 é outra opção do follow-up 1; em outro dia, ou sem o modelo 1, ele conta como um contato
const num = function (ms) { return claro(p.fsNumeros(ms)).map(function (x) { return x.op ? x.n + 'b' : x.n; }); };
assert.deepEqual(num(padrao[0].msgs), [1, '1b', 2, 3, 4, 5]);
assert.deepEqual(num(padrao[1].msgs), [1, '1b', 2, 3, 4, 5, 0, 0]);
assert.deepEqual(num([{ dia: 0 }, { dia: 1, opcao: true }]), [1, 2]);
assert.deepEqual(num([{ dia: 0, opcao: true }, { dia: 3 }]), [1, 2]);

// O mesmo cartão do Follow-up: todo contato com objetivo e Como fazer, e material só onde a mensagem tem [Material]
const materiais = new Set(p.FU_MAT.flatMap(function (g) { return g.itens.map(function (m) { return m.id; }); }));
const vale = function (id) { assert.ok(materiais.has(id), 'material que não existe: ' + id); };
p.FS_TR.forEach(function (a) { a.msgs.forEach(function (m) {
  assert.ok(m.t && m.obj && m.dica && m.msg, a.id + '.' + m.id);
  assert.equal(!!m.mats, m.msg.includes('[Material]'), a.id + '.' + m.id);
  (m.mats || []).forEach(vale);
}); });
p.FS_MODELOS.forEach(function (m) { assert.ok(m.t && m.obj && m.dica && m.msg, m.n); assert.equal(!!m.mat, m.msg.includes('[Material]'), m.n); if (m.mat) vale(m.mat); });
p.FS_SUG.forEach(vale);

// Dias e contatos: o time muda por cima do código, e a pessoa por cima do time
const time = p.fsAplicar(p.FS_TR, p.fsCfgOk({ abas: { rec: { dias: { t2: 4 }, fora: ['m2', 'caso'], mais: [{ id: 'cx', dia: 8, t: 'Extra', msg: 'Oi' }] } }, novas: [{ id: 'nova', n: 'Nova' }], fora: ['limbo'] }), 'time');
assert.deepEqual(claro(time.map(function (a) { return a.id; })), ['rec', 'nao', 'nova']);
assert.deepEqual(dias(time, 'rec'), [['m1', 0], ['valor', 3], ['t2', 4], ['cx', 8], ['diag', 14]]);
const meu = p.fsAplicar(time, p.fsCfgOk({ abas: { rec: { dias: { cx: 1, diag: null }, mais: [{ id: 'cy', dia: 30, t: 'Mais um', msg: 'Oi' }] } } }), 'meu');
assert.deepEqual(dias(meu, 'rec'), [['m1', 0], ['cx', 1], ['valor', 3], ['t2', 4], ['cy', 30], ['diag', null]]);
assert.equal(meu[0].msgs[1].novo, 'time'); assert.equal(meu[0].msgs[4].novo, 'meu');
// O que foi gravado torto (ou antes de existir objetivo e Como fazer) não quebra a tela nem entra num id
const torto = claro(p.fsCfgOk({ abas: { rec: { dias: { t2: 'x', "a');b": 1 }, fora: 'm1', mais: [null, { id: '<b>' }, { id: 'ok', dia: 999, tag: 'Antiga' }] }, '"': {} }, novas: {}, tags: [{ id: 't1' }, { id: 't2', k: 'Loja' }] }));
assert.deepEqual(torto, { abas: { rec: { dias: { t2: null }, fora: [], mais: [{ id: 'ok', dia: null, t: '', obj: '', canal: '', dica: '', msg: '', mat: '' }] } }, novas: [], fora: [], tags: [{ id: 't2', k: 'Loja', r: 'Loja', ex: '' }] });

/* ---------- Na ficha do lead (Leads): cadência, mensagens enviadas, respostas e motivo ---------- */
// A lista vem do Follow-up SDR: a do time, com o que a pessoa mudou para ela e os títulos editados
const L = claro(p.fsLista());
assert.deepEqual(L.map(function (a) { return a.n; }), ['Recebeu demonstração', 'Não recebeu demonstração', 'Limbo']);
assert.deepEqual(L[2].msgs[2], { id: 'valor', dia: 3, t: 'Conteúdo de valor' });
const LM = claro(p.fsLista(JSON.stringify({ novas: [{ id: 'nova', n: 'Reativação' }], abas: { limbo: { fora: ['caso'] } } }),
  JSON.stringify({ abas: { limbo: { mais: [{ id: 'cx', dia: 20, t: 'Ligação & café', msg: 'Oi' }] } } }), { 'fs.limbo.valor.t': '<b>Dica</b> &amp; leitura' }));
assert.deepEqual(LM[2].msgs.map(function (m) { return m.t; }), ['Abertura: modelo 1', 'Abertura: modelo 2', 'Dica & leitura', 'Segunda tentativa', 'Encerramento', 'Ligação & café']);
assert.equal(LM[3].n, 'Reativação');
assert.deepEqual(claro(p.fsLista('{torto', 'null')), L);
// O servidor só devolve os ajustes do time, os da própria pessoa e os títulos
mem.set('processos/conteudo.json', { etag: 'z', corpo: JSON.stringify({ itens: { 'cfg:fs': '{"a":1}', 'cadsdr:bia-x-com': '{"b":2}', 'cadsdr:outra': '{"c":3}', 'txt:fs.rec.t2.t': 'Novo', 'txt:fs.rec.t2.msg': 'x', 'cfg:dec': '[]' }, arquivos: {} }) });
assert.deepEqual((await chamar(bia, { acao: 'cadencias' })).json, { time: '{"a":1}', meu: '{"b":2}', textos: { 'fs.rec.t2.t': 'Novo' } });
assert.equal((await chamar({ email: 'c@x.com', papel: 'personalizado', permissoes: ['distribuidor'] }, { acao: 'cadencias' })).json.meu, '');   // basta abrir Leads
assert.equal((await chamar({ email: 'c@x.com', papel: 'personalizado', permissoes: ['calculadora'] }, { acao: 'cadencias' })).status, 403);

const dist = fs.readFileSync(new URL('../distribuidor.html', import.meta.url), 'utf8');
const q = {};
vm.createContext(q);
vm.runInContext(trecho(dist, 'const MOTIVOS_NAO = ', '/* Reunião do lead (campo realizada)') + ';Object.assign(this, { MOTIVOS_NAO, MIN_ENVIOS, respondeuCad, cadenciaDoLead, porMensagem });', q);
q.MOTIVOS_NAO.forEach(function (m) { assert.ok(p.FS_BOAS.resp.some(function (r) { return r[1].includes('motivo é ' + m); }), 'Boas práticas sem o motivo ' + m); });
const passos = function (x, ...ops) { return claro(ops.reduce(function (y, op) { return Object.assign({}, y, q.cadenciaDoLead(y, op)); }, x)); };
const msg = function (id, em, c) { return { c: c || 'Limbo', id: id, t: 'Msg ' + id, dia: 0, em: em || '2026-12-01T10:00:00Z', por: 'Bia' }; };
const ver = function (x) { return [x.cadenciaSdr, x.cadMsgs.map(function (m) { return m.id + (m.r ? '+' : ''); }).join(' '), x.motivoNao, q.respondeuCad(x)]; };
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' })), ['Limbo', '', '', false]);
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { enviar: msg('m1') }, { enviar: msg('m1') })), ['Limbo', 'm1', '', false]);          // marcar duas vezes não duplica
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { enviar: msg('m1') }, { enviar: msg('t2') }, { resposta: msg('m1'), r: 'agora' })), ['Limbo', 'm1+ t2', '', true]);
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { resposta: msg('m1'), r: 'agora' })), ['Limbo', '', '', false]);                     // sem envio, sem resposta
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { enviar: msg('m1') }, { resposta: msg('m1'), r: 'agora' }, { tirar: msg('m1') })), ['Limbo', '', '', false]);
// Motivo: quem deu o motivo respondeu; sem a mensagem marcada, vale a última enviada. Com uma marcada, não mexe
const dois = [{ cadencia: 'Limbo' }, { enviar: msg('m1', '2026-12-01') }, { enviar: msg('t2', '2026-12-05') }];
assert.deepEqual(ver(passos({}, ...dois, { motivo: 'Preço', em: 'x' })), ['Limbo', 'm1 t2+', 'Preço', true]);
assert.deepEqual(ver(passos({}, ...dois, { resposta: msg('m1'), r: 'x' }, { motivo: 'Preço', em: 'x' })), ['Limbo', 'm1+ t2', 'Preço', true]);
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { motivo: 'Preço' })), ['Limbo', '', 'Preço', true]);
// Trocar de cadência guarda o que foi enviado na outra; sair, só sem mensagem enviada
assert.deepEqual(ver(passos({}, ...dois, { cadencia: 'Recebeu demonstração' })), ['Recebeu demonstração', 'm1 t2', '', false]);
assert.deepEqual(ver(passos({}, ...dois, { cadencia: '' })), ['Limbo', 'm1 t2', '', false]);
assert.deepEqual(ver(passos({}, { cadencia: 'Limbo' }, { motivo: 'Preço' }, { cadencia: '' })), ['', '', '', false]);

// Indicadores: dentro de cada cadência, quantas de cada mensagem foram enviadas e respondidas, e qual responde mais
const leads = [];
for (let i = 0; i < 12; i++) leads.push(passos({}, { cadencia: 'Limbo' }, { enviar: msg('m1') }, { enviar: msg('valor') }, ...(i < 6 ? [{ resposta: msg('valor'), r: 'x' }] : i < 9 ? [{ resposta: msg('m1'), r: 'x' }] : [])));
leads.push(passos({}, { cadencia: 'Limbo' }, { enviar: msg('t2') }, { resposta: msg('t2'), r: 'x' }));                                          // 100%, mas só 1 envio: não é a melhor
leads.push(passos({}, { cadencia: 'Limbo' }, { enviar: msg('m1') }, { enviar: msg('velha') }, { cadencia: 'Recebeu demonstração' }));           // passou por duas
leads.push({}, { cadenciaSdr: '', motivoNao: '' });
const G = claro(q.porMensagem(leads, L));
assert.deepEqual(G.map(function (g) { return [g.nome, g.leads, g.responderam, g.enviadas, g.respondidas]; }), [['Recebeu demonstração', 1, 0, 0, 0], ['Limbo', 14, 10, 27, 10]]);
assert.deepEqual(G[1].msgs.map(function (m) { return [m.id, m.nome, m.dia, m.enviadas, m.respondidas, m.melhor]; }), [
  ['m1', 'Abertura: modelo 1', 0, 13, 3, false], ['valor', 'Conteúdo de valor', 3, 12, 6, true], ['t2', 'Segunda tentativa', 10, 1, 1, false], ['velha', 'Msg velha', 0, 1, 0, false]]);
assert.equal(q.porMensagem(leads.slice(0, 5), L)[0].msgs.some(function (m) { return m.melhor; }), false);                                      // poucos envios: sem melhor
assert.deepEqual(claro(q.porMensagem([{}], L)), []);
console.log('ok: Follow-up SDR');
