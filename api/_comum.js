// Peças que toda função do servidor usa. Função nova? Comece por aqui (ver PADRAO.md):
//   export async function POST(request) {
//     const recusa = deOutroSite(request); if (recusa) return recusa;
//     const corpo = await lerCorpo(request, LIMITE); if (corpo instanceof Response) return corpo;
//     ...
//     return resposta(200, { ... });
//   }
// Os dados ficam no Vercel Blob privado, sempre em JSON (ler/gravar abaixo). Mapa das pastas em PADRAO.md.
import { get, put, list, del, BlobPreconditionFailedError } from '@vercel/blob';

// Um objeto só: os testes trocam get/put/list/del por falsos e vale para todas as funções
export const blob = { get, put, list, del };

export function resposta(status, corpo) {
  return Response.json(corpo, { status: status });
}

/** Só o próprio site chama as funções. Devolve a resposta de recusa, ou null se está tudo certo. */
export function deOutroSite(request) {
  const origem = request.headers.get('origin');
  if (!origem) return null;
  let host = '';
  try { host = new URL(origem).host; } catch (e) { /* origem inválida */ }
  return host === request.headers.get('host') ? null : resposta(403, { erro: 'Origem não permitida.' });
}

/** Corpo JSON do pedido, com limite de tamanho. Devolve o objeto ou a resposta de erro. */
export async function lerCorpo(request, limite) {
  const texto = await request.text();
  if (limite && texto.length > limite) return resposta(413, { erro: 'Dados grandes demais.' });
  try {
    const c = JSON.parse(texto);
    return c && typeof c === 'object' && !Array.isArray(c) ? c : resposta(400, { erro: 'Pedido inválido.' });
  } catch (e) { return resposta(400, { erro: 'Pedido inválido.' }); }
}

/** E-mail do perfil, em minúsculas, ou '' se não for um e-mail. É a chave de cada pessoa. */
export function emailDe(v) {
  const e = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 120 ? e : '';
}
export function nomeDe(v) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
}
/** Pedaço seguro para nome de arquivo: "joao@x.com" vira "joao-x-com". */
export function slug(v) {
  return String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
/** Compara nomes sem acento, caixa ou espaços sobrando. */
export function norm(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A Vercel devolve a versão (ETag) com aspas ao ler e às vezes sem ao gravar: "abc" e abc são a mesma. */
export function mesmaVersao(a, b) {
  const n = function (e) { return String(e || '').replace(/^W\//, '').replace(/"/g, ''); };
  return n(a) === n(b);
}
export function comAspas(e) { return '"' + String(e).replace(/^W\//, '').replace(/"/g, '') + '"'; }

/** { dados, etag } do arquivo JSON, ou null se não existe. */
export async function lerJson(caminho) {
  const r = await blob.get(caminho, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return { dados: JSON.parse(await new Response(r.stream).text()), etag: r.blob && r.blob.etag };
}

/** Grava JSON. Sem etag: cria (falha se já existe), a não ser com sobrescrever. Com etag: só grava se ninguém mudou antes. */
export function gravarJson(caminho, dados, op) {
  const o = op || {};
  return blob.put(caminho, JSON.stringify(dados), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false,
    allowOverwrite: !!(o.etag || o.sobrescrever), ifMatch: o.etag || undefined
  });
}

/** Outra pessoa gravou antes (a versão não bate)? */
export function conflito(e) {
  return e instanceof BlobPreconditionFailedError || (e && e.name === 'BlobPreconditionFailedError');
}

/** Todos os caminhos de uma pasta do Blob. */
export async function listar(prefixo) {
  const saida = [];
  let cursor;
  do {
    const pg = await blob.list({ prefix: prefixo, cursor: cursor });
    pg.blobs.forEach(function (b) { saida.push(b.pathname); });
    cursor = pg.hasMore ? pg.cursor : undefined;
  } while (cursor);
  return saida;
}
