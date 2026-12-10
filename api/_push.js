// Aviso no navegador e no celular mesmo com o site fechado (Web Push). Cada pessoa que liga os avisos (no sino
// do Distribuidor, na janela da diretriz ou em Decisões e diretrizes) guarda aqui a "inscrição" do navegador dela.
// O servidor avisa quando a fila manda lead para ela (avisar) e quando a diretoria publica uma diretriz (avisarTodos).
// As chaves (VAPID) são criadas sozinhas no primeiro uso e ficam no Blob privado: nada para configurar na Vercel.
import webpush from 'web-push';
import { blob, lerJson, gravarJson, listar, slug, norm } from './_comum.js';
import { banco, pode } from './_sessao.js';
import { VER_PROXIMO, alcanca } from './_permissoes.js';

export { blob, norm };   // blob: trocado por um falso no teste (testes/avisos.test.js)
export const envio = { mandar: (sub, corpo, op) => webpush.sendNotification(sub, corpo, op) };
// Aviso que pede permissão (ex.: "Você é o próximo da fila"): confere a pessoa no cadastro. Trocado no teste.
export const quem = {
  async pode(email, permissoes) {
    const u = email ? await banco.porEmail(email) : null;
    return !!u && u.ativo !== false && pode(u, ...permissoes);
  },
  // Aviso para todos: a pessoa no cadastro (papel = público do aviso; inativa ou sem cadastro não recebe)
  async usuario(email) {
    const u = email ? await banco.porEmail(email) : null;
    return u && u.ativo !== false ? u : null;
  }
};

const CHAVES = 'avisos/_chaves.json';

async function ler(caminho) { const r = await lerJson(caminho); return r && r.dados; }
function gravar(caminho, dados, sobrescrever) { return gravarJson(caminho, dados, { sobrescrever: sobrescrever }); }

export async function chaves() {
  const ja = await ler(CHAVES);
  if (ja) return ja;
  const novas = webpush.generateVAPIDKeys();
  try { await gravar(CHAVES, novas, false); return novas; }
  catch (e) { return ler(CHAVES); }   // outra função criou ao mesmo tempo: vale a dela
}

export function caminhoDo(email) { return 'avisos/' + slug(email) + '.json'; }

/** "Ramon" (nome na fila) casa com o perfil "Ramon Souza". */
export function mesmaPessoa(perfil, consultor) {
  const n = norm(perfil), c = norm(consultor);
  return !!c && (n === c || n.startsWith(c + ' '));
}

export async function inscrever(email, nome, sub) {
  const caminho = caminhoDo(email);
  const atual = (await ler(caminho)) || { subs: [] };
  const subs = [{ endpoint: sub.endpoint, keys: sub.keys }].concat(atual.subs.filter(function (s) { return s.endpoint !== sub.endpoint; })).slice(0, 5);
  await gravar(caminho, { nome: nome, email: email, subs: subs }, true);
}
export async function sair(email, endpoint) {
  const caminho = caminhoDo(email);
  const atual = await ler(caminho);
  if (!atual) return;
  await gravar(caminho, Object.assign(atual, { subs: atual.subs.filter(function (s) { return s.endpoint !== endpoint; }) }), true);
}

/** Todas as inscrições guardadas: [{ caminho, p: { nome, email, subs } }]. */
async function inscritos() {
  const pessoas = [];
  for (const c of await listar('avisos/')) {
    if (c === CHAVES) continue;
    const p = await ler(c).catch(function () { return null; });
    if (p && Array.isArray(p.subs)) pessoas.push({ caminho: c, p: p });
  }
  return pessoas;
}
async function opcoes(site, ttl) {
  const k = await chaves();
  return { vapidDetails: { subject: site, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: ttl };
}
/** Manda para os navegadores da pessoa. Devolve em quantos chegou; a inscrição que morreu sai da lista. */
async function mandarPara(x, corpo, op) {
  let ok = 0;
  const mortas = [];
  for (const s of x.p.subs) {
    try { await envio.mandar(s, corpo, op); ok++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) mortas.push(s.endpoint); else console.error(e); }
  }
  if (mortas.length) {   // navegador desinstalado ou aviso desligado: tira da lista
    x.p.subs = x.p.subs.filter(function (s) { return mortas.indexOf(s.endpoint) === -1; });
    await gravar(x.caminho, x.p, true).catch(console.error);
  }
  return ok;
}

/** Avisos = [{ consultor, titulo, corpo, tag, precisa }]. Manda para os navegadores de cada consultor.
 *  precisa: permissões que a pessoa tem que ter (lead novo: usar o Distribuidor; o próximo da fila: vê-lo). */
export async function avisar(avisos, site) {
  if (!avisos.length) return;
  const pessoas = await inscritos();
  const op = await opcoes(site, 3600);
  for (const a of avisos) {
    for (const x of pessoas) {
      if (!mesmaPessoa(x.p.nome, a.consultor)) continue;
      if (a.precisa && !(await quem.pode(x.p.email, a.precisa).catch(function (e) { console.error(e); return false; }))) continue;
      await mandarPara(x, JSON.stringify({ titulo: a.titulo, corpo: a.corpo, tag: a.tag }), op);
    }
  }
}

/** Um aviso para todo mundo que ligou os avisos (diretriz nova da diretoria), menos quem publicou (exceto = e-mail).
 *  para: o público ('todos', 'interno', 'externo' ou 'sdr'; a liderança recebe tudo, ver alcanca em _permissoes.js).
 *  aviso = { titulo, corpo, tag, url, tipo }. Devolve em quantos aparelhos chegou. */
export async function avisarTodos(aviso, site, exceto, para) {
  const pessoas = (await inscritos()).filter(function (x) { return x.p.subs.length && !(exceto && norm(x.p.email) === norm(exceto)); });
  if (!pessoas.length) return 0;
  const op = await opcoes(site, 3 * 86400);   // celular desligado: chega quando ligar, por até 3 dias
  const corpo = JSON.stringify({ titulo: aviso.titulo, corpo: aviso.corpo, tag: aviso.tag, url: aviso.url, tipo: aviso.tipo });
  const n = await Promise.all(pessoas.map(async function (x) {
    const u = await quem.usuario(x.p.email).catch(function (e) { console.error(e); return null; });
    if (!u || !alcanca(u, para)) return 0;
    return mandarPara(x, corpo, op);
  }));
  return n.reduce(function (a, b) { return a + b; }, 0);
}

/** O registro faz a fila andar? Pulo sempre; lead da fila de reuniões, menos o Lead Webmotors
 *  (origem do lead escolhida no registro; nos antigos, o canal Webmotors). A mesma regra da página (contaNaFila). */
export function contaNaFila(x) {
  if (!x || !x.consultor) return false;
  if (x.origem === 'pulo') return true;
  if (x.origem !== 'fila') return false;
  const webmotors = typeof x.origemLead === 'string' ? x.origemLead === 'Lead Webmotors' : (x.canal === 'Webmotors' || x.canal === 'Lead Webmotors');
  return !webmotors;
}

/** Vez da fila de reuniões, lida do histórico. A mesma regra da página (vezDaFila em distribuidor.html):
 *  - o rodízio anda com o registro mais recente que conta (contaNaFila), menos o lead que devolve uma vez guardada;
 *  - pulo guardando a vez (guardaVez) deixa um lead guardado: depois que outro lead da fila é registrado, o próximo
 *    da fila vai para a pessoa (devolveVez) sem o rodízio andar. Pular de novo guardando mantém (não vira duas);
 *    pular perdendo tira. Pulo antigo e "Perde a vez" só passam a vez. Pausado espera voltar; a mais antiga primeiro;
 *  - renomear/remover consultor grava ultimoConsultor + ultimoConsultorEm, que vale se for mais novo.
 *  Devolve { ultimo, guardadas: [{ nome, n, desde, liberada }], proximo: nome ou null, devolve }. */
export function vezDaFila(estado) {
  const por = new Map();
  const de = function (nome) { const k = norm(nome); if (!por.has(k)) por.set(k, { guardou: [], devolvidas: 0, pulo: -Infinity }); return por.get(k); };
  let ultimo = '', tUltimo = -Infinity, tLead = -Infinity;
  (estado.historico || []).forEach(function (x) {
    if (!contaNaFila(x)) return;
    const t = Date.parse(x.data) || 0;
    if (!x.devolveVez && t > tUltimo) { ultimo = x.consultor; tUltimo = t; }
    const p = de(x.consultor);
    if (x.origem === 'fila') { tLead = Math.max(tLead, t); if (x.devolveVez) p.devolvidas++; return; }
    p.pulo = Math.max(p.pulo, t);
    if (!x.devolveVez) { if (x.guardaVez) p.guardou.push(t); } else if (!x.guardaVez) p.devolvidas++;
  });
  const ajuste = estado.ultimoConsultorEm ? Date.parse(estado.ultimoConsultorEm) : NaN;
  if (!ultimo || (!Number.isNaN(ajuste) && ajuste > tUltimo)) ultimo = estado.ultimoConsultor || '';
  const l = estado.consultores || [];
  const guardadas = [];
  l.forEach(function (c) {
    const p = por.get(norm(c.nome));
    if (!p || p.guardou.length <= p.devolvidas) return;
    p.guardou.sort(function (a, b) { return a - b; });
    guardadas.push({ nome: c.nome, n: p.guardou.length - p.devolvidas, desde: p.guardou[p.devolvidas], liberada: !!c.ativo && tLead > p.pulo });
  });
  guardadas.sort(function (a, b) { return a.desde - b.desde; });
  const vez = guardadas.find(function (g) { return g.liberada; });
  if (vez) return { ultimo: ultimo, guardadas: guardadas, proximo: vez.nome, devolve: true };
  let proximo = null;
  if (l.some(function (c) { return c.ativo; })) {
    const i = l.findIndex(function (c) { return norm(c.nome) === norm(ultimo); });
    for (let k = 1; k <= l.length && !proximo; k++) { const c = l[((i < 0 ? -1 : i) + k) % l.length]; if (c.ativo) proximo = c.nome; }
  }
  return { ultimo: ultimo, guardadas: guardadas, proximo: proximo, devolve: false };
}

/** Último consultor do rodízio (vezDaFila). */
export function ultimoDaFila(estado) { return vezDaFila(estado).ultimo; }

/** Próximo da fila: quem tem a vez guardada liberada; senão o seguinte do rodízio, pulando quem está pausado. */
export function proximo(estado) { return vezDaFila(estado).proximo; }

/** O que mudou na fila entre duas versões do Distribuidor e quem deve ser avisado. */
export function avisosDaMudanca(antes, depois) {
  const ids = new Set(((antes && antes.historico) || []).map(function (x) { return x.id; }));
  const avisos = [];
  for (const x of depois.historico) {
    if (ids.has(x.id) || x.origem === 'pulo' || !x.consultor) continue;
    avisos.push({ consultor: x.consultor, titulo: 'Lead novo para você',
      corpo: ((x.lead && x.lead.nome) || 'Lead') + (x.local ? ' · ' + x.local : '') + (x.por ? ' (passado por ' + String(x.por).split(' ')[0] + ')' : ''),
      tag: 'rm-lead-' + x.id, precisa: ['distribuidor'] });   // qualquer um liga os avisos (diretrizes): lead só para quem usa o Distribuidor
  }
  const p0 = antes ? proximo(antes) : null, p1 = proximo(depois);
  if (antes && p1 && p1 !== p0) avisos.push({ consultor: p1, titulo: 'Você é o próximo da fila', corpo: 'A próxima reunião do rodízio é sua.', tag: 'rm-proximo', precisa: VER_PROXIMO });
  return avisos;
}
