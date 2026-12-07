// Transcreve a gravação de uma ligação (aba CRM → Ligação) com o Deepgram Nova-3, em português.
// Recebe { url } (link direto da gravação) ou um trecho de áudio WAV que o navegador já cortou
// (a Vercel aceita no máximo 4,5 MB por pedido). A chave fica só na Vercel: DEEPGRAM_API_KEY.
import { waitUntil } from '@vercel/functions';
import { resposta, deOutroSite } from './_comum.js';
import { registrarUso } from './_uso.js';
import { registrar } from './_registro.js';
import { exigir } from './_sessao.js';

export const deepgram = { url: 'https://api.deepgram.com/v1/listen' };   // trocado no teste (testes/transcrever.test.js)
const PARAMETROS = '?model=nova-3&language=pt-BR&smart_format=true&utterances=true&diarize_model=latest';
const LIMITE = 4400000;


// "Falante 1: ..." por fala, juntando falas seguidas da mesma pessoa
export function falas(j) {
  const us = (j.results && j.results.utterances) || [];
  const linhas = [];
  us.forEach(function (u) {
    const t = String(u.transcript || '').trim();
    if (!t) return;
    const quem = 'Falante ' + ((Number(u.speaker) || 0) + 1);
    const ult = linhas[linhas.length - 1];
    if (ult && ult.quem === quem) ult.t += ' ' + t; else linhas.push({ quem: quem, t: t });
  });
  if (linhas.length) return linhas.map(function (l) { return l.quem + ': ' + l.t; }).join('\n');
  const alt = ((((j.results || {}).channels || [])[0] || {}).alternatives || [])[0] || {};
  return String(alt.transcript || '').trim();
}

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const eu = await exigir(request, null, 'hub.crm');
  if (eu instanceof Response) return eu;
  const chave = process.env.DEEPGRAM_API_KEY;
  if (!chave) return resposta(503, { codigo: 'sem_chave', erro: 'A transcrição de ligações ainda não está ligada: falta a chave DEEPGRAM_API_KEY nas variáveis da Vercel.' });

  const tipo = (request.headers.get('content-type') || '').toLowerCase();
  const quem = eu.nome;
  let corpo, porLink = false;
  if (tipo.includes('application/json')) {
    let url = '';
    try { url = String((await request.json()).url || '').trim(); } catch (e) { /* corpo inválido */ }
    if (!/^https?:\/\/\S+$/i.test(url)) return resposta(400, { erro: 'Cole o link da gravação, começando com http.' });
    corpo = JSON.stringify({ url: url });
    porLink = true;
  } else if (/^(audio|video)\//.test(tipo)) {
    corpo = await request.arrayBuffer();
    if (!corpo.byteLength) return resposta(400, { erro: 'O áudio chegou vazio.' });
    if (corpo.byteLength > LIMITE) return resposta(413, { erro: 'Trecho de áudio grande demais.' });
  } else {
    return resposta(400, { erro: 'Mande o link da gravação ou o áudio.' });
  }

  let r;
  try {
    r = await fetch(deepgram.url + PARAMETROS, {
      method: 'POST', headers: { Authorization: 'Token ' + chave, 'Content-Type': porLink ? 'application/json' : tipo },
      body: corpo, signal: AbortSignal.timeout(280000)
    });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Sem conexão com o serviço de transcrição. Tente de novo em instantes.' });
  }
  const j = await r.json().catch(function () { return {}; });
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) return resposta(500, { codigo: 'chave_invalida', erro: 'A chave do Deepgram configurada na Vercel é inválida.' });
    if (r.status === 402) return resposta(402, { erro: 'A conta do Deepgram está sem créditos.' });
    if (r.status === 429) return resposta(429, { erro: 'Muitas transcrições ao mesmo tempo. Espere um minuto e tente de novo.' });
    if (porLink && r.status === 400) return resposta(400, { erro: 'Não consegui baixar a gravação desse link. O link precisa abrir o arquivo direto, sem pedir login. Se não der, baixe o vídeo e suba no +.' });
    console.error('deepgram', r.status, j.err_code, j.err_msg);
    return resposta(502, { erro: 'O serviço de transcrição recusou o arquivo' + (j.err_msg ? ': ' + j.err_msg : '.') });
  }
  const duracao = Number((j.metadata || {}).duration) || 0;
  if (duracao) waitUntil(registrarUso('transcricao', quem, { modelo: 'deepgram-nova-3', entrada: duracao, saida: 0, cacheLeitura: 0, cacheEscrita: 0 }));
  if (duracao) waitUntil(registrar(request, { nome: eu.nome, email: eu.email }, 'hub', 'Transcreveu ' + Math.round(duracao / 60) + ' min de uma ligação'));
  return resposta(200, { texto: falas(j), duracao: duracao });
}
