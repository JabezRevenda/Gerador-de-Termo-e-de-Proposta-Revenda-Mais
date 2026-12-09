// Liga e desliga o aviso no navegador e no celular (ver api/_push.js). Qualquer pessoa logada: as diretrizes da
// diretoria avisam todo mundo; lead novo e "você é o próximo" continuam só para quem usa o Distribuidor.
import { resposta, deOutroSite, lerCorpo } from './_comum.js';
import { exigir } from './_sessao.js';
import { waitUntil } from '@vercel/functions';
import { chaves, inscrever, sair } from './_push.js';
import { registrar } from './_registro.js';

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, 20000);
  if (corpo instanceof Response) return corpo;
  const eu = await exigir(request, corpo);   // o aviso é de quem está logado
  if (eu instanceof Response) return eu;
  try {
    if (corpo.acao === 'chave') return resposta(200, { chave: (await chaves()).publicKey });
    const email = eu.email;
    const sub = corpo.sub || {};
    if (corpo.acao === 'sair') { await sair(email, String(sub.endpoint || '')); return resposta(200, { ok: true }); }
    if (corpo.acao !== 'inscrever') return resposta(400, { erro: 'Ação inválida.' });
    // Só endereços de serviços de push de verdade (https), com as chaves que o navegador gera
    if (!/^https:\/\//.test(sub.endpoint || '') || String(sub.endpoint).length > 1000 || !sub.keys || typeof sub.keys.p256dh !== 'string' || typeof sub.keys.auth !== 'string') {
      return resposta(400, { erro: 'Inscrição inválida.' });
    }
    const nome = eu.nome;
    await inscrever(email, nome, { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh.slice(0, 200), auth: sub.keys.auth.slice(0, 100) } });
    if (corpo.novo) waitUntil(registrar(request, { nome: nome, email: email }, corpo.de === 'distribuidor' ? 'distribuidor' : 'processos', 'Ligou os avisos no navegador'));
    return resposta(200, { ok: true });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui agora. Tente de novo.' });
  }
}
