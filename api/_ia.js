// Chamada à IA (OpenAI ou Claude), usada por api/analisar-reuniao.js (aba CRM) e pelo Teams
// (api/_teams.js). Arquivo com _ na frente: a Vercel não publica como rota.
//   OPENAI_API_KEY     → usa a OpenAI (modelo em OPENAI_MODEL, padrão gpt-5.5)
//   ANTHROPIC_API_KEY  → usa o Claude, da Anthropic
// Com as duas configuradas, vale IA_PROVEDOR ("openai" ou "anthropic"); sem ela, a OpenAI.
import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';

const MODELO_OPENAI = process.env.OPENAI_MODEL || 'gpt-5.5';
// Sonnet 5.5: dá conta de ler a reunião e montar ficha e feedback, custa a metade do Opus e responde
// mais rápido. Para voltar ao Opus, crie IA_MODELO=claude-opus-5-5 nas variáveis da Vercel.
export const MODELO_ANTHROPIC = process.env.IA_MODELO || 'claude-sonnet-5-5';

export class ErroIA extends Error {
  constructor(status, mensagem, codigo) { super(mensagem); this.status = status; this.codigo = codigo; }
}

export function provedor() {
  const temOpenAI = !!process.env.OPENAI_API_KEY;
  const temAnthropic = !!process.env.ANTHROPIC_API_KEY;
  if (temOpenAI && temAnthropic) return process.env.IA_PROVEDOR === 'anthropic' ? 'anthropic' : 'openai';
  return temOpenAI ? 'openai' : temAnthropic ? 'anthropic' : null;
}

function mensagemUsuario(transcricao) {
  return 'Transcrição da reunião:\n\n<transcricao>\n' + transcricao + '\n</transcricao>';
}

// OpenAI — Responses API com Structured Outputs (o JSON volta exatamente no formato do schema)
async function analisarOpenAI(instrucoes, schema, transcricao) {
  const client = new OpenAI();
  const r = await client.responses.create({
    model: MODELO_OPENAI,
    instructions: instrucoes,
    input: mensagemUsuario(transcricao),
    text: { format: { type: 'json_schema', name: 'proposta_e_ficha_crm', schema: schema, strict: true } }
  });
  const u = r.usage || {}, cache = (u.input_tokens_details || {}).cached_tokens || 0;
  const uso = { modelo: MODELO_OPENAI, entrada: (u.input_tokens || 0) - cache, saida: u.output_tokens || 0, cacheLeitura: cache, cacheEscrita: 0 };
  const recusou = (r.output || []).some(function (item) {
    return item.type === 'message' && (item.content || []).some(function (c) { return c.type === 'refusal'; });
  });
  if (recusou) throw Object.assign(new ErroIA(422, 'A IA não quis analisar esta transcrição. Confira se o arquivo é mesmo a reunião.', 'recusa'), { uso: uso });
  if (r.status === 'incomplete') throw Object.assign(new ErroIA(502, 'A resposta da IA ficou incompleta. Tente de novo.'), { uso: uso });
  return { texto: r.output_text, uso: uso };
}

// Anthropic (Claude) — structured outputs + fallback do lado da API se o modelo recusar
async function analisarAnthropic(instrucoes, schema, transcricao, aoEscrever) {
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODELO_ANTHROPIC,
    max_tokens: 32000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: schema } },
    system: instrucoes,
    messages: [{ role: 'user', content: mensagemUsuario(transcricao) }]
  });
  if (aoEscrever) stream.on('text', aoEscrever);   // a tela vai mostrando a ficha enquanto a IA escreve
  const msg = await stream.finalMessage();
  const u = msg.usage || {};
  // Recusa e resposta cortada também são cobradas: o uso vai junto no erro (api/_uso.js registra)
  const uso = { modelo: msg.model || MODELO_ANTHROPIC, entrada: u.input_tokens || 0, saida: u.output_tokens || 0, cacheLeitura: u.cache_read_input_tokens || 0, cacheEscrita: u.cache_creation_input_tokens || 0 };
  if (msg.stop_reason === 'refusal') throw Object.assign(new ErroIA(422, 'A IA não quis analisar esta transcrição. Confira se o arquivo é mesmo a reunião.', 'recusa'), { uso: uso });
  if (msg.stop_reason === 'max_tokens') throw Object.assign(new ErroIA(502, 'A resposta da IA ficou incompleta. Tente de novo.'), { uso: uso });
  return { texto: msg.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join(''), uso: uso };
}

// Erros das duas APIs viram uma mensagem em português ({ status, erro, codigo })
function erro(status, corpo) { return Object.assign({ status: status }, corpo); }
export function traduzirErro(e) {
  if (e instanceof ErroIA) return erro(e.status, { codigo: e.codigo, erro: e.message });
  if (e instanceof SyntaxError) return erro(502, { erro: 'A resposta da IA veio fora do formato. Tente de novo.' });
  const daApi = e instanceof OpenAI.APIError || e instanceof Anthropic.APIError;
  if (!daApi) { console.error(e); return erro(500, { erro: 'Não deu para analisar a reunião.' }); }
  if (e instanceof OpenAI.APIConnectionError || e instanceof Anthropic.APIConnectionError) {
    return erro(502, { erro: 'Sem conexão com a IA agora. Tente de novo em instantes.' });
  }
  if (e.status === 401 || e.status === 403) {
    return erro(500, { codigo: 'chave_invalida', erro: 'A chave da IA configurada na Vercel é inválida ou não tem permissão.' });
  }
  if (e.status === 429) {
    const semCredito = /quota|credit|billing/i.test(String(e.message));
    return erro(429, { erro: semCredito
      ? 'A conta da IA está sem créditos. Adicione saldo no painel da OpenAI/Anthropic.'
      : 'Limite de uso da IA atingido. Espere um minuto e tente de novo.' });
  }
  if (e.status === 400 || e.status === 404) return erro(502, { erro: 'A IA recusou o pedido: ' + e.message });
  return erro(502, { erro: 'A IA está instável agora. Tente de novo em instantes.' });
}


// Analisa a transcrição e devolve o objeto no formato do schema. aoEscrever(pedaço) recebe o JSON
// conforme a IA escreve (só no Claude; na OpenAI vem tudo no fim).
export async function analisar(instrucoes, schema, transcricao, aoEscrever) {
  const qual = provedor();
  if (!qual) throw new ErroIA(503, 'A IA ainda não está ligada: falta a chave (OPENAI_API_KEY ou ANTHROPIC_API_KEY) nas variáveis de ambiente da Vercel.', 'sem_chave');
  const r = qual === 'openai'
    ? await analisarOpenAI(instrucoes, schema, transcricao)
    : await analisarAnthropic(instrucoes, schema, transcricao, aoEscrever);
  let resultado;
  try { resultado = JSON.parse(r.texto); } catch (e) { throw Object.assign(e, { uso: r.uso }); }
  return { resultado: resultado, provedor: qual, uso: r.uso };   // uso: tokens gastos (api/_uso.js)
}
