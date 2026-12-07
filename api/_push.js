// Aviso no navegador mesmo com o site fechado (Web Push). Cada pessoa que liga o sino no Distribuidor
// guarda aqui a "inscrição" do navegador dela; quando a fila manda lead para ela, o servidor avisa.
// As chaves (VAPID) são criadas sozinhas no primeiro uso e ficam no Blob privado: nada para configurar na Vercel.
import webpush from 'web-push';
import { blob, lerJson, gravarJson, listar, slug, norm } from './_comum.js';
import { banco, pode } from './_sessao.js';
import { VER_PROXIMO } from './_permissoes.js';

export { blob, norm };   // blob: trocado por um falso no teste (testes/avisos.test.js)
export const envio = { mandar: (sub, corpo, op) => webpush.sendNotification(sub, corpo, op) };
// Aviso que pede permissão (ex.: "Você é o próximo da fila"): confere a pessoa no cadastro. Trocado no teste.
export const quem = {
  async pode(email, permissoes) {
    const u = email ? await banco.porEmail(email) : null;
    return !!u && u.ativo !== false && pode(u, ...permissoes);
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

/** Avisos = [{ consultor, titulo, corpo, tag }]. Manda para os navegadores de cada consultor. */
export async function avisar(avisos, site) {
  if (!avisos.length) return;
  const k = await chaves();
  const pessoas = [];
  for (const c of await listar('avisos/')) {
    if (c === CHAVES) continue;
    const p = await ler(c).catch(function () { return null; });
    if (p) pessoas.push({ caminho: c, p: p });
  }
  const op = { vapidDetails: { subject: site, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 3600 };
  for (const a of avisos) {
    for (const x of pessoas) {
      if (!mesmaPessoa(x.p.nome, a.consultor)) continue;
      if (a.precisa && !(await quem.pode(x.p.email, a.precisa).catch(function (e) { console.error(e); return false; }))) continue;
      const mortas = [];
      for (const s of x.p.subs) {
        try { await envio.mandar(s, JSON.stringify({ titulo: a.titulo, corpo: a.corpo, tag: a.tag }), op); }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) mortas.push(s.endpoint); else console.error(e); }
      }
      if (mortas.length) {   // navegador desinstalado ou aviso desligado: tira da lista
        x.p.subs = x.p.subs.filter(function (s) { return mortas.indexOf(s.endpoint) === -1; });
        await gravar(x.caminho, x.p, true).catch(console.error);
      }
    }
  }
}

/** Último consultor da fila, lido do histórico: o registro mais recente da fila de reuniões ou de pulo.
 *  Renomear/remover consultor grava ultimoConsultor + ultimoConsultorEm, que vale se for mais novo.
 *  Sem nada da fila no histórico, vale ultimoConsultor. A mesma regra da página (Domain.lastConsultant). */
export function ultimoDaFila(estado) {
  let melhor = '', t0 = -Infinity;
  (estado.historico || []).forEach(function (x) {
    if ((x.origem !== 'fila' && x.origem !== 'pulo') || !x.consultor) return;
    const t = Date.parse(x.data) || 0;
    if (t > t0) { melhor = x.consultor; t0 = t; }
  });
  if (!melhor) return estado.ultimoConsultor || '';
  const ajuste = estado.ultimoConsultorEm ? Date.parse(estado.ultimoConsultorEm) : NaN;
  return !Number.isNaN(ajuste) && ajuste > t0 ? estado.ultimoConsultor : melhor;
}

/** Próximo da fila depois do último, pulando quem está pausado (a mesma regra da página). */
export function proximo(estado) {
  const l = estado.consultores || [];
  if (!l.some(function (c) { return c.ativo; })) return null;
  const ultimo = ultimoDaFila(estado);
  const i = l.findIndex(function (c) { return norm(c.nome) === norm(ultimo); });
  for (let p = 1; p <= l.length; p++) { const c = l[((i < 0 ? -1 : i) + p + l.length) % l.length]; if (c.ativo) return c.nome; }
  return null;
}

/** O que mudou na fila entre duas versões do Distribuidor e quem deve ser avisado. */
export function avisosDaMudanca(antes, depois) {
  const ids = new Set(((antes && antes.historico) || []).map(function (x) { return x.id; }));
  const avisos = [];
  for (const x of depois.historico) {
    if (ids.has(x.id) || x.origem === 'pulo' || !x.consultor) continue;
    avisos.push({ consultor: x.consultor, titulo: 'Lead novo para você',
      corpo: ((x.lead && x.lead.nome) || 'Lead') + (x.local ? ' · ' + x.local : '') + (x.por ? ' (passado por ' + String(x.por).split(' ')[0] + ')' : ''),
      tag: 'rm-lead-' + x.id });
  }
  const p0 = antes ? proximo(antes) : null, p1 = proximo(depois);
  if (antes && p1 && p1 !== p0) avisos.push({ consultor: p1, titulo: 'Você é o próximo da fila', corpo: 'A próxima reunião do rodízio é sua.', tag: 'rm-proximo', precisa: VER_PROXIMO });
  return avisos;
}
