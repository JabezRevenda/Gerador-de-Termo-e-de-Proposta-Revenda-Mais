// Teste do registro de acessos (api/_registro.js e api/acessos.js) com um Blob falso. Rodar: node testes/acessos.test.js
import assert from 'node:assert/strict';
import { blob } from '../api/_comum.js';
import { POST } from '../api/acessos.js';
import { registrar, mudancasDistribuidor, aparelho, diaDe } from '../api/_registro.js';
import { sessoes } from '../api/_sessao.js';
import { logar } from './falsos.js';
logar(sessoes, { nome: 'Giovanna Alves', email: 'gi@x.com', papel: 'sdr', permissoes: ['distribuidor'] });

const mem = new Map();
let n = 0;
blob.get = async function (c) { const v = mem.get(c); return v ? { statusCode: 200, stream: new Response(v.corpo).body, blob: { etag: v.etag } } : null; };
blob.put = async function (c, corpo, op) {
  const v = mem.get(c);
  if ((v && !op.allowOverwrite) || (op.ifMatch && (!v || v.etag !== op.ifMatch))) { const e = new Error('versão'); e.name = 'BlobPreconditionFailedError'; throw e; }
  mem.set(c, { corpo: corpo, etag: 'e' + (++n) }); return {};
};
const pedido = function (corpo) {
  return new Request('http://x/api/acessos', { method: 'POST', body: JSON.stringify(corpo), headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0', 'x-forwarded-for': '200.1.2.3, 10.0.0.1' } });
};

// Abrir uma ferramenta registra quem, onde e de qual aparelho; várias ao mesmo tempo não se perdem
await Promise.all(['hub', 'distribuidor', 'processos'].map(function (f) { return POST(pedido({ acao: 'registrar', ferramenta: f, _quem: { nome: 'Giovanna Alves', email: 'gi@x.com' } })); }));
assert.equal((await POST(pedido({ acao: 'registrar', ferramenta: 'qualquer' }))).status, 400);
assert.equal((await POST(pedido({ acao: 'listar' }))).status, 403);   // ver o registro é só com a permissão "acessos"
logar(sessoes, { nome: 'Jabez', email: 'jabez@x.com', papel: 'gestor', permissoes: ['acessos'] });
let r = await (await POST(pedido({ acao: 'listar' }))).json();
assert.equal(r.eventos.length, 3);
assert.deepEqual(r.eventos.map(function (e) { return e.acao; }).sort(), ['Abriu Distribuidor de Leads', 'Abriu Hub Comercial', 'Abriu Processos Comerciais']);
assert.equal(r.eventos[0].nome, 'Giovanna Alves'); assert.equal(r.eventos[0].ip, '200.1.2.3'); assert.equal(r.eventos[0].aparelho, 'Chrome · Windows');
assert.equal(aparelho('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17.0 Mobile Safari/604.1'), 'Safari · iPhone/iPad');

// Distribuidor: a fila é lida do histórico. Trocar o consultor de um Lead Marketing do mês muda o próximo e aparece no registro
const cons = ['Bianca', 'Ramon', 'Renatha', 'Thyago'].map(function (nome, i) { return { id: 'c' + i, nome: nome, ativo: true }; });
const base = { redes: [], marketing: [], consultores: cons, sdrs: [], ultimoConsultor: 'Thyago', historico: [{ id: 'h1', data: new Date().toISOString(), origem: 'fila', origemLead: 'Lead Marketing', consultor: 'Thyago', lead: { nome: 'Andrade' } }] };
const mexida = Object.assign({}, base, { historico: [Object.assign({}, base.historico[0], { consultor: 'Ramon' })] });
assert.deepEqual(mudancasDistribuidor(base, mexida), ['Editou a distribuição de Andrade: consultor de Thyago para Ramon', 'Mudou a fila pelo histórico: o próximo era Bianca, agora é Renatha']);
// Ajuste do mês (entrar empatado) aparece no registro
const empatou = Object.assign({}, base, { consultores: cons.map(function (c) { return c.nome === 'Ramon' ? Object.assign({}, c, { empate: { mes: '2026-12', n: 4 } }) : c; }) });
assert.deepEqual(mudancasDistribuidor(base, empatou), ['Ajustou a fila de Ramon para o mesmo número de quem tem menos: conta 4 leads a mais no mês']);
assert.deepEqual(mudancasDistribuidor(empatou, base), ['Tirou o ajuste da fila de Ramon']);
// O campo antigo "último consultor" sozinho não muda mais a fila (o histórico manda)
assert.deepEqual(mudancasDistribuidor(base, Object.assign({}, base, { ultimoConsultor: 'Ramon' })), []);
// Consultor externo marcado na Gestão e reunião como negociação direta
assert.deepEqual(mudancasDistribuidor(base, Object.assign({}, base, { externos: ['Allan'] })), ['Marcou Allan como consultor externo']);
assert.deepEqual(mudancasDistribuidor(Object.assign({}, base, { externos: ['Allan'] }), base), ['Tirou Allan dos consultores externos']);
const direta = Object.assign({}, base, { historico: [Object.assign({}, base.historico[0], { realizada: 'Negociação direta' })] });
assert.deepEqual(mudancasDistribuidor(base, direta), ['Marcou a reunião de Andrade: negociação direta']);
// Cadência do SDR na ficha do lead: uma frase para cada mudança
const cad = function (m) { return Object.assign({}, base, { historico: [Object.assign({}, base.historico[0], m)] }); };
const m1 = { c: 'Limbo', id: 'm1', t: 'Abertura', em: 'x', por: 'Bia', r: '' }, m1r = Object.assign({}, m1, { r: 'x' }), limbo = cad({ cadenciaSdr: 'Limbo', motivoNao: '', cadMsgs: [] });
assert.deepEqual(mudancasDistribuidor(base, limbo), ['Colocou Andrade na cadência do SDR: Limbo']);
assert.deepEqual(mudancasDistribuidor(limbo, cad({ cadenciaSdr: 'Limbo', motivoNao: '', cadMsgs: [m1] })), ['Marcou como enviada para Andrade a mensagem "Abertura" (Limbo)']);
assert.deepEqual(mudancasDistribuidor(cad({ cadenciaSdr: 'Limbo', cadMsgs: [m1] }), cad({ cadenciaSdr: 'Limbo', cadMsgs: [m1r] })), ['Marcou que Andrade respondeu à mensagem "Abertura" (Limbo)']);
assert.deepEqual(mudancasDistribuidor(cad({ cadenciaSdr: 'Limbo', cadMsgs: [m1r] }), cad({ cadenciaSdr: 'Limbo', cadMsgs: [m1] })), ['Desfez a resposta de Andrade à mensagem "Abertura" (Limbo)']);
assert.deepEqual(mudancasDistribuidor(cad({ cadenciaSdr: 'Limbo', cadMsgs: [m1] }), limbo), ['Desmarcou o envio para Andrade da mensagem "Abertura" (Limbo)']);
assert.deepEqual(mudancasDistribuidor(limbo, cad({ cadenciaSdr: 'Limbo', motivoNao: 'Preço', cadMsgs: [] })), ['Marcou o motivo de não avanço de Andrade: Preço']);
assert.deepEqual(mudancasDistribuidor(limbo, cad({ cadenciaSdr: '', motivoNao: '', cadMsgs: [] })), ['Tirou Andrade da cadência do SDR']);

// Distribuir pela fila também muda o último consultor, mas isso não é "à mão"
const distribuiu = Object.assign({}, base, { ultimoConsultor: 'Bianca', historico: [{ id: 'h2', data: '2026-12-01T17:00:00Z', origem: 'fila', consultor: 'Bianca', idLead: '169', lead: { nome: 'Loja X' } }].concat(base.historico) });
assert.deepEqual(mudancasDistribuidor(base, distribuiu), ['Distribuiu o lead Loja X (ID 169) para Bianca pela fila de reuniões']);
// Pausar, excluir do histórico e cadastrar SDR
const mexeuTudo = Object.assign({}, base, { historico: [], consultores: cons.map(function (c) { return c.nome === 'Ramon' ? Object.assign({}, c, { ativo: false }) : c; }), sdrs: [{ id: 's1', nome: 'Beatriz', ativo: true }] });
assert.deepEqual(mudancasDistribuidor(base, mexeuTudo).sort(), ['Apagou todo o histórico', 'Cadastrou o SDR Beatriz', 'Excluiu do histórico: Andrade (Thyago)', 'Pausou o consultor do rodízio Ramon'].sort());
assert.deepEqual(mudancasDistribuidor(base, base), []);
// Canais e status novos (Bases → Canais e status)
const listas = Object.assign({}, base, { canaisNovos: [{ id: 'c1', nome: 'TikTok' }], statusNovos: [{ id: 'e1', nome: 'Proposta enviada', cor: '#f97316' }] });
assert.deepEqual(mudancasDistribuidor(base, listas), ['Cadastrou o canal TikTok', 'Cadastrou o status Proposta enviada']);
const listas2 = Object.assign({}, listas, { canaisNovos: [{ id: 'c1', nome: 'Tik Tok' }], statusNovos: [{ id: 'e1', nome: 'Proposta enviada', cor: '#ec4899' }], ordemStatus: ['Proposta enviada', 'Aguardando'] });
assert.deepEqual(mudancasDistribuidor(listas, listas2), ['Renomeou o canal TikTok para Tik Tok', 'Mudou a cor do status Proposta enviada', 'Mudou a ordem dos status: Proposta enviada, Aguardando']);
assert.deepEqual(mudancasDistribuidor(listas2, Object.assign({}, listas2, { statusNovos: [{ id: 'e1', nome: 'Proposta', cor: '#ec4899' }], ordemStatus: ['Proposta', 'Aguardando'] })), ['Renomeou o status Proposta enviada para Proposta']);
assert.deepEqual(mudancasDistribuidor(listas2, base), ['Tirou o canal Tik Tok da lista', 'Tirou o status Proposta enviada da lista']);
// Kanban e ficha: status e reunião viram frases próprias (sem "Editou" junto)
const andou = Object.assign({}, base, { historico: [Object.assign({}, base.historico[0], { status: 'Demonstração agendada', realizada: 'Não', movimentos: [{ campo: 'status' }] })] });
assert.deepEqual(mudancasDistribuidor(base, andou), ['Mudou o status de Andrade: sem status → Demonstração agendada', 'Marcou a reunião de Andrade: no-show']);

// O arquivo do dia é o de São Paulo
await registrar(null, { nome: 'Ana', email: '' }, 'hub', ['Salvou o Controle do mês', '']);
assert.equal(JSON.parse(mem.get('logs/' + diaDe() + '.json').corpo).length, 4);
console.log('ok: acessos');
