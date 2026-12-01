// Estado do Distribuidor de Leads (bases, rodízio e histórico) num único arquivo no Vercel Blob,
// o mesmo para todo mundo que abre /distribuidor. A página lê de poucos em poucos segundos;
// quando nada mudou, o Blob responde 304 e quase nada trafega.
import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { waitUntil } from '@vercel/functions';
import { avisar, avisosDaMudanca } from './_push.js';

export const blob = { get, put };   // trocado por um falso no teste (testes/distribuidor.test.js)
export const push = { avisar: avisar, depois: waitUntil };

const CAMINHO = 'distribuidor/estado.json';
const LIMITE = 4000000;   // caracteres: bases (~80 KB) + alguns milhares de distribuições

function resposta(status, corpo) {
  return Response.json(corpo, { status: status });
}
const comAspas = function (e) { return '"' + String(e).replace(/^W\//, '').replace(/"/g, '') + '"'; };

export async function POST(request) {
  const origem = request.headers.get('origin');
  if (origem) {
    let hostOrigem = '';
    try { hostOrigem = new URL(origem).host; } catch (e) { /* origem inválida */ }
    if (hostOrigem !== request.headers.get('host')) return resposta(403, { erro: 'Origem não permitida.' });
  }
  const texto = await request.text();
  if (texto.length > LIMITE) return resposta(413, { erro: 'Dados grandes demais.' });
  let corpo;
  try { corpo = JSON.parse(texto); } catch (e) { return resposta(400, { erro: 'Pedido inválido.' }); }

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

  if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
  const e = corpo.estado;
  if (!e || typeof e !== 'object' || !Array.isArray(e.historico) || !Array.isArray(e.consultores) || !Array.isArray(e.redes) || !Array.isArray(e.marketing)) {
    return resposta(400, { erro: 'Dados inválidos.' });
  }
  // A versão de antes, para saber quem ganhou lead ou virou o próximo e avisar no navegador dessa pessoa
  let antes = null;
  try {
    const r = await blob.get(CAMINHO, { access: 'private', useCache: false });
    if (r && r.statusCode === 200) antes = JSON.parse(await new Response(r.stream).text());
  } catch (err) { /* sem a versão de antes, só não avisa */ }
  try {
    // Sem versão = arquivo novo (falha se alguém já criou); com versão = só grava se ninguém mudou antes
    const r = await blob.put(CAMINHO, JSON.stringify(e), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false,
      allowOverwrite: !!corpo.etag, ifMatch: corpo.etag ? comAspas(corpo.etag) : undefined
    });
    const avisos = antes ? avisosDaMudanca(antes, e) : [];
    if (avisos.length) push.depois(push.avisar(avisos, 'https://' + request.headers.get('host')).catch(console.error));
    return resposta(200, { etag: r.etag });
  } catch (err) {
    if (err instanceof BlobPreconditionFailedError || err.name === 'BlobPreconditionFailedError' || !corpo.etag) {
      return resposta(409, { erro: 'Outra pessoa mudou os dados antes.' });
    }
    console.error(err);
    return resposta(502, { erro: 'Não consegui salvar agora.' });
  }
}
