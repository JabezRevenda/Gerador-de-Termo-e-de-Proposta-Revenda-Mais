// Cookie da sessão: "<dados>.<assinatura>", assinado com HMAC-SHA256. Só usa Web Crypto (sem node:crypto)
// porque o middleware.js das páginas também lê este cookie. Quem é a pessoa e se ela ainda está ativa
// é conferido nas funções (api/_sessao.js); aqui só se a assinatura confere e se ainda não venceu.
//   dados: { u: id do usuário, v: versão da sessão (muda ao trocar a senha), e: vence em (ms), n: emitido em (ms) }
export const COOKIE = 'rm_sessao';
export const DURACAO = 30 * 864e5;   // 30 dias; renova sozinho enquanto a pessoa usa (api/sessao.js, ação "eu")

/** O segredo da assinatura: SESSAO_SEGREDO, ou derivado da chave secreta do Supabase se ela não existir. */
function segredo() { return process.env.SESSAO_SEGREDO || process.env.SUPABASE_SECRET_KEY || ''; }

let chave = null, chaveDe = '';
async function chaveHmac() {
  const s = segredo();
  if (!s) throw new Error('Falta SESSAO_SEGREDO (ou SUPABASE_SECRET_KEY) nas variáveis da Vercel.');
  if (chave && chaveDe === s) return chave;
  const bruto = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rm-sessao:' + s));
  chave = await crypto.subtle.importKey('raw', bruto, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  chaveDe = s;
  return chave;
}

function paraB64(bytes) {
  let s = '';
  new Uint8Array(bytes).forEach(function (b) { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function deB64(txt) {
  const s = atob(String(txt).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export async function criarToken(dados) {
  const corpo = paraB64(new TextEncoder().encode(JSON.stringify(dados)));
  const assinatura = await crypto.subtle.sign('HMAC', await chaveHmac(), new TextEncoder().encode(corpo));
  return corpo + '.' + paraB64(assinatura);
}

/** Os dados do token, ou null se a assinatura não confere, se venceu ou se está malformado. */
export async function lerToken(token) {
  try {
    const partes = String(token || '').split('.');
    if (partes.length !== 2 || !partes[0] || !partes[1]) return null;
    const ok = await crypto.subtle.verify('HMAC', await chaveHmac(), deB64(partes[1]), new TextEncoder().encode(partes[0]));
    if (!ok) return null;
    const d = JSON.parse(new TextDecoder().decode(deB64(partes[0])));
    return d && typeof d.u === 'string' && Number(d.e) > Date.now() ? d : null;
  } catch (e) { return null; }
}

/** O valor do cookie da sessão no pedido. */
export function cookieDe(request) {
  const m = String(request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

/** Cabeçalho Set-Cookie. Sem valor: apaga. Secure só em https (no computador, o servidor local é http). */
export function montarCookie(request, valor, segundos) {
  const https = new URL(request.url).protocol === 'https:';
  return COOKIE + '=' + (valor ? encodeURIComponent(valor) : '') + '; Path=/; HttpOnly; SameSite=Lax' + (https ? '; Secure' : '') +
    '; Max-Age=' + (valor ? Math.round(segundos || DURACAO / 1000) : 0);
}
