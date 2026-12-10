// Teste do aviso com o site fechado (api/_push.js e api/avisos.js), com Blob e envio falsos. Rodar: node testes/avisos.test.js
import assert from 'node:assert/strict';
import { blob, envio, quem, avisar, avisarTodos, avisosDaMudanca, mesmaPessoa } from '../api/_push.js';
import { POST } from '../api/avisos.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';
logar(sessoes, { papel: 'consultor', permissoes: ['distribuidor'] });

const mem = new Map();
blob.get = async function (c) { return mem.has(c) ? { statusCode: 200, stream: new Response(mem.get(c)).body } : null; };
blob.put = async function (c, corpo, op) { if (mem.has(c) && !op.allowOverwrite) throw new Error('já existe'); mem.set(c, corpo); return {}; };
blob.list = async function (op) { return { blobs: [...mem.keys()].filter(function (k) { return k.startsWith(op.prefix); }).map(function (k) { return { pathname: k }; }), hasMore: false }; };
const enviados = [];
envio.mandar = async function (sub, corpo) {
  if (sub.endpoint.includes('morta')) { const e = new Error('gone'); e.statusCode = 410; throw e; }
  enviados.push({ para: sub.endpoint, ...JSON.parse(corpo) });
};
async function chamar(corpo) {
  if (corpo.email) logar(sessoes, { nome: corpo.nome, email: corpo.email, papel: 'consultor', permissoes: ['distribuidor'] });   // quem se inscreve é quem está logado
  const r = await POST(new Request('http://x/api/avisos', { method: 'POST', body: JSON.stringify(corpo) }));
  return { status: r.status, json: await r.json() };
}

// A chave pública é criada uma vez e reaproveitada
const k1 = (await chamar({ acao: 'chave' })).json.chave, k2 = (await chamar({ acao: 'chave' })).json.chave;
assert.ok(k1.length > 40); assert.equal(k1, k2);

const sub = function (u) { return { endpoint: 'https://push.exemplo/' + u, keys: { p256dh: 'p', auth: 'a' } }; };
assert.equal((await chamar({ acao: 'inscrever', nome: 'Ramon Souza', email: 'ramon@x.com', sub: sub('ramon-pc') })).status, 200);
await chamar({ acao: 'inscrever', nome: 'Ramon Souza', email: 'ramon@x.com', sub: sub('ramon-morta') });
await chamar({ acao: 'inscrever', nome: 'Renatha Lima', email: 'renatha@x.com', sub: sub('renatha') });
assert.equal((await chamar({ acao: 'inscrever', nome: 'X', email: 'x@x.com', sub: { endpoint: 'http://inseguro', keys: {} } })).status, 400);
// Qualquer pessoa logada liga os avisos (as diretrizes avisam todo mundo), mesmo sem o Distribuidor
logar(sessoes, { nome: 'Bia Nunes', email: 'bia@x.com', papel: 'personalizado', permissoes: ['processos'] });
assert.equal((await POST(new Request('http://x/api/avisos', { method: 'POST', body: JSON.stringify({ acao: 'inscrever', sub: sub('bia') }) }))).status, 200);
logar(sessoes, null);
assert.equal((await chamar({ acao: 'inscrever', sub: sub('x') })).status, 401);

assert.ok(mesmaPessoa('Ramon Souza', 'Ramon')); assert.ok(mesmaPessoa('Maria Lúcia', 'Maria Lucia'));
assert.ok(!mesmaPessoa('Ramona', 'Ramon')); assert.ok(!mesmaPessoa('Ramon', ''));

// Fila: Maria Lucia foi a última; Giovanna passa um lead pela fila para o Ramon -> Ramon ganha lead e Renatha vira a próxima
const cons = ['Maria Lucia', 'Ramon', 'Renatha'].map(function (n) { return { nome: n, ativo: true }; });
const antes = { consultores: cons, ultimoConsultor: 'Maria Lucia', historico: [{ id: 'velho', origem: 'fila', consultor: 'Maria Lucia' }] };
const depois = { consultores: cons, ultimoConsultor: 'Ramon', historico: [{ id: 'n1', origem: 'fila', consultor: 'Ramon', lead: { nome: 'Loja Prime' }, por: 'Giovanna Alves' }].concat(antes.historico) };
const av = avisosDaMudanca(antes, depois);
assert.deepEqual(av.map(function (a) { return a.consultor + ': ' + a.titulo; }), ['Ramon: Lead novo para você', 'Renatha: Você é o próximo da fila']);
assert.equal(av[0].corpo, 'Loja Prime (passado por Giovanna)');
// Pulo não é lead
assert.equal(avisosDaMudanca(antes, Object.assign({}, antes, { historico: [{ id: 'p', origem: 'pulo', consultor: 'Ramon' }] })).filter(function (a) { return a.titulo === 'Lead novo para você'; }).length, 0);

// "Você é o próximo" só vai para quem pode ver o próximo da fila; lead novo, para quem usa o Distribuidor
assert.deepEqual(av[0].precisa, ['distribuidor']);
const perms = { 'ramon@x.com': ['distribuidor'], 'renatha@x.com': ['distribuidor', 'distribuidor.proximo'] };
quem.pode = async function (email, quais) { return quais.some(function (p) { return (perms[email] || []).indexOf(p) !== -1; }); };
await avisar(av, 'https://site');
assert.deepEqual(enviados.map(function (e) { return e.para.split('/').pop() + ': ' + e.titulo; }), ['ramon-pc: Lead novo para você', 'renatha: Você é o próximo da fila']);
perms['renatha@x.com'] = ['distribuidor']; enviados.length = 0;
await avisar(av, 'https://site');
assert.deepEqual(enviados.map(function (e) { return e.para.split('/').pop() + ': ' + e.titulo; }), ['ramon-pc: Lead novo para você']);
// Alguém só do Processos com o mesmo nome do consultor não recebe o lead
perms['ramon@x.com'] = []; enviados.length = 0;
await avisar(av.slice(0, 1), 'https://site');
assert.equal(enviados.length, 0);
// A inscrição que o navegador desativou (410) sai da lista
assert.equal(JSON.parse(mem.get('avisos/ramon-x-com.json')).subs.length, 1);
// Diretriz nova: vai para todo mundo que ligou os avisos e ainda está ativo, menos quem publicou
const papeis = { 'ramon@x.com': 'consultor', 'bia@x.com': 'externo', 'renatha@x.com': 'consultor' };
const ativos = new Set(['ramon@x.com', 'bia@x.com']);
quem.usuario = async function (email) { return ativos.has(email) ? { email: email, papel: papeis[email], ativo: true } : null; };
enviados.length = 0;
const n = await avisarTodos({ titulo: 'Nova diretriz da diretoria', corpo: 'Novo valor do Renave Toque para ler.', tag: 'rm-dec-c1', url: '/', tipo: 'diretriz' }, 'https://site', 'Renatha@x.com');
assert.equal(n, 2);   // Ramon (1 aparelho vivo) e Bia; Renatha publicou
assert.deepEqual(enviados.map(function (e) { return e.para.split('/').pop(); }).sort(), ['bia', 'ramon-pc']);
assert.deepEqual(enviados[0], Object.assign({ para: enviados[0].para }, { titulo: 'Nova diretriz da diretoria', corpo: 'Novo valor do Renave Toque para ler.', tag: 'rm-dec-c1', url: '/', tipo: 'diretriz' }));
// Quem foi desligado do cadastro não recebe
ativos.delete('bia@x.com'); ativos.add('renatha@x.com'); enviados.length = 0;
assert.equal(await avisarTodos({ titulo: 't', corpo: 'c', tag: 'x', url: '/', tipo: 'diretriz' }, 'https://site', ''), 2);
assert.deepEqual(enviados.map(function (e) { return e.para.split('/').pop(); }).sort(), ['ramon-pc', 'renatha']);
// Público: só os externos (Bia); só os internos (Ramon e Renatha); só SDRs (ninguém aqui). Gestor recebe tudo.
ativos.add('bia@x.com');
const so = async function (para) { enviados.length = 0; const n = await avisarTodos({ titulo: 't', corpo: 'c', tag: 'x', url: '/', tipo: 'diretriz' }, 'https://site', '', para); return n + ' ' + enviados.map(function (e) { return e.para.split('/').pop(); }).sort().join(','); };
assert.equal(await so('externo'), '1 bia');
assert.equal(await so('interno'), '2 ramon-pc,renatha');
assert.equal(await so('sdr'), '0 ');
assert.equal(await so('todos'), '3 bia,ramon-pc,renatha');
papeis['bia@x.com'] = 'gestor';
assert.equal(await so('sdr'), '1 bia');
// A fila anda pelo histórico (a mesma regra da página): o registro mais novo da fila ou de pulo manda
import('../api/_push.js').then(function (m) {
  const c4 = ['Bianca', 'Ramon', 'Renatha', 'Thyago'].map(function (n) { return { nome: n, ativo: true }; });
  const e = { consultores: c4, ultimoConsultor: 'Ramon', historico: [
    { origem: 'rede', consultor: 'Allan', data: '2026-12-01T19:00:00Z' },
    { origem: 'fila', consultor: 'Thyago', data: '2026-12-01T16:22:00Z' },
    { origem: 'pulo', consultor: 'Renatha', data: '2026-12-01T16:21:00Z' }] };
  assert.equal(m.ultimoDaFila(e), 'Thyago'); assert.equal(m.proximo(e), 'Bianca');
  // Ajuste mais novo (consultor renomeado ou removido) vale sobre o histórico
  assert.equal(m.ultimoDaFila(Object.assign({}, e, { ultimoConsultorEm: '2026-12-01T20:00:00Z' })), 'Ramon');
  assert.equal(m.ultimoDaFila({ consultores: c4, ultimoConsultor: 'Bianca', historico: [] }), 'Bianca');
  // Lead Webmotors registrado pela fila fica com o consultor, mas não passa a vez; Marketing e Indicação passam
  const mais = function (x) { return Object.assign({}, e, { historico: [Object.assign({ data: '2026-12-01T18:00:00Z' }, x)].concat(e.historico) }); };
  assert.equal(m.ultimoDaFila(mais({ origem: 'fila', consultor: 'Bianca', origemLead: 'Lead Webmotors' })), 'Thyago');
  assert.equal(m.ultimoDaFila(mais({ origem: 'fila', consultor: 'Bianca', canal: 'Webmotors' })), 'Thyago');   // antigo, pelo canal
  assert.equal(m.proximo(mais({ origem: 'fila', consultor: 'Bianca', origemLead: 'Lead Webmotors' })), 'Bianca');
  assert.equal(m.ultimoDaFila(mais({ origem: 'fila', consultor: 'Bianca', origemLead: 'Indicação' })), 'Bianca');
  assert.equal(m.ultimoDaFila(mais({ origem: 'fila', consultor: 'Bianca', origemLead: 'Lead Marketing', canal: 'Webmotors' })), 'Bianca');   // a origem escolhida vale
  assert.equal(m.ultimoDaFila(mais({ origem: 'fila', consultor: 'Bianca' })), 'Bianca');   // sem origem conta
  assert.equal(m.contaNaFila({ origem: 'mkt', consultor: 'Bianca', origemLead: 'Lead Marketing' }), false);
  console.log('ok: avisos');
});
