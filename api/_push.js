// Aviso no navegador mesmo com o site fechado (Web Push). Cada pessoa que liga o sino no Distribuidor
// guarda aqui a "inscrição" do navegador dela; quando a fila manda lead para ela, o servidor avisa.
// As chaves (VAPID) são criadas sozinhas no primeiro uso e ficam no Blob privado: nada para configurar na Vercel.
import webpush from 'web-push';
import { get, put, list, del } from '@vercel/blob';

export const blob = { get, put, list, del };   // trocado por um falso no teste (testes/avisos.test.js)
export const envio = { mandar: (sub, corpo, op) => webpush.sendNotification(sub, corpo, op) };

const CHAVES = 'avisos/_chaves.json';

async function ler(caminho) {
  const r = await blob.get(caminho, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return JSON.parse(await new Response(r.stream).text());
}
function gravar(caminho, dados, sobrescrever) {
  return blob.put(caminho, JSON.stringify(dados), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: !!sobrescrever });
}

export async function chaves() {
  const ja = await ler(CHAVES);
  if (ja) return ja;
  const novas = webpush.generateVAPIDKeys();
  try { await gravar(CHAVES, novas, false); return novas; }
  catch (e) { return ler(CHAVES); }   // outra função criou ao mesmo tempo: vale a dela
}

export const norm = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); };
export function caminhoDo(email) { return 'avisos/' + email.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json'; }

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
  let cursor;
  do {
    const pg = await blob.list({ prefix: 'avisos/', cursor: cursor });
    for (const b of pg.blobs) if (b.pathname !== CHAVES) { const p = await ler(b.pathname).catch(function () { return null; }); if (p) pessoas.push({ caminho: b.pathname, p: p }); }
    cursor = pg.hasMore ? pg.cursor : undefined;
  } while (cursor);
  const op = { vapidDetails: { subject: site, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 3600 };
  for (const a of avisos) {
    for (const x of pessoas) {
      if (!mesmaPessoa(x.p.nome, a.consultor)) continue;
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

/** Próximo da fila depois de "nome", pulando quem está pausado (a mesma regra da página). */
function proximo(estado) {
  const l = estado.consultores || [];
  if (!l.some(function (c) { return c.ativo; })) return null;
  const i = l.findIndex(function (c) { return norm(c.nome) === norm(estado.ultimoConsultor); });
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
  if (antes && p1 && p1 !== p0) avisos.push({ consultor: p1, titulo: 'Você é o próximo da fila', corpo: 'A próxima reunião do rodízio é sua.', tag: 'rm-proximo' });
  return avisos;
}
