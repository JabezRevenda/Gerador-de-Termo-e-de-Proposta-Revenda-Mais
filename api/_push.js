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

/* Origem do lead: Lead Marketing, Lead Webmotors, Indicação ou '' (sem origem). A mesma regra da página (origemLeadDe):
 * vale a escolhida no registro; nos antigos, a do canal e, se o canal não diz, a da aba. Pulo não é lead. */
const ORIGEM_DO_CANAL = { 'Indicação': 'Indicação', Webmotors: 'Lead Webmotors', 'Lead Webmotors': 'Lead Webmotors' };
['Paid Search', 'Organic Search', 'Direct', 'E-mail', 'Social', 'Referral', 'Instagram', 'Google', 'Webinar Renave', 'Webinar Financeiro']
  .forEach(function (c) { ORIGEM_DO_CANAL[c] = 'Lead Marketing'; });
const ORIGEM_DA_ABA = { rede: 'Lead Webmotors', mkt: 'Lead Marketing' };
const de = function (mapa, k) { return Object.prototype.hasOwnProperty.call(mapa, k) ? mapa[k] : ''; };
export function origemLeadDe(x) {
  if (!x || x.origem === 'pulo') return '';
  return typeof x.origemLead === 'string' ? x.origemLead : de(ORIGEM_DO_CANAL, x.canal) || de(ORIGEM_DA_ABA, x.origem) || '';
}

/** Mês (AAAA-MM) no horário de Brasília (UTC-3, sem horário de verão), igual na página e no servidor. */
export function mesDaFila(quando) { const t = typeof quando === 'number' ? quando : Date.parse(quando); return Number.isNaN(t) ? '' : new Date(t - 3 * 3600000).toISOString().slice(0, 7); }

/** Origens de lead que entram na conta da fila (a mesma lista da página). */
export const ORIGENS_QUE_CONTAM = ['Lead Marketing', 'Indicação'];

/** O registro entra na conta da fila? Só lead de Marketing ou Indicação (de qualquer aba: fila ou Lead Marketing).
 *  Pulo não é lead e nunca conta; Lead Webmotors e lead sem origem também não. A mesma regra da página (contaNaFila). */
export function contaNaFila(x) {
  if (!x || !x.consultor || x.origem === 'pulo') return false;
  return ORIGENS_QUE_CONTAM.indexOf(origemLeadDe(x)) !== -1;
}

/** Fila de reuniões, lida do histórico. A mesma regra da página (vezDaFila em distribuidor.html):
 *  - conta, para cada consultor do rodízio, os leads de Marketing e Indicação recebidos no mês (contaNaFila), mais o ajuste de quem
 *    entrou ou voltou de pausa no mês (c.empate = { mes, n }: entra empatado com quem tem menos). O lead feito com um
 *    nome antigo do consultor (c.nomesAntigos, gravado ao renomear) conta para ele;
 *  - o próximo lead vai para o ativo com menos. Empate: primeiro quem está com a vez guardada; depois, a ordem do
 *    rodízio (a lista de consultores) a partir do ponteiro: quem recebeu por último pela fila NA ORDEM. Assim a fila anda na ordem, e a
 *    conta do mês só passa alguém na frente quando está atrás (atestado, folga sem pausa...);
 *  - pulo não é lead e não conta: quem foi pulado sai da disputa só pelo lead daquela hora: volta no registro seguinte pela fila (de qualquer origem);
 *  - vez guardada: teve a vez pulada e ainda não recebeu lead que conta desde então (sai quando recebe);
 *  - naOrdem = quem seria o próximo só pela ordem do rodízio (o primeiro depois do ponteiro, fora quem foi pulado agora);
 *    quem recebe e não é essa pessoa (vez guardada, atraso) recebe fora da ordem: a página grava foraDaOrdem no registro
 *    e ele não mexe no ponteiro (o último que recebeu na ordem), como a antiga vez guardada;
 *  - o histórico vem do mais novo para o mais velho (cada registro entra no começo), e é essa ordem que vale para o pulo
 *    e para a vez guardada, não o relógio de cada computador.
 *    Renomear/remover consultor grava ultimoConsultor + ultimoConsultorEm, que vale se for mais novo.
 *  agora: quando (ms), para saber o mês. Devolve { mes, ultimo, ponteiro, contagem: [{ nome, ativo, leads, empate, total,
 *  pulado, guardada, ha }], proximo: nome ou null, naOrdem: nome ou null, empatados: [nomes] }. ultimo = quem recebeu por último pela fila;
 *  ponteiro = o último que recebeu na ordem; ha = posição do último recebimento no histórico (Infinity = nunca). */
export function vezDaFila(estado, agora) {
  const mes = mesDaFila(agora === undefined ? Date.now() : agora);
  const lista = estado.consultores || [];
  const dono = new Map();   // norm(nome ou nome antigo) → posição no rodízio
  lista.forEach(function (c, i) { [c.nome].concat(c.nomesAntigos || []).forEach(function (n) { const k = norm(n); if (k && !dono.has(k)) dono.set(k, i); }); });
  const contagem = lista.map(function (c) {
    const empate = c.empate && c.empate.mes === mes ? Math.max(0, Math.floor(Number(c.empate.n)) || 0) : 0;
    return { nome: c.nome, ativo: !!c.ativo, leads: 0, empate: empate, total: empate, pulado: false, guardada: false, ha: Infinity };
  });
  let ultimo = '', tUltimo = -Infinity, ponteiro = '', tPonteiro = -Infinity, depoisDoUltimoLead = true;
  (estado.historico || []).forEach(function (x, pos) {
    if (!x || !x.consultor) return;
    const i = dono.get(norm(x.consultor));
    const k = i === undefined ? null : contagem[i];
    if (x.origem === 'pulo' && depoisDoUltimoLead && k) k.pulado = true;   // pulado depois do último registro pela fila
    if (x.origem === 'pulo' && k && k.ha === Infinity) k.guardada = true;  // pulado depois do último lead que recebeu
    if (x.origem === 'fila') {
      depoisDoUltimoLead = false;
      if (contaNaFila(x)) {
        const nome = k ? k.nome : x.consultor;
        if (!ultimo) { ultimo = nome; tUltimo = Date.parse(x.data) || 0; }
        if (!ponteiro && !x.foraDaOrdem) { ponteiro = nome; tPonteiro = Date.parse(x.data) || 0; }
      }
    }
    if (!k || !contaNaFila(x)) return;
    if (k.ha === Infinity) k.ha = pos;
    if (mesDaFila(x.data) !== mes) return;
    k.leads++;
    k.total++;
  });
  const ajuste = estado.ultimoConsultorEm ? Date.parse(estado.ultimoConsultorEm) : NaN;
  if (!ultimo || (!Number.isNaN(ajuste) && ajuste > tUltimo)) ultimo = estado.ultimoConsultor || '';
  if (!ponteiro || (!Number.isNaN(ajuste) && ajuste > tPonteiro)) ponteiro = estado.ultimoConsultor || '';
  const ativos = contagem.filter(function (k) { return k.ativo; });
  const livres = ativos.filter(function (k) { return !k.pulado; });
  const concorrem = livres.length ? livres : ativos;
  if (!concorrem.length) return { mes: mes, ultimo: ultimo, ponteiro: ponteiro, contagem: contagem, proximo: null, naOrdem: null, empatados: [] };
  const menor = Math.min.apply(null, concorrem.map(function (k) { return k.total; }));
  const empatados = concorrem.filter(function (k) { return k.total === menor; });
  // Desempate: vez guardada; depois, a ordem do rodízio a partir do ponteiro (o último que recebeu na ordem)
  const u = dono.has(norm(ponteiro)) ? dono.get(norm(ponteiro)) : -1;   // nome antigo também vale
  const roda = function (k) { return (contagem.indexOf(k) - u - 1 + lista.length) % lista.length; };
  const ordem = empatados.slice().sort(function (a, b) {
    if (a.guardada !== b.guardada) return a.guardada ? -1 : 1;
    return roda(a) - roda(b);
  });
  const naOrdem = concorrem.reduce(function (a, b) { return roda(b) < roda(a) ? b : a; });
  return { mes: mes, ultimo: ultimo, ponteiro: ponteiro, contagem: contagem, proximo: ordem[0].nome, naOrdem: naOrdem.nome,
    empatados: ordem.map(function (k) { return k.nome; }) };
}

/** Último que recebeu pela fila um lead que conta (vezDaFila). */
export function ultimoDaFila(estado, agora) { return vezDaFila(estado, agora).ultimo; }

/** Próximo da fila: o ativo com menos leads de Marketing e Indicação no mês; empate, a vez guardada e depois a ordem do rodízio (vezDaFila). */
export function proximo(estado, agora) { return vezDaFila(estado, agora).proximo; }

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
