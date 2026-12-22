// Conteúdo do Processos Comerciais (processos.html) no Vercel Blob, o mesmo para todo o time:
// o que se edita (textos, estrutura, trilha, direcionamentos, materiais, prints) e o que é de cada
// pessoa (progresso da trilha e resultados dos simulados, com o e-mail do perfil na chave).
//   processos/conteudo.json         { itens: { chave: texto }, arquivos: { chave: versão } }
//   processos/arquivos/<chave>.json  { valor: "data:image/jpeg;base64,..." }   prints e arquivos grandes
// A página lê tudo com { acao: 'ler' } e grava uma chave por vez com { acao: 'salvar', chave, valor }.
// Diretrizes da diretoria (cfg:dec, em "Decisões e diretrizes"): quem edita publica com { acao: 'publicar', id }, que
// avisa todo mundo no navegador e no celular. Ao abrir o sistema, cada pessoa logada (com ou sem o Processos liberado)
// pede { acao: 'novidades' } e vê numa janela o que ainda não marcou com { acao: 'nao-ver', ids }.
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, lerJson, gravarJson, conflito, slug } from './_comum.js';
import { registrar, quemDe } from './_registro.js';
import { exigir, pode } from './_sessao.js';
import { avisarTodos } from './_push.js';
import { alcanca, PUBLICOS } from './_permissoes.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste
export const push = { avisarTodos: avisarTodos };                        // trocado no teste

/** A chave editada, em palavras, para o registro de acessos ('' = não registra: progresso de cada um). */
function oQueMudou(chave, valor) {
  if (/^(vistos|simulados|declidas):/.test(chave)) return '';
  if (/^cadsdr:/.test(chave)) return 'Ajustou a própria cadência de SDR';
  if (/^res:/.test(chave)) return valor ? 'Concluiu um simulado' : 'Removeu um resultado de simulado';
  const nomes = { 'cfg:struct': 'a estrutura de módulos e tópicos', 'cfg:onb': 'a trilha do novato', 'cfg:dir': 'os direcionamentos', 'cfg:lib': 'os materiais',
    'cfg:res': 'o painel de resultados', 'cfg:resp': 'o responsável pelos resultados', 'cfg:nov': 'a versão do novato', 'cfg:nav': 'o menu e as páginas', 'cfg:tbl': 'a tabela da política',
    'cfg:sim': 'os simulados (perguntas e respostas)', 'cfg:onbq': 'os testes da trilha do novato', 'cfg:dec': 'as decisões e diretrizes',
    'cfg:fu.dias': 'os dias do Follow-up', 'cfg:fs': 'as cadências e as tags do Follow-up SDR' };
  if (nomes[chave]) return 'Alterou ' + nomes[chave];
  if (/^cfg:abas:/.test(chave)) return 'Alterou as abas de ' + chave.slice(9);
  if (/^img:/.test(chave)) return valor ? 'Colocou uma imagem num texto' : 'Removeu uma imagem de um texto';
  if (/^txt:/.test(chave)) return 'Editou o texto ' + chave.slice(4);
  if (/^hide:/.test(chave)) return 'Mostrou/ocultou ' + chave.slice(5);
  if (/^file:/.test(chave)) return valor ? 'Anexou um arquivo nos materiais' : 'Removeu um arquivo dos materiais';
  return valor ? 'Colocou um print (' + chave + ')' : 'Removeu um print (' + chave + ')';
}

export { blob };   // trocado por um falso no teste (testes/processos.test.js)

/** Quem pode gravar a chave: o progresso, os simulados e os ajustes na cadência do SDR são da própria pessoa (a chave
 *  tem o e-mail dela) e um resultado novo de simulado qualquer um registra; o resto é conteúdo do time. */
export function semPermissao(eu, chave, valor) {
  if (/^(dec:|declidas:)/.test(chave)) return 'Isso o site grava sozinho (publicar a diretriz e "não quero ver novamente").';
  if (pode(eu, 'processos.editar')) return '';
  const m = chave.match(/^(vistos|simulados|cadsdr):(.+)$/);
  if (m && m[2] !== slug(eu.email)) return m[1] === 'cadsdr' ? 'Essa cadência é de outra pessoa.' : 'Esse progresso é de outra pessoa.';
  if (m) return m[1] === 'cadsdr' && valor.length > 100000 ? 'A sua cadência ficou grande demais. Tire alguns contatos.' : '';
  if (/^res:/.test(chave) && valor) return '';
  return 'Você pode ver o Processos, mas não editar. Fale com o administrador.';
}

const CONTEUDO = 'processos/conteudo.json';
const LIMITE = 4400000;      // a Vercel aceita até 4,5 MB por pedido
const GRANDE = 50000;        // acima disso, "data:..." vira arquivo à parte (a leitura do conteúdo continua leve)
const caminhoArquivo = function (chave) { return 'processos/arquivos/' + slug(chave).slice(0, 150) + '.json'; };

/** Relê o conteúdo, muda com fn(d) e grava; se outra pessoa gravou no meio, tenta de novo sem perder a chave de ninguém.
 *  fn devolve false para não gravar nada. Devolve o conteúdo, ou null com conflitos demais. */
async function mudarConteudo(fn) {
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const c = await lerJson(CONTEUDO);
    const d = c ? c.dados : { itens: {}, arquivos: {} };
    d.itens = d.itens || {};
    d.arquivos = d.arquivos || {};
    if (fn(d) === false) return d;
    try {
      await gravarJson(CONTEUDO, d, { etag: c && c.etag });
      return d;
    } catch (e) {
      if (conflito(e) || !c) continue;
      throw e;
    }
  }
  return null;
}
const MUITA_GENTE = 'Muita gente salvando ao mesmo tempo. Tente de novo.';

/* ---------- Diretrizes: publicar com aviso, janela ao abrir e "não quero ver novamente" ---------- */
const AVISADAS = 'dec:avisadas';     // { id: { em, por } }: diretrizes publicadas com aviso para a equipe
const LIDAS = 'declidas:';           // + e-mail (slug): ids que a pessoa marcou como "não quero ver novamente"
const DIAS_NOVIDADE = 30;            // quem chega depois vê as diretrizes do último mês
const json = function (v, padrao) { try { const x = JSON.parse(v || ''); return x == null ? padrao : x; } catch (e) { return padrao; } };
const lista = function (v) { const x = json(v, []); return Array.isArray(x) ? x : []; };
/** O texto que a página mostra: o editado (txt:) ou o padrão do cartão; ' ' é "apagado de propósito". */
const textoDe = function (itens, k, padrao) { const v = itens['txt:' + k]; return v ? (v === ' ' ? '' : v) : String(padrao || ''); };
export function semTags(html) {
  return String(html || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
/** Título da diretriz em texto: o editado no cartão é HTML (txt:dec.<id>.t); o digitado ao criar já é texto. */
const tituloDe = function (itens, x) { const v = itens['txt:dec.' + x.id + '.t']; return v ? (v === ' ' ? '' : semTags(v)) : String(x.t || '').trim(); };
/** Para quem é a diretriz: um id de PUBLICOS; sem nada (as de antes) ou desconhecido = todos. */
const paraDe = function (x) { return PUBLICOS.some(function (p) { return p.id === x.para; }) ? x.para : 'todos'; };
const nomePublico = function (id) { return (PUBLICOS.find(function (p) { return p.id === id; }) || PUBLICOS[0]).nome; };
const TITULO_AVISO = { 'Comunicado': 'Novo comunicado da diretoria', 'Decisão da diretoria': 'Nova decisão da diretoria', 'Nova diretriz': 'Nova diretriz da diretoria' };

/** Imagem dentro do texto: o endereço dela (no Processos a página resolve; aqui o servidor). Quem não tem o
 *  Processos liberado não abre arquivo do Processos: a imagem guardada à parte sai do texto. */
function comImagens(html, d, verArquivos) {
  return html.replace(/<img\b[^>]*\sdata-img="([^"]+)"[^>]*>/g, function (m, k) {
    const dentro = typeof d.itens[k] === 'string' && d.itens[k].startsWith('data:image/') ? d.itens[k] : '';
    const src = dentro || (d.arquivos[k] && verArquivos ? '/api/processos?arquivo=' + encodeURIComponent(k) + '&v=' + d.arquivos[k] : '');
    return src ? '<img src="' + src.replace(/"/g, '&quot;') + '" alt="">' : '';
  });
}

/** As diretrizes publicadas no último mês que a pessoa ainda não marcou, a mais nova primeiro. */
export function novidadesDe(d, eu, agora) {
  const avisadas = json(d.itens[AVISADAS], {});
  const lidas = lista(d.itens[LIDAS + slug(eu.email)]);
  const desde = (agora || Date.now()) - DIAS_NOVIDADE * 864e5;
  return lista(d.itens['cfg:dec'])
    .filter(function (x) { return x && x.id && avisadas[x.id] && Date.parse(avisadas[x.id].em) >= desde && lidas.indexOf(x.id) === -1 && alcanca(eu, x.para); })
    .sort(function (a, b) { return String(avisadas[b.id].em).localeCompare(String(avisadas[a.id].em)); })
    .map(function (x) {
      return { id: x.id, data: x.data || '', tipo: x.tipo || 'Comunicado', area: x.area || 'Geral', para: paraDe(x),
        titulo: tituloDe(d.itens, x),
        texto: comImagens(textoDe(d.itens, 'dec.' + x.id + '.x', x.x), d, pode(eu, 'processos')),
        resumo: (Array.isArray(x.r) ? x.r : []).map(String).slice(0, 12),
        em: avisadas[x.id].em, por: avisadas[x.id].por || '' };
    });
}

/** O que muda a lista padrão de cadencia-sdr.js: os ajustes do time, os da pessoa e os títulos editados. */
export function cadenciasDe(itens, eu) {
  const textos = {};
  Object.keys(itens).forEach(function (k) { if (/^txt:fs\.[^.]+\.[^.]+\.t$/.test(k) && itens[k]) textos[k.slice(4)] = itens[k]; });
  return { time: itens['cfg:fs'] || '', meu: itens['cadsdr:' + slug(eu.email)] || '', textos: textos };
}

async function novidades(eu) {
  const c = await lerJson(CONTEUDO);
  const d = c ? c.dados : { itens: {}, arquivos: {} };
  d.itens = d.itens || {}; d.arquivos = d.arquivos || {};
  return resposta(200, { itens: novidadesDe(d, eu) });
}

async function naoVer(request, eu, corpo) {
  const ids = (Array.isArray(corpo.ids) ? corpo.ids : []).filter(function (x) { return typeof x === 'string' && x && x.length <= 80; }).slice(0, 50);
  if (!ids.length) return resposta(400, { erro: 'Pedido inválido.' });
  const k = LIDAS + slug(eu.email);
  let novas = [];
  const d = await mudarConteudo(function (d) {
    const ja = lista(d.itens[k]);
    novas = ids.filter(function (id) { return ja.indexOf(id) === -1; });
    if (!novas.length) return false;
    d.itens[k] = JSON.stringify(ja.concat(novas).slice(-300));
  });
  if (!d) return resposta(409, { erro: MUITA_GENTE });
  // No registro de acessos: quem leu cada diretriz
  const dec = lista(d.itens['cfg:dec']);
  const lidas = novas.map(function (id) { const x = dec.find(function (o) { return o && o.id === id; }); return x ? 'Leu a diretriz "' + tituloDe(d.itens, x).slice(0, 120) + '"' : ''; });
  if (lidas.some(Boolean)) registro.depois(registro.registrar(request, quemDe(corpo), 'processos', lidas));
  return resposta(200, { ok: true });
}

async function publicar(request, eu, corpo) {
  const id = typeof corpo.id === 'string' ? corpo.id : '';
  if (!id || id.length > 80) return resposta(400, { erro: 'Pedido inválido.' });
  let item = null, ja = null;
  const em = new Date().toISOString();
  const d = await mudarConteudo(function (d) {
    item = lista(d.itens['cfg:dec']).find(function (x) { return x && x.id === id; }) || null;
    const avisadas = json(d.itens[AVISADAS], {});
    ja = avisadas[id] || null;
    if (!item || ja) return false;
    avisadas[id] = { em: em, por: eu.nome || eu.email };
    d.itens[AVISADAS] = JSON.stringify(avisadas);
    const k = LIDAS + slug(eu.email), lidas = lista(d.itens[k]);   // quem publicou já leu: a janela não abre para ele
    if (lidas.indexOf(id) === -1) d.itens[k] = JSON.stringify(lidas.concat(id).slice(-300));
  });
  if (!d) return resposta(409, { erro: MUITA_GENTE });
  if (!item) return resposta(404, { erro: 'Essa diretriz ainda não foi salva. Recarregue a página e tente de novo.' });
  if (ja) return resposta(200, { ok: true, ja: true, em: ja.em, aparelhos: 0 });
  const titulo = tituloDe(d.itens, item);
  const aparelhos = await push.avisarTodos({ titulo: TITULO_AVISO[item.tipo] || 'Novidade da diretoria', corpo: titulo + ' Toque para ler.',
    tag: 'rm-dec-' + id, url: '/', tipo: 'diretriz' }, 'https://' + request.headers.get('host'), eu.email, paraDe(item)).catch(function (e) { console.error(e); return 0; });
  const para = paraDe(item);
  registro.depois(registro.registrar(request, quemDe(corpo), 'processos', 'Publicou a diretriz "' + titulo.slice(0, 120) + '"' + (para === 'todos' ? '' : ' só para ' + nomePublico(para)) +
    ' e avisou a equipe (' + aparelhos + (aparelhos === 1 ? ' aparelho)' : ' aparelhos)')));
  return resposta(200, { ok: true, em: em, aparelhos: aparelhos, para: para });
}

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;
  // A diretriz nova aparece para todo mundo que entrou, com ou sem o Processos liberado
  if (corpo.acao === 'novidades' || corpo.acao === 'nao-ver') {
    const quem = await exigir(request, corpo);
    if (quem instanceof Response) return quem;
    try { return corpo.acao === 'novidades' ? await novidades(quem) : await naoVer(request, quem, corpo); }
    catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui agora. Tente de novo.' }); }
  }
  // As cadências do SDR para a ficha do lead, na ferramenta Leads (com ou sem o Processos liberado): só os ajustes e os títulos
  if (corpo.acao === 'cadencias') {
    const quem = await exigir(request, corpo, 'distribuidor', 'processos');
    if (quem instanceof Response) return quem;
    try { const c = await lerJson(CONTEUDO); return resposta(200, cadenciasDe((c && c.dados.itens) || {}, quem)); }
    catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui agora. Tente de novo.' }); }
  }
  // Ler e guardar o próprio progresso: permissão "processos". Mudar o conteúdo do time: "processos.editar".
  const eu = await exigir(request, corpo, 'processos');
  if (eu instanceof Response) return eu;
  try {
    if (corpo.acao === 'publicar') {
      if (!pode(eu, 'processos.editar')) return resposta(403, { erro: 'Só quem edita o Processos publica diretriz.', codigo: 'sem_permissao' });
      return await publicar(request, eu, corpo);
    }
    if (corpo.acao === 'ler') {
      const c = (await lerJson(CONTEUDO)) || { dados: { itens: {}, arquivos: {} } };
      const itens = Object.assign({}, c.dados.itens);
      Object.keys(c.dados.arquivos || {}).forEach(function (k) {
        itens[k] = '/api/processos?arquivo=' + encodeURIComponent(k) + '&v=' + c.dados.arquivos[k];
      });
      return resposta(200, { itens: itens });
    }
    if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
    const chave = typeof corpo.chave === 'string' ? corpo.chave : '';
    const valor = typeof corpo.valor === 'string' ? corpo.valor : null;
    if (!chave || chave.length > 200 || valor === null) return resposta(400, { erro: 'Pedido inválido.' });
    const recusa = semPermissao(eu, chave, valor);
    if (recusa) return resposta(403, { erro: recusa });
    const arquivo = valor.length > GRANDE && valor.startsWith('data:');
    if (arquivo) await gravarJson(caminhoArquivo(chave), { valor: valor }, { sobrescrever: true });

    // Várias pessoas editando ao mesmo tempo: relê e tenta de novo, sem perder a chave de ninguém
    let tinhaArquivo = false;
    const d = await mudarConteudo(function (d) {
      tinhaArquivo = !!d.arquivos[chave];
      if (arquivo) { d.arquivos[chave] = Date.now(); delete d.itens[chave]; }
      else { d.itens[chave] = valor; delete d.arquivos[chave]; }
    });
    if (!d) return resposta(409, { erro: MUITA_GENTE });
    if (tinhaArquivo && !arquivo) await blob.del(caminhoArquivo(chave)).catch(console.error);
    const mudou = oQueMudou(chave, valor);
    if (mudou) registro.depois(registro.registrar(request, quemDe(corpo), 'processos', mudou));
    return resposta(200, { ok: true, valor: arquivo ? '/api/processos?arquivo=' + encodeURIComponent(chave) + '&v=' + d.arquivos[chave] : valor });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}

// Print ou arquivo guardado à parte: /api/processos?arquivo=<chave>
export async function GET(request) {
  const eu = await exigir(request, null, 'processos');
  if (eu instanceof Response) return new Response(eu.status === 401 ? 'Entre no hub de novo.' : 'Sem permissão.', { status: eu.status });
  const chave = new URL(request.url).searchParams.get('arquivo') || '';
  try {
    const a = chave && await lerJson(caminhoArquivo(chave));
    const m = a && String(a.dados.valor).match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
    if (!m) return new Response('Não encontrado.', { status: 404 });
    const bytes = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    return new Response(bytes, { headers: { 'Content-Type': m[1] || 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' } });
  } catch (e) {
    console.error(e);
    return new Response('Erro ao ler o arquivo.', { status: 502 });
  }
}
