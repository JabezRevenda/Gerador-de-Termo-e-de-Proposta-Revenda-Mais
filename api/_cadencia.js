// Leads na cadência do SDR (Processos, Follow-up SDR): quem está em cada cadência, quem respondeu e como terminou.
// É de onde saem a taxa de resposta e os motivos de não avanço. Chamado pelo api/processos.js (não é uma função à
// parte: o plano da Vercel tem limite de 12 por site). Todas pedem a permissão "processos":
//   cad-ler    {}                                     os leads de quem está logado; com a permissão "gestao", os de todos
//   cad-por    { lead: { nome, aba, cad, ini, campos } }   põe um lead na cadência (o SDR é sempre quem está logado)
//   cad-mudar  { id, lead?, respondeu?, fim? }        dados do lead, respondeu ou não, e como terminou (fim: null reabre)
//   cad-tirar  { id }                                 tira um lançamento errado
// Cada um muda só os seus; quem tem "gestao" (administrador e gestor) muda os de todos.
//
//   processos/cadencia.json   { leads: [{ id, nome, aba, cad, ini, campos, sdr: { email, nome }, em,
//                               resp: 'AAAA-MM-DD' | '', fim: null | { tipo, motivo, obs, em } }] }
//   aba: id da cadência na página; cad: o nome dela naquele dia (a cadência pode sair da lista depois)
import { randomUUID } from 'node:crypto';
import { resposta, lerJson, gravarJson, conflito } from './_comum.js';
import { pode } from './_sessao.js';
import { diaDe } from './_registro.js';

export const CAMINHO = 'processos/cadencia.json';
// Iguais a FS_MOTIVOS e FS_FINS em processos.html (o teste confere)
export const MOTIVOS = { preco: 'Preço', momento: 'Momento', concorrencia: 'Concorrência', necessidade: 'Ausência de necessidade', aderencia: 'Falta de aderência' };
export const FINS = { avancou: 'Avançou', nao: 'Não avançou', sem: 'Sem resposta' };
const MAX_CAMPOS = 30;

export const ehCadencia = function (acao) { return /^cad-/.test(acao || ''); };
class Invalido extends Error {}

const texto = function (v, max) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : ''; };
function dia(v) {
  const d = /^20\d{2}-\d{2}-\d{2}$/.test(v || '') ? new Date(v + 'T00:00:00Z') : null;
  if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== v) throw new Invalido('Confira a data de início da cadência.');
  return v;
}

/** Os dados do lead que a página manda, conferidos. Só volta o que veio (para mudar uma parte). */
function dadosDe(v) {
  const x = v && typeof v === 'object' && !Array.isArray(v) ? v : {}, s = {};
  if ('nome' in x) { s.nome = texto(x.nome, 80); if (!s.nome) throw new Invalido('Preencha o nome do cliente.'); }
  if ('aba' in x) { if (!/^[a-z0-9]{1,40}$/i.test(x.aba || '')) throw new Invalido('Escolha a cadência.'); s.aba = x.aba; }
  if ('cad' in x) s.cad = texto(x.cad, 80);
  if ('ini' in x) s.ini = dia(x.ini);
  if ('campos' in x) {
    s.campos = {};
    Object.keys(x.campos && typeof x.campos === 'object' ? x.campos : {}).slice(0, MAX_CAMPOS).forEach(function (k) {
      const val = texto(x.campos[k], 200);
      if (/^[a-z0-9]{1,40}$/i.test(k) && val) s.campos[k] = val;
    });
  }
  return s;
}

function fimDe(v) {
  if (v === null) return null;
  const f = v && typeof v === 'object' ? v : {};
  if (!Object.hasOwn(FINS, f.tipo)) throw new Invalido('Diga como a cadência terminou.');
  if (f.tipo === 'nao' && !Object.hasOwn(MOTIVOS, f.motivo)) throw new Invalido('Escolha o motivo de não avançar.');
  return { tipo: f.tipo, motivo: f.tipo === 'nao' ? f.motivo : '', obs: texto(f.obs, 300), em: diaDe() };
}

/** Relê, muda com fn(leads) e grava; se outra pessoa gravou no meio, tenta de novo. fn devolve o que volta para a página. */
async function mudar(fn) {
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const c = await lerJson(CAMINHO);
    const d = c && Array.isArray(c.dados.leads) ? c.dados : { leads: [] };
    const saida = fn(d.leads);
    try { await gravarJson(CAMINHO, d, { etag: c && c.etag }); return saida; }
    catch (e) { if (!conflito(e)) throw e; }
  }
  return null;
}

/** Aplica no lead o que veio no pedido. Devolve o que foi feito, em palavras, para o registro de acessos. */
export function aplicar(l, corpo) {
  const feito = [], nome = function () { return '"' + l.nome + '"'; };
  if (corpo.lead !== undefined) {
    const antes = l.aba;
    Object.assign(l, dadosDe(corpo.lead));
    feito.push(l.aba !== antes ? 'Passou ' + nome() + ' para a cadência ' + l.cad : 'Atualizou os dados de ' + nome() + ' na cadência');
  }
  if (corpo.respondeu !== undefined) {
    if (corpo.respondeu) {
      if (l.fim && l.fim.tipo === 'sem') l.fim = null;   // respondeu depois de encerrado sem resposta: volta a andar
      if (!l.resp) l.resp = diaDe();
      feito.push(nome() + ' respondeu na cadência ' + l.cad);
    } else {
      if (l.fim) throw new Invalido('Reabra o lead antes de tirar a resposta.');
      l.resp = '';
      feito.push('Tirou a resposta de ' + nome() + ' na cadência');
    }
  }
  if (corpo.fim !== undefined) {
    const f = fimDe(corpo.fim);
    if (f && f.tipo === 'sem' && l.resp) throw new Invalido('Esse lead respondeu. Escolha se avançou ou por que não avançou.');
    if (f && f.tipo !== 'sem' && !l.resp) l.resp = f.em;   // avançou, ou disse o motivo: então respondeu
    l.fim = f;
    feito.push(!f ? 'Reabriu ' + nome() + ' na cadência' : 'Encerrou ' + nome() + ' na cadência: ' + (f.tipo === 'nao' ? 'não avançou (' + MOTIVOS[f.motivo].toLowerCase() + ')' : FINS[f.tipo].toLowerCase()));
  }
  if (!feito.length) throw new Invalido('Nada para mudar.');
  return feito;
}

/** registrar(textos): põe no registro de acessos. eu: quem está logado, já com a permissão "processos" conferida. */
export async function cadencia(eu, corpo, registrar) {
  const tudo = pode(eu, 'gestao');
  const meu = function (l) { return tudo || (l.sdr && l.sdr.email === eu.email); };
  const cheio = resposta(409, { erro: 'Muita gente salvando ao mesmo tempo. Tente de novo.' });
  try {
    if (corpo.acao === 'cad-ler') {
      const c = await lerJson(CAMINHO);
      return resposta(200, { leads: ((c && c.dados.leads) || []).filter(meu), tudo: tudo });
    }
    if (corpo.acao === 'cad-por') {
      const d = dadosDe(Object.assign({ nome: '', aba: '', ini: '' }, corpo.lead));
      const novo = Object.assign({ id: randomUUID(), cad: '', campos: {} }, d, { sdr: { email: eu.email, nome: eu.nome || eu.email }, em: new Date().toISOString(), resp: '', fim: null });
      if (!(await mudar(function (leads) { leads.push(novo); return novo; }))) return cheio;
      registrar('Colocou "' + novo.nome + '" na cadência ' + novo.cad);
      return resposta(200, { lead: novo });
    }
    if (corpo.acao === 'cad-mudar' || corpo.acao === 'cad-tirar') {
      let feito = [];
      const r = await mudar(function (leads) {
        const i = leads.findIndex(function (l) { return l.id === corpo.id; });
        if (i === -1 || !meu(leads[i])) throw new Invalido('Esse lead não está mais na sua cadência. Recarregue a página.');
        if (corpo.acao === 'cad-tirar') { feito = ['Tirou "' + leads[i].nome + '" da cadência ' + leads[i].cad]; leads.splice(i, 1); return { ok: true }; }
        feito = aplicar(leads[i], corpo);
        return { lead: leads[i] };
      });
      if (!r) return cheio;
      registrar(feito);
      return resposta(200, r);
    }
    return resposta(400, { erro: 'Ação inválida.' });
  } catch (e) {
    if (e instanceof Invalido) return resposta(400, { erro: e.message });
    throw e;
  }
}
