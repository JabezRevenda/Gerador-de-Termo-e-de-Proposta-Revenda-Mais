// Guarda o controle de cada vendedor (renovações, calculadora e histórico de reuniões) no Vercel Blob,
// um arquivo .json por pessoa, privado. A pessoa é o e-mail do perfil do hub: sem PIN, sem senha.
// O Blob store precisa estar conectado ao projeto na Vercel (Storage → Blob, acesso Private).
import { get, put, list, del, BlobPreconditionFailedError } from '@vercel/blob';

export const blob = { get, put, list, del };   // trocado por um falso no teste (testes/controle.test.js)

const LIMITE = 2000000;   // caracteres por vendedor: renovações, calculadora e até 100 reuniões com feedback

function resposta(status, corpo) {
  return Response.json(corpo, { status: status });
}

export function caminhoDo(email) {
  return 'controle/' + email.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.json';
}

// A Vercel devolve a versão (ETag) com aspas ao ler e pode devolver sem aspas ao gravar:
// "abc" e abc são a mesma versão. Sem isso, o segundo salvamento sempre dava "alterado em outro aparelho"
export function mesmaVersao(a, b) {
  const n = function (e) { return String(e || '').replace(/^W\//, '').replace(/"/g, ''); };
  return n(a) === n(b);
}

async function lerArquivo(caminho) {
  const r = await blob.get(caminho, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200) return null;
  return { arq: JSON.parse(await new Response(r.stream).text()), etag: r.blob.etag };
}
async function gravar(caminho, arq, etag) {
  return blob.put(caminho, JSON.stringify(arq), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: !!etag, ifMatch: etag || undefined
  });
}

// Quem entrava com nome + PIN tinha o arquivo pelo nome. No primeiro acesso pelo e-mail, os dados
// dele vêm para o arquivo novo (só se o e-mail já estava guardado lá) e o antigo é apagado.
async function trazerAntigo(email, caminho) {
  let cursor;
  do {
    const pg = await blob.list({ prefix: 'controle/', cursor: cursor });
    for (const b of pg.blobs) {
      if (b.pathname === caminho) continue;
      const a = await lerArquivo(b.pathname).catch(function () { return null; });
      if (!a || String(a.arq.email || '').toLowerCase() !== email) continue;
      await gravar(caminho, { nome: a.arq.nome, email: email, dados: a.arq.dados || { meses: {} } });
      await blob.del(b.pathname).catch(function (e) { console.error(e); });
      return true;
    }
    cursor = pg.hasMore ? pg.cursor : undefined;
  } while (cursor);
  return false;
}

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

  // ponytail: o e-mail é a chave e ninguém prova que é dono dele. Serve para dados internos do time;
  // se precisar de mais, trocar por login de verdade (ex.: entrar com a conta Microsoft da empresa).
  const email = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return resposta(400, { erro: 'Coloque seu e-mail no perfil do hub.' });
  const nome = typeof corpo.nome === 'string' ? corpo.nome.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
  const caminho = caminhoDo(email);

  let atual;
  try {
    atual = await lerArquivo(caminho);
    if (!atual && corpo.acao === 'ler' && await trazerAntigo(email, caminho)) atual = await lerArquivo(caminho);
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui ler os dados agora. Tente de novo.' });
  }

  if (corpo.acao === 'ler') {
    if (atual) return resposta(200, { dados: atual.arq.dados || { meses: {} }, etag: atual.etag, nome: atual.arq.nome || nome });
    // Primeiro acesso já cria o arquivo: as reuniões do Teams têm onde cair
    try {
      const r = await gravar(caminho, { nome: nome, email: email, dados: { meses: {} } });
      return resposta(200, { dados: { meses: {} }, etag: r.etag, nome: nome });
    } catch (e) {   // outro aparelho criou ao mesmo tempo
      const outro = await lerArquivo(caminho).catch(function () { return null; });
      return resposta(200, { dados: outro ? outro.arq.dados : { meses: {} }, etag: outro ? outro.etag : null, nome: nome });
    }
  }

  if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
  if (!corpo.dados || typeof corpo.dados !== 'object' || Array.isArray(corpo.dados)) return resposta(400, { erro: 'Dados inválidos.' });
  // Salvar em cima de uma versão antiga apagaria o que foi feito em outro aparelho
  if (!mesmaVersao(atual ? atual.etag : null, corpo.etag)) {
    return resposta(409, { erro: 'Os dados mudaram em outro aparelho.' });
  }
  try {
    const r = await gravar(caminho, { nome: nome || (atual && atual.arq.nome) || '', email: email, dados: corpo.dados }, atual && atual.etag);
    return resposta(200, { etag: r.etag });
  } catch (e) {
    if (e instanceof BlobPreconditionFailedError || e.name === 'BlobPreconditionFailedError' || !atual) return resposta(409, { erro: 'Os dados mudaram em outro aparelho.' });
    console.error(e);
    return resposta(502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}
