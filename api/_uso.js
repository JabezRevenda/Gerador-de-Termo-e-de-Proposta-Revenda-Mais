// Quanto a IA gastou: cada análise vira um arquivo vazio em uso/<AAAA-MM>/ com os números no
// próprio nome. Assim o painel do gestor soma tudo só listando a pasta (sem abrir arquivo nenhum).
import { put, list } from '@vercel/blob';

export const blob = { put, list };   // trocados por falsos no teste (testes/uso.test.js)

// Preço do Claude Opus 5.5 em US$ por 1 milhão de tokens (tabela da Anthropic).
// O raciocínio da IA (thinking) já vem somado nos tokens de saída.
export const PRECO = { entrada: 4, saida: 20, cacheLeitura: 0.2, cacheEscrita: 5 };

export function custo(u) {
  return (u.entrada * PRECO.entrada + u.saida * PRECO.saida + u.cacheLeitura * PRECO.cacheLeitura + u.cacheEscrita * PRECO.cacheEscrita) / 1e6;
}

function limpo(v) { return String(v || '').normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'x'; }

// Nunca derruba a análise: se não der para guardar, só fica no log
export async function registrarUso(origem, quem, u) {
  if (!u) return;
  const agora = new Date();
  const nome = 'uso/' + agora.toISOString().slice(0, 7) + '/' + agora.getTime() + '_' + limpo(origem) + '_' +
    [u.entrada, u.saida, u.cacheLeitura, u.cacheEscrita].map(function (n) { return Math.round(n) || 0; }).join('_') + '_' + limpo(quem) + '.txt';
  try {
    await blob.put(nome, '-', { access: 'private', contentType: 'text/plain', addRandomSuffix: false, allowOverwrite: true });
  } catch (e) { console.error('uso não registrado', e); }
}

// Últimos 2 meses, do mais novo para o mais antigo
export async function listarUso() {
  const meses = [0, 1].map(function (k) { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - k); return d.toISOString().slice(0, 7); });
  const saida = [];
  for (const mes of meses) {
    let cursor;
    do {
      const pg = await blob.list({ prefix: 'uso/' + mes + '/', cursor: cursor });
      pg.blobs.forEach(function (b) {
        const p = b.pathname.split('/').pop().replace(/\.txt$/, '').split('_');
        if (p.length < 7) return;
        const u = { entrada: +p[2], saida: +p[3], cacheLeitura: +p[4], cacheEscrita: +p[5] };
        saida.push({ quando: new Date(+p[0]).toISOString(), origem: p[1], quem: p[6], tokensEntrada: u.entrada + u.cacheLeitura + u.cacheEscrita, tokensSaida: u.saida, custo: custo(u) });
      });
      cursor = pg.hasMore ? pg.cursor : undefined;
    } while (cursor);
  }
  return saida.sort(function (a, b) { return b.quando.localeCompare(a.quando); });
}
