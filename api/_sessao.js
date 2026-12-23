// Login do Hub Comercial. Os usuários ficam na tabela "usuarios" do Supabase (supabase/usuarios.sql),
// a senha só como hash (scrypt) e a sessão num cookie assinado, HttpOnly (api/_token.js).
// Toda função que lê ou grava dados começa assim (ver PADRAO.md):
//   const eu = await exigir(request, corpo, 'hub.controle');   // logado e com pelo menos uma das permissões
//   if (eu instanceof Response) return eu;                      // 401 (entrar de novo) ou 403 (sem permissão)
// exigir() também põe a pessoa logada em corpo._quem: o registro de acessos usa ela, não o que a página mandou.
import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { rest, resposta } from './_comum.js';
import { lerToken, cookieDe } from './_token.js';
import { efetivas, pode, comercialDe } from './_permissoes.js';

/* ---------- Tabela "usuarios" (trocada por uma falsa em memória nos testes e no servidor local) ---------- */
const COLUNAS = 'id,email,nome,fone,papel,permissoes,ativo,senha_hash,convite_hash,convite_expira,sessao_versao,falhas,bloqueado_ate,ultimo_acesso,criado_em,criado_por,atualizado_em';
const um = async function (r) { const l = await r.json(); return l[0] || null; };
export class Duplicado extends Error { constructor() { super('E-mail já cadastrado.'); this.name = 'Duplicado'; } }

export const banco = {
  async porEmail(email) { return um(await rest('usuarios', '?select=' + COLUNAS + '&email=eq.' + encodeURIComponent(email))); },
  async porId(id) {
    if (!/^[0-9a-f-]{36}$/i.test(String(id))) return null;
    return um(await rest('usuarios', '?select=' + COLUNAS + '&id=eq.' + id));
  },
  async porConvite(hash) { return um(await rest('usuarios', '?select=' + COLUNAS + '&convite_hash=eq.' + encodeURIComponent(hash))); },
  async listar() { return (await rest('usuarios', '?select=' + COLUNAS + '&order=nome')).json(); },
  async contarAdmins() { return (await (await rest('usuarios', '?select=id&papel=eq.admin&ativo=is.true')).json()).length; },
  async criar(linha) {
    const r = await rest('usuarios', '', { method: 'POST', body: JSON.stringify(linha), headers: { Prefer: 'return=representation' } });
    if (r.status === 409) throw new Duplicado();
    return um(r);
  },
  async mudar(id, campos) {
    const r = await rest('usuarios', '?id=eq.' + id, { method: 'PATCH', body: JSON.stringify(Object.assign({}, campos, { atualizado_em: new Date().toISOString() })), headers: { Prefer: 'return=representation' } });
    if (r.status === 409) throw new Duplicado();
    return um(r);
  },
  async apagar(id) { await rest('usuarios', '?id=eq.' + id, { method: 'DELETE' }); }
};

/* ---------- Senha ---------- */
const N = 16384, R = 8, P = 1, TAM = 64;
const scryptP = function (senha, sal, n, r, p) {
  return new Promise(function (ok, erro) { scrypt(String(senha), sal, TAM, { N: n, r: r, p: p, maxmem: 64 * 1024 * 1024 }, function (e, k) { if (e) erro(e); else ok(k); }); });
};
export async function hashSenha(senha) {
  const sal = randomBytes(16);
  const k = await scryptP(senha, sal, N, R, P);
  return ['scrypt', N, R, P, sal.toString('base64'), k.toString('base64')].join('$');
}
export async function confereSenha(senha, hash) {
  const p = String(hash || '').split('$');
  if (p[0] !== 'scrypt' || p.length !== 6) { await scryptP(senha, 'sem-usuario', N, R, P); return false; }   // mesmo tempo com ou sem usuário
  const k = await scryptP(senha, Buffer.from(p[4], 'base64'), Number(p[1]), Number(p[2]), Number(p[3]));
  const esperado = Buffer.from(p[5], 'base64');
  return k.length === esperado.length && timingSafeEqual(k, esperado);
}
/** '' se a senha serve; senão, o motivo. */
export function senhaFraca(senha, email) {
  const s = String(senha || '');
  if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (s.length > 200) return 'Senha longa demais.';
  if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
  const antesDaArroba = String(email || '').split('@')[0].toLowerCase();
  if (antesDaArroba.length >= 4 && s.toLowerCase().indexOf(antesDaArroba) !== -1) return 'A senha não pode ter o seu e-mail.';
  return '';
}

/* ---------- Link de acesso (primeiro acesso e "esqueci a senha"): guarda só o hash do código ---------- */
export const DIAS_CONVITE = 7;
export const hashCodigo = function (codigo) { return createHash('sha256').update(String(codigo)).digest('hex'); };
export function novoConvite() {
  const codigo = randomBytes(32).toString('hex');
  return { codigo: codigo, campos: { convite_hash: hashCodigo(codigo), convite_expira: new Date(Date.now() + DIAS_CONVITE * 864e5).toISOString() } };
}

/* ---------- Quem é a pessoa ---------- */
/** O que as páginas podem ver do usuário (nunca o hash da senha nem o do link). */
export function publico(u) {
  return { id: u.id, nome: u.nome || '', email: u.email, fone: u.fone || '', papel: u.papel, permissoes: efetivas(u), admin: u.papel === 'admin', comercial: comercialDe(u) };   // comercial: tem calculadora de metas
}

// Cada pedido confere a pessoa na tabela (para desligar alguém valer na hora), com uma cópia de 10 s por instância
const copia = new Map();
export function esquecer(id) { copia.delete(id); }
async function linhaDe(id) {
  const c = copia.get(id);
  if (c && Date.now() - c.em < 10000) return c.linha;
  const linha = await banco.porId(id);
  copia.set(id, { linha: linha, em: Date.now() });
  return linha;
}

export const sessoes = {
  /** A linha do usuário logado (ativo, com a sessão ainda valendo), ou null. Os testes trocam esta função. */
  async de(request) {
    const t = await lerToken(cookieDe(request));
    if (!t) return null;
    const u = await linhaDe(t.u);
    return u && u.ativo && Number(u.sessao_versao) === Number(t.v) ? Object.assign({ _token: t }, u) : null;
  }
};

/** Usuário logado com pelo menos uma das permissões (nenhuma = basta estar logado). Senão, a resposta de recusa. */
export async function exigir(request, corpo, ...permissoes) {
  let u;
  try { u = await sessoes.de(request); }
  catch (e) { console.error(e); return resposta(502, { erro: 'Não consegui conferir o seu login agora. Tente de novo.' }); }
  if (!u) return resposta(401, { erro: 'Sua sessão terminou. Entre de novo.', codigo: 'sem_sessao' });
  if (permissoes.length && !pode(u, ...permissoes)) return resposta(403, { erro: 'Você não tem permissão para isso. Fale com o administrador.', codigo: 'sem_permissao' });
  if (corpo && typeof corpo === 'object') corpo._quem = { nome: u.nome, email: u.email };
  return u;
}
export { pode };
