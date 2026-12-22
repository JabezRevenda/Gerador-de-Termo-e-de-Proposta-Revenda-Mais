// Teste do Follow-up SDR: quem grava os ajustes da cadência (api/processos.js), as contas da página (o trecho "contas da
// cadência" de processos.html), o padrão das mensagens e a cadência na ficha do lead (distribuidor.html).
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
const html = fs.readFileSync(new URL('../processos.html', import.meta.url), 'utf8');
const trecho = function (t, de, ate) { const i = t.indexOf(de), f = t.indexOf(ate, i); assert.ok(i > 0 && f > i, de); return t.slice(i, f); };
const p = {};
vm.createContext(p);
vm.runInContext("const FU_RM='https://x';" + trecho(html, 'const FU_MAT=[', '\n];') + '\n];' + trecho(html, 'const FS_MSG_VALOR=', '/* ---- fim das contas da cadência')
  + trecho(html, 'const FS_SUG=', 'const FS_LAPIS=') + ';Object.assign(this, { FU_MAT, FS_TR, FS_SUG, FS_MODELOS, FS_BOAS, fsCfgOk, fsAplicar, fsNumeros });', p);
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

/* ---------- Na ficha do lead (Leads): cadência, resposta e motivo ---------- */
const dist = fs.readFileSync(new URL('../distribuidor.html', import.meta.url), 'utf8');
const q = {};
vm.createContext(q);
vm.runInContext(trecho(dist, 'const CADENCIAS = ', '/* Reunião do lead (campo realizada)') + ';Object.assign(this, { CADENCIAS, MOTIVOS_NAO, cadenciaDoLead });', q);
assert.deepEqual(claro(q.CADENCIAS), claro(p.FS_TR.map(function (a) { return a.n; })));   // os mesmos nomes das abas do Follow-up SDR
q.MOTIVOS_NAO.forEach(function (m) { assert.ok(p.FS_BOAS.resp.some(function (r) { return r[1].includes('motivo é ' + m); }), 'Boas práticas sem o motivo ' + m); });
const cad = function (x, novo) { const c = q.cadenciaDoLead(x, novo); return [c.cadenciaSdr, c.respondeu, c.motivoNao]; };
assert.deepEqual(cad({}, { cadenciaSdr: 'Limbo' }), ['Limbo', '', '']);
assert.deepEqual(cad({ cadenciaSdr: 'Limbo' }, { motivoNao: 'Preço' }), ['Limbo', 'Sim', 'Preço']);                         // deu o motivo: respondeu
assert.deepEqual(cad({ cadenciaSdr: 'Limbo', respondeu: 'Sim', motivoNao: 'Preço' }, { motivoNao: '' }), ['Limbo', 'Sim', '']);
assert.deepEqual(cad({ cadenciaSdr: 'Limbo', respondeu: 'Sim', motivoNao: 'Preço' }, { respondeu: '' }), ['Limbo', '', '']);   // não respondeu: sem motivo
assert.deepEqual(cad({ cadenciaSdr: 'Limbo', respondeu: 'Sim', motivoNao: 'Preço' }, { cadenciaSdr: '' }), ['', '', '']);
assert.deepEqual(cad({ cadenciaSdr: 'Limbo', respondeu: 'Sim' }, { cadenciaSdr: 'Recebeu demonstração' }), ['Recebeu demonstração', 'Sim', '']);   // trocar de cadência mantém a resposta
console.log('ok: Follow-up SDR');
