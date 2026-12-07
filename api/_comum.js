// Peças que toda função do servidor usa. Função nova? Comece por aqui (ver PADRAO.md):
//   export async function POST(request) {
//     const recusa = deOutroSite(request); if (recusa) return recusa;
//     const corpo = await lerCorpo(request, LIMITE); if (corpo instanceof Response) return corpo;
//     ...
//     return resposta(200, { ... });
//   }
// Os dados ficam no Supabase (tabela "arquivos": um JSON por caminho), lidos e gravados abaixo.
// Mapa dos caminhos em PADRAO.md.

class VersaoDiferente extends Error {
  constructor() { super('Outra pessoa gravou antes.'); this.name = 'BlobPreconditionFailedError'; }
}
const semAspas = function (e) { return String(e || '').replace(/^W\//, '').replace(/"/g, ''); };
const noCaminho = function (c) { return 'caminho=eq.' + encodeURIComponent(c); };

/** Pedido à API REST do Supabase numa tabela, com a chave secreta (só no servidor, variável de ambiente da Vercel).
 *  409 (já existe / outra versão) volta para quem chamou decidir; os outros erros viram exceção. */
export async function rest(tabela, consulta, op) {
  const o = op || {};
  const r = await fetch(String(process.env.SUPABASE_URL || '').replace(/\/+$/, '') + '/rest/v1/' + tabela + consulta, {
    method: o.method || 'GET',
    body: o.body,
    headers: Object.assign({ apikey: process.env.SUPABASE_SECRET_KEY, 'Content-Type': 'application/json' }, o.headers)
  });
  if (!r.ok && r.status !== 409) throw new Error('Supabase ' + r.status + ': ' + (await r.text()).slice(0, 200));
  return r;
}
const supabase = function (consulta, op) { return rest('arquivos', consulta, op); };

// Um objeto só, com o mesmo jeito do Vercel Blob de antes (get/put/list/del): as funções não mudaram
// e os testes trocam essas quatro por falsos em memória.
export const blob = {
  /** { statusCode: 200, stream, blob: { etag } }, 304 se a versão é a mesma de ifNoneMatch, ou null. */
  async get(caminho, op) {
    const igual = op && op.ifNoneMatch ? semAspas(op.ifNoneMatch) : '';
    if (igual) {   // só a versão primeiro: sem mudança, não traz o arquivo inteiro
      const v = await (await supabase('?select=etag&' + noCaminho(caminho))).json();
      if (v[0] && v[0].etag === igual) return { statusCode: 304, stream: null, blob: { pathname: caminho, etag: igual } };
    }
    const l = await (await supabase('?select=conteudo,etag&' + noCaminho(caminho))).json();
    if (!l[0]) return null;
    return { statusCode: 200, stream: new Response(l[0].conteudo).body, blob: { pathname: caminho, etag: l[0].etag } };
  },
  /** Sem allowOverwrite: só cria. Com ifMatch: só grava se a versão ainda for essa. */
  async put(caminho, corpo, op) {
    const o = op || {};
    const linha = { caminho: caminho, conteudo: String(corpo), etag: crypto.randomUUID(), atualizado: new Date().toISOString() };
    if (o.ifMatch) {
      const r = await supabase('?select=caminho&' + noCaminho(caminho) + '&etag=eq.' + encodeURIComponent(semAspas(o.ifMatch)), {
        method: 'PATCH', body: JSON.stringify(linha), headers: { Prefer: 'return=representation' }
      });
      if (!(await r.json()).length) throw new VersaoDiferente();
    } else {
      const r = await supabase('', {
        method: 'POST', body: JSON.stringify(linha),
        headers: { Prefer: o.allowOverwrite ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal' }
      });
      if (r.status === 409) throw new VersaoDiferente();
    }
    return { pathname: caminho, etag: linha.etag };
  },
  async list(op) {
    const de = Number(op.cursor) || 0;
    const prefixo = String(op.prefix || '').replace(/[\\%_*]/g, '\\$&') + '*';
    const l = await (await supabase('?select=caminho&order=caminho&caminho=like.' + encodeURIComponent(prefixo) + '&limit=1000&offset=' + de)).json();
    return { blobs: l.map(function (x) { return { pathname: x.caminho }; }), hasMore: l.length === 1000, cursor: String(de + 1000) };
  },
  async del(caminhos) {
    for (const c of [].concat(caminhos)) await supabase('?' + noCaminho(c), { method: 'DELETE' });
  }
};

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
  return !!e && e.name === 'BlobPreconditionFailedError';
}

/** Todos os caminhos que começam com o prefixo (uma "pasta"). */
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
