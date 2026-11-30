// Lê a transcrição de uma reunião de vendas com IA e devolve a proposta + a ficha do lead (CRM).
// Roda na Vercel: a chave fica só nas variáveis de ambiente do projeto, nunca no navegador.
// As instruções e o formato da resposta vêm da tela (ia-pedido.js), que monta o catálogo a
// partir das mesmas tabelas de preço da proposta. A chamada à IA fica em api/_ia.js.
import { waitUntil } from '@vercel/functions';
import { analisar, traduzirErro, provedor } from './_ia.js';
import { registrarUso } from './_uso.js';

const LIMITE_TRANSCRICAO = 400000;   // caracteres (~3 h de reunião)
const LIMITE_INSTRUCOES = 40000;
const LIMITE_SCHEMA = 20000;

function resposta(status, corpo) {
  return Response.json(corpo, { status: status });
}

export async function POST(request) {
  const qual = provedor();
  if (!qual) {
    return resposta(503, { codigo: 'sem_chave', erro: 'A IA ainda não está ligada: falta a chave (OPENAI_API_KEY ou ANTHROPIC_API_KEY) nas variáveis de ambiente da Vercel.' });
  }

  // Só o próprio site chama esta função
  const origem = request.headers.get('origin');
  if (origem) {
    let hostOrigem = '';
    try { hostOrigem = new URL(origem).host; } catch (e) { /* origem inválida */ }
    if (hostOrigem !== request.headers.get('host')) return resposta(403, { erro: 'Origem não permitida.' });
  }

  let corpo;
  try { corpo = await request.json(); } catch (e) { return resposta(400, { erro: 'Pedido inválido.' }); }
  const transcricao = typeof corpo.transcricao === 'string' ? corpo.transcricao.trim() : '';
  const instrucoes = typeof corpo.instrucoes === 'string' ? corpo.instrucoes : '';
  const schema = corpo.schema;
  if (transcricao.length < 80) return resposta(400, { erro: 'A transcrição está vazia ou curta demais.' });
  if (transcricao.length > LIMITE_TRANSCRICAO) return resposta(413, { erro: 'A transcrição é grande demais. Mande só a reunião (até ~3 horas).' });
  if (!instrucoes || instrucoes.length > LIMITE_INSTRUCOES) return resposta(400, { erro: 'Instruções inválidas.' });
  if (!schema || typeof schema !== 'object' || JSON.stringify(schema).length > LIMITE_SCHEMA) return resposta(400, { erro: 'Formato de resposta inválido.' });
  const quem = typeof corpo.quem === 'string' ? corpo.quem : '';   // só para o painel saber quem gastou
  const origemUso = corpo.tipo === 'ligacao' ? 'ligacao' : 'crm';   // para o painel de custos separar reunião e ligação
  const anotar = function (r) { waitUntil(registrarUso(origemUso, quem, r.uso)); return r; };
  const anotarErro = function (e) { if (e && e.uso) waitUntil(registrarUso(origemUso + '-erro', quem, e.uso)); return traduzirErro(e); };

  // Ao vivo: uma linha JSON por pedaço do que a IA escreve ({t}) e, no fim, {resultado} ou {erro}
  if (corpo.aoVivo) {
    const cod = new TextEncoder();
    return new Response(new ReadableStream({
      async start(ctl) {
        const enviar = function (o) { ctl.enqueue(cod.encode(JSON.stringify(o) + '\n')); };
        try {
          enviar({ resultado: anotar(await analisar(instrucoes, schema, transcricao, function (t) { enviar({ t: t }); })).resultado });
        } catch (e) {
          const t = anotarErro(e);
          enviar({ erro: t.erro, codigo: t.codigo });
        }
        ctl.close();
      }
    }), { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform' } });
  }

  try {
    const r = anotar(await analisar(instrucoes, schema, transcricao));
    return resposta(200, { resultado: r.resultado, provedor: r.provedor });
  } catch (e) {
    const t = anotarErro(e);
    return resposta(t.status, { codigo: t.codigo, erro: t.erro });
  }
}
