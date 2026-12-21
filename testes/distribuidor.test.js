// Teste do api/distribuidor.js com um Blob falso em memória. Rodar: node testes/distribuidor.test.js
import assert from 'node:assert/strict';
import { POST, blob, push, permissaoDaMudanca, apagaHistorico, aplicarRegioes } from '../api/distribuidor.js';
import { REGIOES } from '../api/_regioes.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';
logar(sessoes, { nome: 'Beatriz', papel: 'gestor', permissoes: ['distribuidor.gestao'] });
push.avisar = async function () {}; push.depois = function () {};   // os avisos têm teste próprio (testes/avisos.test.js)
const JA = { versao: REGIOES.versao, em: '2026-12-21T00:00:00Z' };   // a planilha de regiões já aplicada (testada no fim)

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
const estado = (h) => ({ redes: [], marketing: [], consultores: [], ultimoConsultor: '', historico: h, regioes: JA });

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

// Permissões: o estado vai inteiro, o servidor compara com o gravado e pede o nível da mudança
const cons = [{ id: 'c1', nome: 'Ramon', ativo: true }, { id: 'c2', nome: 'Renatha', ativo: true }];
const lead = { id: 'h1', data: '2026-12-01T10:00:00Z', origem: 'fila', consultor: 'Ramon', lead: { nome: 'Loja A' } };
const base = { redes: [], marketing: [], consultores: cons, sdrs: [], ultimoConsultor: 'Ramon', historico: [lead], regioes: JA };
const com = function (mudar) { const c = JSON.parse(JSON.stringify(base)); mudar(c); return c; };
assert.equal(permissaoDaMudanca(base, com(function () {})), null);
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].status = 'Ganho'; c.historico[0].campanha = 'Black Friday'; })), 'distribuidor.editar');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].consultor = 'Renatha'; })), 'distribuidor.distribuir');
// Origem do lead: entrar ou sair da conta da fila (Lead Marketing e Indicação contam) pede distribuir; o resto, atualizar
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].origemLead = 'Lead Marketing'; })), 'distribuidor.distribuir');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].origemLead = 'Indicação'; })), 'distribuidor.distribuir');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].origemLead = 'Lead Webmotors'; })), 'distribuidor.editar');
const mktBase = com(function (c) { c.historico[0].origemLead = 'Lead Marketing'; });
assert.equal(permissaoDaMudanca(mktBase, com(function (c) { c.historico[0].origemLead = 'Indicação'; })), 'distribuidor.editar');   // as duas contam
assert.equal(permissaoDaMudanca(mktBase, com(function (c) { c.historico[0].origemLead = 'Lead Webmotors'; })), 'distribuidor.distribuir');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.consultores[0].empate = { mes: '2026-12', n: 3 }; })), 'distribuidor.gestao');   // ajuste do mês: gestão
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].devolveVez = true; })), 'distribuidor.distribuir');   // mexer na vez guardada
assert.equal(permissaoDaMudanca(base, com(function (c) { c.externos = ['Ramon']; })), 'distribuidor.gestao');   // quem é consultor externo: gestão
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico[0].realizada = 'Negociação direta'; })), 'distribuidor.editar');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico.unshift({ id: 'h2', origem: 'rede', consultor: 'Ramon', lead: { nome: 'B' } }); })), 'distribuidor.distribuir');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.historico = []; })), 'distribuidor.distribuir');   // excluir o único registro
assert.equal(permissaoDaMudanca(base, com(function (c) { c.sdrs.push({ id: 's1', nome: 'Bia', ativo: true }); })), 'distribuidor.gestao');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.consultores[1].ativo = false; c.historico[0].status = 'x'; })), 'distribuidor.gestao');
assert.equal(permissaoDaMudanca(null, base), 'distribuidor.gestao');
assert.equal(permissaoDaMudanca(base, com(function (c) { c.canaisNovos = [{ id: 'n1', nome: 'TikTok' }]; c.statusNovos = [{ id: 'n2', nome: 'Proposta enviada', cor: '#f97316' }]; })), 'distribuidor.gestao');   // canais e status novos: gestão

// O histórico não se apaga, nem pela gestão: tirar mais de uma distribuição de uma vez é recusado para todos
const dois = com(function (c) { c.historico.unshift({ id: 'h2', data: '2026-12-02T10:00:00Z', origem: 'rede', consultor: 'Renatha', lead: { nome: 'B' } }); });
assert.equal(apagaHistorico(null, dois), false);
assert.equal(apagaHistorico(dois, dois), false);
assert.equal(apagaHistorico(dois, base), false);   // uma por vez (a lixeira da linha)
assert.equal(apagaHistorico(dois, com(function (c) { c.historico = []; })), true);
assert.equal(apagaHistorico(dois, com(function (c) { c.historico = [{ id: 'h3', data: '2026-12-03T10:00:00Z', origem: 'rede', consultor: 'Ramon', lead: { nome: 'D' } }]; })), true);   // trocar tudo
mem.clear();
await chamar({ acao: 'salvar', estado: dois });
const vh = (await chamar({ acao: 'ler' })).json.etag;
r = await chamar({ acao: 'salvar', etag: vh, estado: com(function (c) { c.historico = []; }) });   // Beatriz é da gestão
assert.equal(r.status, 403); assert.equal(r.json.codigo, 'historico_protegido'); assert.match(r.json.erro, /histórico não pode ser apagado/);
assert.equal((await chamar({ acao: 'ler' })).json.estado.historico.length, 2);
assert.equal((await chamar({ acao: 'salvar', etag: vh, estado: base })).status, 200);   // excluir uma, sim

// Na prática: quem só vê não grava; quem atualiza muda o status, mas não distribui nem mexe nas bases
mem.clear();
await chamar({ acao: 'salvar', estado: base });
let v = (await chamar({ acao: 'ler' })).json.etag;
logar(sessoes, { nome: 'Ramon', papel: 'consultor', permissoes: ['distribuidor'] });
assert.equal((await chamar({ acao: 'ler' })).status, 200);
assert.equal((await chamar({ acao: 'proximo' })).status, 403);   // ver o próximo da fila é permissão à parte
logar(sessoes, { nome: 'Ramon', papel: 'consultor', permissoes: ['distribuidor', 'distribuidor.proximo'] });
assert.equal((await chamar({ acao: 'proximo' })).json.proximo, 'Renatha');
logar(sessoes, { nome: 'Gi', papel: 'sdr', permissoes: ['distribuidor.distribuir'] });   // quem distribui já vê
assert.equal((await chamar({ acao: 'proximo' })).json.proximo, 'Renatha');
logar(sessoes, { nome: 'Ramon', papel: 'consultor', permissoes: ['distribuidor'] });
r = await chamar({ acao: 'salvar', etag: v, estado: com(function (c) { c.historico[0].status = 'Ganho'; }) });
assert.equal(r.status, 403); assert.match(r.json.erro, /atualizar leads/);
assert.equal((await chamar({ acao: 'lerConversao' })).status, 403);
logar(sessoes, { nome: 'Ramon', papel: 'consultor', permissoes: ['distribuidor.editar'] });
r = await chamar({ acao: 'salvar', etag: v, estado: com(function (c) { c.historico[0].status = 'Ganho'; }) });
assert.equal(r.status, 200); v = r.json.etag;
r = await chamar({ acao: 'salvar', etag: v, estado: com(function (c) { c.historico[0].status = 'Ganho'; c.historico.unshift({ id: 'h9', data: '2026-12-02T10:00:00Z', origem: 'fila', consultor: 'Renatha', lead: { nome: 'C' } }); c.ultimoConsultor = 'Renatha'; }) });
assert.equal(r.status, 403); assert.match(r.json.erro, /distribuir leads/);
logar(sessoes, null);
assert.equal((await chamar({ acao: 'proximo' })).status, 401);

// Planilha de regiões: entra uma vez no estado gravado, na primeira leitura (qualquer pessoa que abre o Distribuidor)
assert.equal(aplicarRegioes(base), null);   // já aplicada
assert.equal(aplicarRegioes(null), null);
const antigo = { redes: [{ id: 'r1', cidade: 'Velha', uf: 'PR', rede: 'X', responsavel: 'Fulano' }], marketing: [], consultores: cons, sdrs: [{ id: 's1', nome: 'Bia', ativo: true }],
  ultimoConsultor: 'Ramon', historico: [lead], externos: ['Ramon', 'Victor', 'cindy'] };
const ap = aplicarRegioes(antigo, '2026-12-22T12:00:00Z');
assert.equal(ap.redes.length, REGIOES.redes.length); assert.equal(ap.marketing.length, REGIOES.bairros.length);
assert.deepEqual(ap.regioes, { versao: REGIOES.versao, em: '2026-12-22T12:00:00Z' });
assert.ok(!ap.externos.includes('Ramon'));   // está nos internos da planilha: desmarca
assert.ok(ap.externos.includes('Victor'));   // marcado à mão e fora da planilha: continua
assert.equal(ap.externos.filter(function (n) { return n.toLowerCase() === 'cindy'; }).length, 1);   // sem repetir com outra grafia
['Allan', 'Camila', 'Juliane', 'Tomaz', 'Fernando', 'Pedro'].forEach(function (n) { assert.ok(ap.externos.includes(n), n); });
assert.deepEqual([ap.consultores, ap.sdrs, ap.historico, ap.ultimoConsultor], [antigo.consultores, antigo.sdrs, antigo.historico, antigo.ultimoConsultor]);
const curitiba = ap.marketing.find(function (b) { return b.cidade === 'Curitiba' && b.bairro === 'Batel'; });
assert.equal(curitiba.consultor, 'Allan'); assert.equal(curitiba.estado, 'Paraná');
assert.equal(ap.marketing.find(function (b) { return b.cidade === 'São Paulo' && b.bairro === 'Bela Vista'; }).regiao, 'Capital - Região Centro');
assert.equal(ap.redes.find(function (c) { return c.cidade === 'Londrina'; }).responsavel, 'Gelindo');
['Uberaba', 'Uberlândia'].forEach(function (c) { assert.equal(ap.redes.find(function (r) { return r.cidade === c && r.uf === 'MG'; }).responsavel, 'Cindy', c); });   // ajuste da gestão sobre a planilha
[['Capital - Região Leste', 'Pedro', 33], ['Capital - Região Sul', 'Fernando', 22]].forEach(function (z) {   // idem: zonas leste e sul da capital de SP
  const bs = ap.marketing.filter(function (b) { return b.cidade === 'São Paulo' && b.regiao === z[0]; });
  assert.equal(bs.length, z[2], z[0]); assert.ok(bs.every(function (b) { return b.consultor === z[1]; }), z[0]);
});
assert.ok(aplicarRegioes(Object.assign({}, base, { regioes: { versao: 'divisao-por-regiao-2026-12', em: '2026-12-21T00:00:00Z' } })));   // versão antiga: aplica a nova
// Pela leitura: grava uma vez e devolve a versão nova; a leitura seguinte não mexe de novo
mem.clear();
logar(sessoes, { nome: 'Ramon', papel: 'consultor', permissoes: ['distribuidor'] });   // basta ver: quem aplica é o servidor
mem.set('distribuidor/estado.json', { corpo: JSON.stringify(antigo), etag: 'v1' });
r = await chamar({ acao: 'ler' });
assert.equal(r.json.estado.regioes.versao, REGIOES.versao); assert.equal(r.json.estado.redes.length, REGIOES.redes.length);
assert.notEqual(r.json.etag, 'v1');
assert.equal(JSON.parse(mem.get('distribuidor/estado.json').corpo).regioes.versao, REGIOES.versao);
const gravado = mem.get('distribuidor/estado.json').etag;
r = await chamar({ acao: 'ler' });
assert.equal(mem.get('distribuidor/estado.json').etag, gravado);   // não grava de novo
assert.deepEqual((await chamar({ acao: 'ler', etag: r.json.etag })).json, { igual: true });
console.log('ok: api/distribuidor');
