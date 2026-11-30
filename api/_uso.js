// Quanto a IA gastou: cada análise vira um arquivo vazio em uso/<AAAA-MM>/ com os números no
// próprio nome. Assim o painel do gestor soma tudo só listando a pasta (sem abrir arquivo nenhum).
import { put, list } from '@vercel/blob';

export const blob = { put, list };   // trocados por falsos no teste (testes/uso.test.js)

// Preço em US$ por 1 milhão de tokens (tabela da Anthropic): entrada, saída, leitura e escrita de cache.
// O raciocínio da IA (thinking) já vem somado nos tokens de saída.
export const PRECOS = {
  'claude-sonnet-5-5': [2, 10, 0.1, 2.5],
  'claude-opus-5-5': [4, 20, 0.2, 5]
};
const NOMES = { 'claude-sonnet-5-5': 'Sonnet 5.5', 'claude-opus-5-5': 'Opus 5.5' };

// Modelo sem preço na tabela (ex.: OpenAI) fica com custo null: o painel mostra só os tokens
export function custo(u, modelo) {
  const p = PRECOS[modelo];
  return p ? (u.entrada * p[0] + u.saida * p[1] + u.cacheLeitura * p[2] + u.cacheEscrita * p[3]) / 1e6 : null;
}

// Dólar do dia pelo Banco Central (PTAX, venda), sem chave. Sem resposta, o painel mostra só em US$.
export async function cotacaoDolar() {
  const d = function (dias) { const x = new Date(Date.now() - dias * 864e5); return String(x.getUTCMonth() + 1).padStart(2, '0') + '-' + String(x.getUTCDate()).padStart(2, '0') + '-' + x.getUTCFullYear(); };
  try {
    const r = await fetch('https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)' +
      "?@dataInicial='" + d(10) + "'&@dataFinalCotacao='" + d(0) + "'&$format=json&$select=cotacaoVenda,dataHoraCotacao", { signal: AbortSignal.timeout(4000) });
    const v = (await r.json()).value || [];
    const ult = v[v.length - 1];
    return ult ? { valor: ult.cotacaoVenda, data: ult.dataHoraCotacao.slice(0, 10) } : null;
  } catch (e) { return null; }
}

function limpo(v) { return String(v || '').normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'x'; }

// Nunca derruba a análise: se não der para guardar, só fica no log
export async function registrarUso(origem, quem, u) {
  if (!u) return;
  const agora = new Date();
  const nome = 'uso/' + agora.toISOString().slice(0, 7) + '/' + agora.getTime() + '_' + limpo(origem) + '_' +
    [u.entrada, u.saida, u.cacheLeitura, u.cacheEscrita].map(function (n) { return Math.round(n) || 0; }).join('_') + '_' + limpo(quem) + '_' + limpo(u.modelo) + '.txt';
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
        const modelo = p[7] || 'claude-opus-5-5';   // os primeiros registros, sem o modelo no nome, foram no Opus
        saida.push({ quando: new Date(+p[0]).toISOString(), origem: p[1], quem: p[6], modelo: NOMES[modelo] || modelo,
          tokensEntrada: u.entrada + u.cacheLeitura + u.cacheEscrita, tokensSaida: u.saida, custo: custo(u, modelo) });
      });
      cursor = pg.hasMore ? pg.cursor : undefined;
    } while (cursor);
  }
  return saida.sort(function (a, b) { return b.quando.localeCompare(a.quando); });
}
