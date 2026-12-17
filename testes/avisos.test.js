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
const hoje = new Date().toISOString();
const antes = { consultores: cons, ultimoConsultor: '', historico: [{ id: 'velho', origem: 'fila', origemLead: 'Lead Marketing', consultor: 'Maria Lucia', data: hoje }] };
const depois = { consultores: cons, ultimoConsultor: '', historico: [{ id: 'n1', origem: 'fila', origemLead: 'Lead Marketing', consultor: 'Ramon', data: hoje, lead: { nome: 'Loja Prime' }, por: 'Giovanna Alves' }].concat(antes.historico) };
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
// Fila de reuniões (a mesma regra da página): quem tem menos leads de Marketing e Indicação no mês recebe o próximo
import('../api/_push.js').then(function (m) {
  const AGORA = Date.UTC(2026, 11, 16, 15);   // 16/12/2026, meio-dia em Brasília
  const v = function (e) { return m.vezDaFila(e, AGORA); };
  const prox = function (e) { return m.proximo(e, AGORA); };
  const total = function (e) { const r = {}; v(e).contagem.forEach(function (k) { r[k.nome] = k.total; }); return r; };
  const c4 = function () { return ['Bianca', 'Ramon', 'Renatha', 'Thyago'].map(function (n) { return { nome: n, ativo: true }; }); };
  const mkt = function (consultor, data, x) { return Object.assign({ origem: 'fila', origemLead: 'Lead Marketing', consultor: consultor, data: data }, x); };

  // Lead Marketing e Indicação contam, de qualquer aba; Webmotors, sem origem e pulo (de qualquer tipo) não contam
  assert.equal(m.contaNaFila(mkt('Bianca', '2026-12-01T12:00:00Z')), true);
  assert.equal(m.contaNaFila({ origem: 'mkt', consultor: 'Bianca', origemLead: 'Lead Marketing' }), true);
  assert.equal(m.contaNaFila({ origem: 'mkt', consultor: 'Bianca' }), true);                       // antigo, pela aba
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', canal: 'Instagram' }), true);   // antigo, pelo canal
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', origemLead: 'Lead Webmotors' }), false);
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', canal: 'Webmotors' }), false);
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', origemLead: 'Indicação' }), true);
  assert.equal(m.contaNaFila({ origem: 'mkt', consultor: 'Bianca', origemLead: 'Indicação' }), true);
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', canal: 'Indicação' }), true);    // antigo, pelo canal
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca' }), false);                      // sem origem
  assert.equal(m.contaNaFila({ origem: 'fila', consultor: 'Bianca', origemLead: 'Lead Webmotors', canal: 'Instagram' }), false);   // a escolhida vale
  assert.equal(m.contaNaFila({ origem: 'rede', consultor: 'Bianca', canal: 'constructor' }), false);
  assert.equal(m.contaNaFila({ origem: 'pulo', consultor: 'Bianca', guardaVez: true }), false);    // pulo não é lead
  assert.equal(m.contaNaFila({ origem: 'pulo', consultor: 'Bianca', guardaVez: false }), false);
  assert.equal(m.contaNaFila({ origem: 'pulo', consultor: 'Bianca' }), false);                      // pulo antigo também não
  assert.equal(m.contaNaFila({ origem: 'pulo', consultor: 'Bianca', origemLead: 'Lead Marketing' }), false);

  // O mês é o de Brasília: 01/12 às 02h UTC ainda é 30/11 lá
  assert.equal(m.mesDaFila('2026-12-01T02:59:00Z'), '2026-11'); assert.equal(m.mesDaFila('2026-12-01T03:00:00Z'), '2026-12');
  let e = { consultores: c4(), ultimoConsultor: 'Ramon', historico: [
    mkt('Thyago', '2026-12-15T16:00:00Z'),
    { origem: 'fila', origemLead: 'Lead Webmotors', consultor: 'Bianca', data: '2026-12-15T15:00:00Z' },
    { origem: 'fila', origemLead: 'Indicação', consultor: 'Renatha', data: '2026-12-15T14:00:00Z' },   // Indicação conta

    { origem: 'mkt', origemLead: 'Lead Marketing', consultor: 'RAMON', data: '2026-12-10T16:00:00Z' },   // aba Lead Marketing também conta
    mkt('Thyago', '2026-12-09T16:00:00Z'),
    mkt('Renatha', '2026-12-08T16:00:00Z'),
    mkt('Bianca', '2026-12-01T02:00:00Z'),   // novembro em Brasília: não conta no mês
    mkt('Bianca', '2026-11-20T16:00:00Z')] };
  assert.deepEqual(total(e), { Bianca: 0, Ramon: 1, Renatha: 2, Thyago: 2 });
  assert.equal(v(e).ultimo, 'Thyago'); assert.equal(prox(e), 'Bianca');
  assert.deepEqual(v(e).empatados, ['Bianca']);
  // Em janeiro todo mundo começa do zero
  assert.deepEqual(m.vezDaFila(e, Date.UTC(2027, 0, 2, 15)).contagem.map(function (k) { return k.total; }), [0, 0, 0, 0]);
  // Ajuste mais novo (consultor renomeado ou removido) vale sobre o histórico
  assert.equal(m.ultimoDaFila(Object.assign({}, e, { ultimoConsultorEm: '2026-12-15T20:00:00Z' }), AGORA), 'Ramon');
  assert.equal(m.ultimoDaFila({ consultores: c4(), ultimoConsultor: 'Bianca', historico: [] }, AGORA), 'Bianca');
  // Lead feito com o nome antigo conta para o consultor renomeado
  e.consultores[1] = { nome: 'Ramon Souza', ativo: true, nomesAntigos: ['Ramon'] };
  assert.equal(total(e)['Ramon Souza'], 1);

  // Desempate pela ordem do rodízio (os números da lista), a partir do último que recebeu na ordem; não por quem está há mais tempo sem receber
  const ordem = function (ultimoForaDaOrdem) {
    return { consultores: ['Ana', 'Bia', 'Caio', 'Duda'].map(function (n) { return { nome: n, ativo: true }; }), ultimoConsultor: '', historico: [
      mkt('Ana', '2026-12-16T12:03:00Z', ultimoForaDaOrdem ? { foraDaOrdem: true } : {}),
      mkt('Bia', '2026-12-16T12:02:00Z'), mkt('Caio', '2026-12-16T12:01:00Z'), mkt('Duda', '2026-12-16T12:00:00Z')] };
  };
  e = ordem(false);
  assert.equal(v(e).ponteiro, 'Ana'); assert.equal(prox(e), 'Bia'); assert.equal(v(e).naOrdem, 'Bia');
  assert.deepEqual(v(e).empatados, ['Bia', 'Caio', 'Duda', 'Ana']);
  // Quem recebeu fora da ordem (vez guardada, atraso) não mexe na ordem: ela continua do último que recebeu na ordem
  e = ordem(true);
  assert.equal(v(e).ultimo, 'Ana'); assert.equal(v(e).ponteiro, 'Bia'); assert.equal(prox(e), 'Caio');
  // Ajuste mais novo (consultor renomeado ou removido) também vale para a ordem
  e.ultimoConsultor = 'Duda'; e.ultimoConsultorEm = '2026-12-16T13:00:00Z';
  assert.equal(v(e).ponteiro, 'Duda'); assert.equal(prox(e), 'Ana');
  // naOrdem pula quem foi pulado agora
  e = ordem(false); e.historico.unshift({ origem: 'pulo', consultor: 'Bia', data: '2026-12-16T12:04:00Z' });
  assert.equal(v(e).naOrdem, 'Caio'); assert.equal(prox(e), 'Caio');

  // Na prática: cada registro vai para o próximo, como a página faz (Distribuir.submit): quem não é o próximo pela
  // ordem do rodízio recebe fora da ordem (foraDaOrdem)
  const fila = function (nomes) {
    const e = { consultores: (nomes || ['Ana', 'Bia', 'Caio', 'Duda']).map(function (n) { return { nome: n, ativo: true }; }), ultimoConsultor: 'Duda', historico: [] };
    let min = 0;
    const reg = function (x) {
      const vez = v(e);
      const r = Object.assign({ consultor: vez.proximo, data: new Date(Date.UTC(2026, 11, 16, 12, min++)).toISOString() }, x);
      if (m.contaNaFila(r) && vez.proximo !== vez.naOrdem) r.foraDaOrdem = true;
      e.historico.unshift(r); return r.consultor;
    };
    return { e: e, lead: function (origemLead) { return reg({ origem: 'fila', origemLead: origemLead || 'Lead Marketing' }); },
      leads: function (n) { const r = []; for (let i = 0; i < n; i++) r.push(reg({ origem: 'fila', origemLead: 'Lead Marketing' })); return r; },
      pular: function (ocupado) { return reg({ origem: 'pulo', guardaVez: ocupado }); }, prox: function () { return prox(e); } };
  };
  // Todos empatados: segue o rodízio, um para cada
  let f = fila();
  assert.deepEqual(f.leads(8), ['Ana', 'Bia', 'Caio', 'Duda', 'Ana', 'Bia', 'Caio', 'Duda']);
  // Webmotors fica com o próximo e não muda a vez; Indicação conta e a fila anda
  assert.equal(f.lead('Lead Webmotors'), 'Ana'); assert.equal(f.prox(), 'Ana');
  assert.equal(f.lead('Indicação'), 'Ana'); assert.equal(f.prox(), 'Bia');
  assert.deepEqual(total(f.e), { Ana: 3, Bia: 2, Caio: 2, Duda: 2 });
  assert.deepEqual(f.leads(3), ['Bia', 'Caio', 'Duda']);
  // Pulo "ocupado": o lead daquela hora vai para o seguinte; a pessoa continua com menos e recebe antes de quem já recebeu
  assert.equal(f.pular(true), 'Ana'); assert.equal(f.prox(), 'Bia');
  assert.equal(v(f.e).contagem[0].pulado, true);
  assert.deepEqual(f.leads(4), ['Bia', 'Ana', 'Caio', 'Duda']);
  assert.deepEqual(total(f.e), { Ana: 4, Bia: 4, Caio: 4, Duda: 4 });   // ninguém perdeu lead
  // Ainda ocupada: pula de novo; o lead vai para o seguinte e ela continua na frente
  f = fila(); f.leads(4);
  f.pular(true); f.lead(); assert.equal(f.prox(), 'Ana');
  assert.equal(f.pular(true), 'Ana'); assert.equal(f.lead(), 'Caio'); assert.equal(f.prox(), 'Ana');
  assert.deepEqual(f.leads(3), ['Ana', 'Duda', 'Ana']);   // fecha a rodada com Duda; a seguinte começa pela ordem (Ana é a 1ª)
  // Duas puladas seguidas: o lead vai para a terceira; depois as duas
  f = fila(); f.leads(4); f.pular(true); assert.equal(f.pular(true), 'Bia');
  assert.deepEqual(f.leads(4), ['Caio', 'Ana', 'Bia', 'Duda']);
  // Vez guardada: teve a vez pulada e ainda não recebeu; no empate, recebe antes dos outros da mesma rodada
  f = fila(); f.leads(4);                                          // todos com 1; Ana é a próxima na ordem
  f.e.historico.unshift({ origem: 'pulo', consultor: 'Caio', data: '2026-12-16T13:00:00Z' });   // Caio pulado fora da vez
  assert.equal(v(f.e).contagem[2].guardada, true); assert.equal(v(f.e).contagem[0].guardada, false);
  assert.equal(f.lead(), 'Ana');                                   // pulado: fica fora deste lead
  assert.equal(f.prox(), 'Caio');                                  // vez guardada vale antes de Bia (a próxima na ordem)
  assert.equal(f.lead(), 'Caio'); assert.equal(v(f.e).contagem[2].guardada, false);   // recebeu: a vez guardada sai
  assert.equal(f.e.historico[0].foraDaOrdem, true); assert.equal(v(f.e).ponteiro, 'Ana');   // recebeu fora da ordem
  assert.deepEqual(f.leads(2), ['Bia', 'Duda']);                   // a ordem continua de Ana
  // Todos pulados: o lead vai para quem tem menos mesmo assim
  f = fila(['Ana', 'Bia']); f.pular(true); f.pular(true); assert.equal(f.prox(), 'Ana');
  // Pulo antigo (sem guardaVez ou com guardaVez false) também não conta: a conta é só de leads recebidos
  f = fila(); f.leads(4); assert.equal(f.pular(false), 'Ana');
  assert.deepEqual(total(f.e), { Ana: 1, Bia: 1, Caio: 1, Duda: 1 });
  assert.deepEqual(f.leads(4), ['Bia', 'Ana', 'Caio', 'Duda']);
  assert.deepEqual(total(f.e), { Ana: 2, Bia: 2, Caio: 2, Duda: 2 });
  f.e.historico.unshift({ origem: 'pulo', consultor: 'Bia', data: '2026-12-16T13:00:00Z' }, { origem: 'pulo', consultor: 'Bia', data: '2026-12-16T13:01:00Z' });
  assert.equal(total(f.e).Bia, 2);
  assert.equal(v(f.e).contagem[1].leads, 2);
  // Quem ficou para trás recebe primeiro, até empatar
  f = fila(); f.e.consultores[2].ativo = false; f.leads(6);   // Caio pausado: Ana, Bia e Duda com 2
  assert.deepEqual(total(f.e), { Ana: 2, Bia: 2, Caio: 0, Duda: 2 });
  f.e.consultores[2].ativo = true;                            // voltou sem ajuste: recebe o que faltou, fora da ordem
  assert.deepEqual(f.leads(3), ['Caio', 'Caio', 'Ana']);       // e a ordem continua de Duda
  // Voltou da pausa com o ajuste do mês (a página grava ao reativar): entra empatado e segue a fila
  f = fila(); f.e.consultores[2].ativo = false; f.leads(6);
  f.e.consultores[2].ativo = true; f.e.consultores[2].empate = { mes: '2026-12', n: 2 };
  assert.deepEqual(total(f.e), { Ana: 2, Bia: 2, Caio: 2, Duda: 2 });
  assert.deepEqual(f.leads(4), ['Ana', 'Bia', 'Caio', 'Duda']);   // empatado: segue a ordem do rodízio
  f.e.consultores[2].empate = { mes: '2026-11', n: 9 };            // ajuste de outro mês não vale
  assert.equal(total(f.e).Caio, 1);
  // Pausado não recebe
  f = fila(); f.e.consultores[0].ativo = false; assert.deepEqual(f.leads(3), ['Bia', 'Caio', 'Duda']);
  f.e.consultores.forEach(function (c) { c.ativo = false; }); assert.equal(f.prox(), null);
  console.log('ok: avisos');
});
