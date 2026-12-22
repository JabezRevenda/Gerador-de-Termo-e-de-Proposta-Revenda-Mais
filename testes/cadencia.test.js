// Teste dos leads na cadência do SDR: api/_cadencia.js (chamado pelo api/processos.js) e as contas da página
// (o trecho "contas da cadência" de processos.html). Nomes inventados. Rodar: node testes/cadencia.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { mock } from 'node:test';
import { POST, blob, registro } from '../api/processos.js';
import { sessoes } from '../api/_sessao.js';
import { MOTIVOS, FINS, CAMINHO } from '../api/_cadencia.js';
import { logar } from './falsos.js';

mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-22T15:00:00Z') });
const mem = new Map();
let n = 0, atrapalhar = null;   // atrapalhar: roda uma vez, no meio de uma gravação (outra pessoa salvando junto)
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  if (atrapalhar && c === CAMINHO) { const f = atrapalhar; atrapalhar = null; await f(); }
  const v = mem.get(c), falha = function () { const e = new Error('etag'); e.name = 'BlobPreconditionFailedError'; return e; };
  if (v && !op.allowOverwrite) throw falha();
  if (op.ifMatch && (!v || v.etag !== op.ifMatch)) throw falha();
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) });
  return { etag: 'e' + n };
};
const eventos = [];
registro.depois = function () {};
registro.registrar = function (req, quem, ferramenta, textos) { eventos.push([].concat(textos).join(' / ')); };

const bia = { nome: 'Bia Lima', email: 'bia@x.com', papel: 'sdr', permissoes: ['processos'] };
const leo = { nome: 'Leo Reis', email: 'leo@x.com', papel: 'sdr', permissoes: ['processos'] };
const gestora = { nome: 'Gestora Teste', email: 'gestora@x.com', papel: 'gestor', permissoes: ['processos', 'gestao'] };
const chamar = async function (quem, corpo) {
  logar(sessoes, quem);
  const r = await POST(new Request('http://x/api/processos', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
};
const por = async function (quem, nome, muda) { return chamar(quem, { acao: 'cad-por', lead: Object.assign({ nome: nome, aba: 'rec', cad: 'Recebeu demonstração', ini: '2026-12-21', campos: { comercial: 'Thyago' } }, muda) }); };

/* ---------- Quem pode ---------- */
assert.equal((await chamar(null, { acao: 'cad-ler' })).status, 401);
assert.equal((await chamar({ email: 'x@x.com', papel: 'sdr', permissoes: ['distribuidor'] }, { acao: 'cad-ler' })).status, 403);
assert.deepEqual((await chamar(bia, { acao: 'cad-ler' })).json, { leads: [], tudo: false });
assert.equal(mem.size, 0);   // só ler não grava nada

/* ---------- Pôr na cadência ---------- */
let r = await por(bia, '  Carlos   Alves ', { sdr: { email: 'leo@x.com', nome: 'Leo' }, resp: '2026-12-01', campos: { comercial: ' Thyago ', 'chave ruim!': 'x', vazio: '' } });
assert.equal(r.status, 200);
const carlos = r.json.lead;
assert.equal(carlos.nome, 'Carlos Alves'); assert.deepEqual(carlos.campos, { comercial: 'Thyago' });
assert.deepEqual(carlos.sdr, { email: 'bia@x.com', nome: 'Bia Lima' });   // é de quem está logado, não do que veio no pedido
assert.equal(carlos.resp, ''); assert.equal(carlos.fim, null);
assert.equal(eventos.at(-1), 'Colocou "Carlos Alves" na cadência Recebeu demonstração');
for (const ruim of [{ nome: ' ' }, { aba: '' }, { aba: "x');alert(1" }, { ini: '2026-02-31' }, { ini: '' }]) assert.equal((await por(bia, 'X', ruim)).status, 400, JSON.stringify(ruim));
const dora = (await por(leo, 'Dora')).json.lead;

/* ---------- Cada um vê e muda os seus; a gestão, os de todos ---------- */
assert.deepEqual((await chamar(bia, { acao: 'cad-ler' })).json.leads.map(function (l) { return l.nome; }), ['Carlos Alves']);
r = await chamar(gestora, { acao: 'cad-ler' });
assert.equal(r.json.tudo, true); assert.equal(r.json.leads.length, 2);
assert.equal((await chamar(leo, { acao: 'cad-mudar', id: carlos.id, respondeu: true })).status, 400);
assert.equal((await chamar(leo, { acao: 'cad-tirar', id: carlos.id })).status, 400);
assert.equal((await chamar(gestora, { acao: 'cad-mudar', id: dora.id, lead: { nome: 'Dora Lins' } })).json.lead.sdr.email, 'leo@x.com');   // continua do SDR

/* ---------- Respondeu e como terminou ---------- */
const mudar = async function (id, muda) { return chamar(bia, Object.assign({ acao: 'cad-mudar', id: id }, muda)); };
assert.equal((await mudar(carlos.id, {})).status, 400);
assert.equal((await mudar(carlos.id, { respondeu: true })).json.lead.resp, '2026-12-22');
assert.equal((await mudar(carlos.id, { fim: { tipo: 'sem' } })).status, 400);      // respondeu: não pode ser "sem resposta"
assert.equal((await mudar(carlos.id, { fim: { tipo: 'nao' } })).status, 400);      // não avançou sem motivo
assert.equal((await mudar(carlos.id, { fim: { tipo: 'nao', motivo: 'toString' } })).status, 400);
r = await mudar(carlos.id, { fim: { tipo: 'nao', motivo: 'preco', obs: 'achou caro' } });
assert.deepEqual(r.json.lead.fim, { tipo: 'nao', motivo: 'preco', obs: 'achou caro', em: '2026-12-22' });
assert.equal(eventos.at(-1), 'Encerrou "Carlos Alves" na cadência: não avançou (preço)');
assert.equal((await mudar(carlos.id, { respondeu: false })).status, 400);          // encerrado: reabre antes
assert.equal((await mudar(carlos.id, { fim: null })).json.lead.fim, null);
assert.equal((await mudar(carlos.id, { respondeu: false })).json.lead.resp, '');
// Disse o motivo (ou avançou) sem ninguém ter marcado: então respondeu
assert.equal((await mudar(carlos.id, { fim: { tipo: 'avancou', motivo: 'preco' } })).json.lead.resp, '2026-12-22');
assert.equal((await chamar(bia, { acao: 'cad-ler' })).json.leads[0].fim.motivo, '');   // motivo é só de quem não avançou
// Encerrado sem resposta e o lead respondeu depois: volta a andar
const eva = (await por(bia, 'Eva')).json.lead;
assert.equal((await mudar(eva.id, { fim: { tipo: 'sem' } })).json.lead.resp, '');
r = await mudar(eva.id, { respondeu: true });
assert.equal(r.json.lead.fim, null); assert.equal(r.json.lead.resp, '2026-12-22');
// Passar para outra cadência não perde a resposta
r = await mudar(eva.id, { lead: { nome: 'Eva', aba: 'limbo', cad: 'Limbo', ini: '2026-12-22', campos: {} } });
assert.equal(r.json.lead.aba, 'limbo'); assert.equal(r.json.lead.resp, '2026-12-22'); assert.equal(eventos.at(-1), 'Passou "Eva" para a cadência Limbo');

/* ---------- Dois SDRs gravando ao mesmo tempo: ninguém perde ---------- */
atrapalhar = async function () { await por(leo, 'Do Leo'); logar(sessoes, bia); };
r = await por(bia, 'Da Bia');
assert.equal(r.status, 200);
const nomes = (await chamar(gestora, { acao: 'cad-ler' })).json.leads.map(function (l) { return l.nome; });
assert.ok(nomes.includes('Do Leo') && nomes.includes('Da Bia')); assert.equal(nomes.length, 5);
assert.equal((await chamar(bia, { acao: 'cad-tirar', id: r.json.lead.id })).status, 200);
assert.equal((await chamar(gestora, { acao: 'cad-ler' })).json.leads.length, 4);
assert.equal((await chamar(bia, { acao: 'cad-nada' })).status, 400);

/* ---------- Ajustes na cadência: cada SDR grava os seus; os do time, só quem edita ---------- */
const salvar = async function (quem, chave, valor) { return (await chamar(quem, { acao: 'salvar', chave: chave, valor: valor })).status; };
assert.equal(await salvar(bia, 'cadsdr:bia-x-com', '{}'), 200); assert.equal(eventos.at(-1), 'Ajustou a própria cadência de SDR');
assert.equal(await salvar(bia, 'cadsdr:leo-x-com', '{}'), 403);
assert.equal(await salvar(bia, 'cadsdr:bia-x-com', 'x'.repeat(100001)), 403);
assert.equal(await salvar(bia, 'cfg:fs', '{}'), 403);
assert.equal(await salvar({ email: 'ed@x.com', papel: 'gestor', permissoes: ['processos.editar'] }, 'cfg:fs', '{}'), 200);

/* ---------- As contas da página ---------- */
const html = fs.readFileSync(new URL('../processos.html', import.meta.url), 'utf8');
const ini = html.indexOf('/* ---- contas da cadência'), fim = html.indexOf('/* ---- fim das contas da cadência');
assert.ok(ini > 0 && fim > ini);
const trilha = html.slice(html.indexOf('const FS_TR=['), ini);   // as mensagens padrão, logo antes das contas
const p = {};
vm.createContext(p);
vm.runInContext(trilha + html.slice(ini, fim) + ';Object.assign(this, { FS_TR, FS_MOTIVOS, FS_FINS, fsCfgOk, fsAplicar, fsMedir, fsPeriodo });', p);
const claro = function (v) { return JSON.parse(JSON.stringify(v)); };
assert.deepEqual(claro(p.FS_MOTIVOS), MOTIVOS); assert.deepEqual(claro(p.FS_FINS), FINS);   // a página e o servidor falam dos mesmos motivos

// Dias e contatos: o time muda por cima do código, e a pessoa por cima do time
const time = p.fsAplicar(p.FS_TR, p.fsCfgOk({ abas: { rec: { dias: { t2: 4 }, fora: ['m2'], mais: [{ id: 'cx', dia: 8, t: 'Extra', msg: 'Oi' }] } }, novas: [{ id: 'nova', n: 'Nova' }], fora: ['limbo'] }), 'time');
const dias = function (L, id) { return claro(L.find(function (a) { return a.id === id; }).msgs.map(function (m) { return [m.id, m.dia]; })); };
assert.deepEqual(claro(time.map(function (a) { return a.id; })), ['rec', 'nao', 'nova']);
assert.deepEqual(dias(time, 'rec'), [['m1', 0], ['t2', 4], ['diag', 5], ['cx', 8]]);
const meu = p.fsAplicar(time, p.fsCfgOk({ abas: { rec: { dias: { cx: 1, diag: null }, mais: [{ id: 'cy', dia: 30, t: 'Mais um', msg: 'Oi' }] } } }), 'meu');
assert.deepEqual(dias(meu, 'rec'), [['m1', 0], ['cx', 1], ['t2', 4], ['cy', 30], ['diag', null]]);   // avulso vai para o fim
assert.equal(meu[0].msgs[1].novo, 'time'); assert.equal(meu[0].msgs[3].novo, 'meu');
assert.deepEqual(dias(p.fsAplicar(p.FS_TR, p.fsCfgOk({}), 'time'), 'nao'), [['m1', 0], ['m2', 0], ['t2', 2], ['ult', 5], ['falta', null], ['ext', null]]);
// O que foi gravado torto não quebra a tela nem entra num id
const torto = claro(p.fsCfgOk({ abas: { rec: { dias: { t2: 'x', "a');b": 1 }, fora: 'm1', mais: [null, { id: '<b>' }, { id: 'ok', dia: 999 }] }, '"': {} }, novas: {}, tags: [{ id: 't1' }, { id: 't2', k: 'Loja' }] }));
assert.deepEqual(torto, { abas: { rec: { dias: { t2: null }, fora: [], mais: [{ id: 'ok', dia: null, tag: '', t: '', msg: '', mat: '' }] } }, novas: [], fora: [], tags: [{ id: 't2', k: 'Loja', r: 'Loja', ex: '' }] });

// Taxa de resposta e motivos de não avanço
const m = claro(p.fsMedir([{ resp: '2026-12-22', fim: null }, { resp: '2026-12-22', fim: { tipo: 'avancou' } }, { resp: '2026-12-22', fim: { tipo: 'nao', motivo: 'preco' } }, { resp: '2026-12-22', fim: { tipo: 'nao', motivo: 'momento' } },
  { resp: '', fim: { tipo: 'sem' } }, { resp: '', fim: { tipo: 'sem' } }, { resp: '', fim: null }, { resp: '', fim: null }]));
assert.equal(m.taxa, 0.5); assert.deepEqual([m.n, m.resp, m.avancou, m.nao, m.sem, m.and], [8, 4, 1, 2, 2, 3]);
assert.deepEqual(m.motivos, { preco: 1, momento: 1, concorrencia: 0, necessidade: 0, aderencia: 0 });
assert.equal(p.fsMedir([]).taxa, null);
const dia = new Date(2026, 0, 15);
assert.deepEqual(claro([p.fsPeriodo('mes', dia), p.fsPeriodo('passado', dia), p.fsPeriodo('90', dia), p.fsPeriodo('tudo', dia)]), [['2026-01-01', '2026-01-31'], ['2025-12-01', '2025-12-31'], ['2025-10-18', '2026-01-15'], ['', '']]);
console.log('ok: cadência do SDR');
