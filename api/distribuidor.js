// Estado do Distribuidor de Leads (bases, rodízio e histórico) num único arquivo no Vercel Blob,
// o mesmo para todo mundo que abre /distribuidor. A página lê de poucos em poucos segundos;
// quando nada mudou, o Blob responde 304 e quase nada trafega.
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, lerJson, gravarJson, conflito, comAspas, norm } from './_comum.js';
import { REGIOES } from './_regioes.js';
import { avisar, avisosDaMudanca, proximo, contaNaFila } from './_push.js';
import { registrar, quemDe, mudancasDistribuidor } from './_registro.js';
import { exigir, pode } from './_sessao.js';
import { VER_PROXIMO } from './_permissoes.js';

export { blob };   // trocado por um falso no teste (testes/distribuidor.test.js)
export const push = { avisar: avisar, depois: waitUntil, registrar: registrar };

const CAMINHO = 'distribuidor/estado.json';
const CONVERSAO = 'distribuidor/conversao.json';   // planilha de leads importada na tela Conversão e os ajustes dela
const LIMITE = 4000000;   // caracteres: bases (~80 KB) + alguns milhares de distribuições

const NIVEL = ['distribuidor.editar', 'distribuidor.distribuir', 'distribuidor.gestao'];
const NOMES_NIVEL = { 'distribuidor.editar': 'atualizar leads', 'distribuidor.distribuir': 'distribuir leads', 'distribuidor.gestao': 'a gestão do Distribuidor' };
const porId = function (l) { const m = new Map(); (l || []).forEach(function (x) { if (x && x.id) m.set(x.id, x); }); return m; };
const igual = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

/** A permissão que a mudança pede (o estado vai inteiro, então o servidor compara com o que já está gravado):
 *  bases, SDRs, rodízio e ajustes = gestão; lead novo, excluído, consultor ou origem trocados = distribuir
 *  (e também trocar a origem do lead de um registro da fila de/para Lead Webmotors, ou mexer na vez guardada, que muda a vez);
 *  o resto dos campos de um lead (origem do lead, status, reunião, contato) = atualizar. null = nada mudou. */
export function permissaoDaMudanca(antes, depois) {
  if (!antes) return 'distribuidor.gestao';   // criar o arquivo do zero
  let n = -1;
  const pede = function (p) { n = Math.max(n, NIVEL.indexOf(p)); };
  Object.keys(Object.assign({}, antes, depois)).forEach(function (k) {
    if (k !== 'historico' && k !== 'ultimoConsultor' && !igual(antes[k], depois[k])) pede('distribuidor.gestao');
  });
  if ((antes.ultimoConsultor || '') !== (depois.ultimoConsultor || '')) pede('distribuidor.distribuir');
  const A = porId(antes.historico), D = porId(depois.historico);
  D.forEach(function (x, id) {
    const a = A.get(id);
    if (!a) pede('distribuidor.distribuir');
    else if (a.consultor !== x.consultor || a.origem !== x.origem || contaNaFila(a) !== contaNaFila(x)
      || !!a.guardaVez !== !!x.guardaVez || !!a.devolveVez !== !!x.devolveVez) pede('distribuidor.distribuir');
    else if (!igual(a, x)) pede('distribuidor.editar');
  });
  A.forEach(function (x, id) { if (!D.has(id)) pede('distribuidor.distribuir'); });
  return n < 0 ? null : NIVEL[n];
}

/** O histórico não se apaga, nem pela gestão: cada gravação tira no máximo uma distribuição
 *  (a lixeira da linha, para corrigir um lançamento errado). Tirar mais de uma de uma vez é recusado para todos. */
export function apagaHistorico(antes, depois) {
  if (!antes) return false;
  const D = porId(depois.historico);
  let tirou = 0;
  porId(antes.historico).forEach(function (x, id) { if (!D.has(id)) tirou++; });
  return tirou > 1;
}

/** A planilha de regiões (api/_regioes.js) entra uma vez no estado gravado, na primeira leitura depois de publicar:
 *  troca as bases Rede Web (cidades) e CWB · BH · SP (bairros) pelas da planilha, marca os externos da planilha (quem já
 *  estava marcado continua) e desmarca quem está nos internos. O rodízio, os SDRs e o histórico não mudam.
 *  Guarda estado.regioes = { versao, em }; com a mesma versão já aplicada, devolve null (nada a fazer). */
export function aplicarRegioes(e, agora) {
  if (!e || typeof e !== 'object' || (e.regioes && e.regioes.versao === REGIOES.versao)) return null;
  const internos = REGIOES.internos.map(norm);
  const externos = [];
  (e.externos || []).concat(REGIOES.externos).forEach(function (n) {
    if (n && internos.indexOf(norm(n)) === -1 && !externos.some(function (x) { return norm(x) === norm(n); })) externos.push(n);
  });
  externos.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
  return Object.assign({}, e, {
    redes: REGIOES.redes.map(function (r) { return { id: crypto.randomUUID(), cidade: r[0], uf: r[1], rede: r[2], responsavel: r[3] }; }),
    marketing: REGIOES.bairros.map(function (r) {
      const b = { id: crypto.randomUUID(), estado: r[0], cidade: r[1], bairro: r[2], consultor: r[3] };
      if (r[4]) b.regiao = r[4];
      return b;
    }),
    externos: externos,
    regioes: { versao: REGIOES.versao, em: agora || new Date().toISOString() }
  });
}

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;

  // O próximo da fila aparece no canto de cima de todas as ferramentas, para quem pode ver (VER_PROXIMO).
  // Ler os leads: "distribuidor". A Conversão é da gestão. Gravar: depende do que mudou (permissaoDaMudanca).
  const eu = await exigir(request, corpo, ...(corpo.acao === 'proximo' ? VER_PROXIMO : /Conversao$/.test(corpo.acao || '') ? ['distribuidor.gestao'] : ['distribuidor']));
  if (eu instanceof Response) return eu;

  if (corpo.acao === 'ler') {
    try {
      const r = await blob.get(CAMINHO, { access: 'private', useCache: false, ifNoneMatch: corpo.etag ? comAspas(corpo.etag) : undefined });
      if (!r) return resposta(200, { estado: null, etag: null });
      if (r.statusCode === 304) return resposta(200, { igual: true });
      let estado = JSON.parse(await new Response(r.stream).text()), etag = r.blob.etag;
      // Planilha de regiões nova ainda não aplicada: aplica e grava (só se ninguém gravou no meio; senão a próxima leitura tenta)
      const novo = aplicarRegioes(estado);
      if (novo) {
        try {
          const g = await gravarJson(CAMINHO, novo, { etag: comAspas(etag) });
          push.depois(push.registrar(request, quemDe(corpo), 'distribuidor',
            ['Automático: aplicou a planilha de regiões (' + REGIOES.versao + ') ao abrir o Distribuidor'].concat(mudancasDistribuidor(estado, novo))));
          estado = novo; etag = g.etag;
        } catch (err) { if (!conflito(err)) console.error(err); }
      }
      return resposta(200, { estado: estado, etag: etag });
    } catch (e) {
      console.error(e);
      return resposta(502, { erro: 'Não consegui ler os dados agora.' });
    }
  }

  // Só o nome do próximo da fila: o canto de cima de todas as ferramentas mostra (comum.js)
  if (corpo.acao === 'proximo') {
    try {
      const r = await lerJson(CAMINHO);
      return resposta(200, { proximo: r ? proximo(r.dados) : null });
    } catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui ler a fila agora.' }); }
  }

  if (corpo.acao === 'lerConversao') {
    try {
      const r = await lerJson(CONVERSAO);
      return resposta(200, { conversao: r ? r.dados : null });
    } catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui ler os dados agora.' }); }
  }
  if (corpo.acao === 'salvarConversao') {
    const c = corpo.conversao;
    const ok = c && typeof c === 'object' && (c.data === null || (c.data && Array.isArray(c.data.leads))) && c.cfg && typeof c.cfg === 'object';
    if (!ok) return resposta(400, { erro: 'Dados inválidos.' });
    try {
      await gravarJson(CONVERSAO, { data: c.data, cfg: c.cfg, salvoEm: new Date().toISOString() }, { sobrescrever: true });
      push.depois(push.registrar(request, quemDe(corpo), 'distribuidor', c.data ? 'Importou a planilha da Conversão (' + c.data.leads.length + ' leads)' : 'Apagou a planilha da Conversão'));
      return resposta(200, { ok: true });
    } catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui salvar agora.' }); }
  }

  if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
  const e = corpo.estado;
  if (!e || typeof e !== 'object' || !Array.isArray(e.historico) || !Array.isArray(e.consultores) || !Array.isArray(e.redes) || !Array.isArray(e.marketing)) {
    return resposta(400, { erro: 'Dados inválidos.' });
  }
  // A versão de antes: para conferir a permissão e saber quem ganhou lead ou virou o próximo (aviso no navegador)
  let antes;
  try { antes = await lerJson(CAMINHO).then(function (r) { return r && r.dados; }); }
  catch (err) { console.error(err); return resposta(502, { erro: 'Não consegui ler os dados agora.' }); }
  if (apagaHistorico(antes, e)) {
    return resposta(403, { erro: 'O histórico não pode ser apagado. Dá para excluir uma distribuição por vez.', codigo: 'historico_protegido' });
  }
  const precisa = permissaoDaMudanca(antes, e);
  if (precisa && !pode(eu, precisa)) {
    return resposta(403, { erro: 'Você não tem permissão para ' + NOMES_NIVEL[precisa] + '. Fale com o administrador.', codigo: 'sem_permissao' });
  }
  try {
    // Sem versão = arquivo novo (falha se alguém já criou); com versão = só grava se ninguém mudou antes
    const r = await gravarJson(CAMINHO, e, { etag: corpo.etag ? comAspas(corpo.etag) : undefined });
    const avisos = antes ? avisosDaMudanca(antes, e) : [];
    if (avisos.length) push.depois(push.avisar(avisos, 'https://' + request.headers.get('host')).catch(console.error));
    // O que mudou (inclusive a fila mexida à mão) vai para o registro de acessos, com quem fez
    push.depois(push.registrar(request, quemDe(corpo), 'distribuidor', mudancasDistribuidor(antes, e)));
    return resposta(200, { etag: r.etag });
  } catch (err) {
    if (conflito(err) || !corpo.etag) return resposta(409, { erro: 'Outra pessoa mudou os dados antes.' });
    console.error(err);
    return resposta(502, { erro: 'Não consegui salvar agora.' });
  }
}
