// Estado do Distribuidor de Leads (bases, rodízio e histórico) num único arquivo no Vercel Blob,
// o mesmo para todo mundo que abre /distribuidor. A página lê de poucos em poucos segundos;
// quando nada mudou, o Blob responde 304 e quase nada trafega.
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, lerJson, gravarJson, conflito, comAspas } from './_comum.js';
import { avisar, avisosDaMudanca, proximo } from './_push.js';
import { registrar, quemDe, mudancasDistribuidor } from './_registro.js';

export { blob };   // trocado por um falso no teste (testes/distribuidor.test.js)
export const push = { avisar: avisar, depois: waitUntil, registrar: registrar };

const CAMINHO = 'distribuidor/estado.json';
const CONVERSAO = 'distribuidor/conversao.json';   // planilha de leads importada na tela Conversão e os ajustes dela
const LIMITE = 4000000;   // caracteres: bases (~80 KB) + alguns milhares de distribuições

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;

  // ponytail: sem login, como o resto do site; quem tem o endereço lê os leads. Se precisar fechar,
  // pôr login de verdade (ex.: conta Microsoft da empresa) na frente desta rota.
  if (corpo.acao === 'ler') {
    try {
      const r = await blob.get(CAMINHO, { access: 'private', useCache: false, ifNoneMatch: corpo.etag ? comAspas(corpo.etag) : undefined });
      if (!r) return resposta(200, { estado: null, etag: null });
      if (r.statusCode === 304) return resposta(200, { igual: true });
      return resposta(200, { estado: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag });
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
  // A versão de antes, para saber quem ganhou lead ou virou o próximo e avisar no navegador dessa pessoa
  const antes = await lerJson(CAMINHO).then(function (r) { return r && r.dados; }).catch(function () { return null; });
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
