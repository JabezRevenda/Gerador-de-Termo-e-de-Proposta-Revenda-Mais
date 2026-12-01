// Liga e desliga o aviso do navegador de quem usa o Distribuidor (ver api/_push.js).
import { chaves, inscrever, sair } from './_push.js';

function resposta(status, corpo) { return Response.json(corpo, { status: status }); }

export async function POST(request) {
  const origem = request.headers.get('origin');
  if (origem) {
    let hostOrigem = '';
    try { hostOrigem = new URL(origem).host; } catch (e) { /* origem inválida */ }
    if (hostOrigem !== request.headers.get('host')) return resposta(403, { erro: 'Origem não permitida.' });
  }
  let corpo;
  try { corpo = JSON.parse(await request.text()); } catch (e) { return resposta(400, { erro: 'Pedido inválido.' }); }
  try {
    if (corpo.acao === 'chave') return resposta(200, { chave: (await chaves()).publicKey });
    const email = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return resposta(400, { erro: 'Coloque seu e-mail no perfil.' });
    const sub = corpo.sub || {};
    if (corpo.acao === 'sair') { await sair(email, String(sub.endpoint || '')); return resposta(200, { ok: true }); }
    if (corpo.acao !== 'inscrever') return resposta(400, { erro: 'Ação inválida.' });
    // Só endereços de serviços de push de verdade (https), com as chaves que o navegador gera
    if (!/^https:\/\//.test(sub.endpoint || '') || String(sub.endpoint).length > 1000 || !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
      return resposta(400, { erro: 'Inscrição inválida.' });
    }
    const nome = typeof corpo.nome === 'string' ? corpo.nome.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
    await inscrever(email, nome, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh.slice(0, 200), auth: sub.keys.auth.slice(0, 100) } });
    return resposta(200, { ok: true });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui agora. Tente de novo.' });
  }
}
