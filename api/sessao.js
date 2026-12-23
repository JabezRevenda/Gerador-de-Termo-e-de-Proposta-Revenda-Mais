// Entrar, sair e o próprio perfil. A página /entrar e o comum.js (RM.sessao) chamam esta função.
//   entrar      { email, senha }          confere a senha e grava o cookie da sessão
//   sair        {}                        apaga o cookie
//   eu          {}                        quem está logado (e renova o cookie); 401 se a sessão acabou
//   perfil      { nome, fone }            a própria pessoa muda o nome e o telefone (o e-mail só o administrador)
//   senha       { atual, nova }           troca a senha; os outros aparelhos saem
//   convite     { codigo }                o link de acesso ainda vale? devolve o nome e o e-mail
//   criarSenha  { codigo, senha }         cria a senha pelo link de acesso e já entra
import { waitUntil } from '@vercel/functions';
import { deOutroSite, lerCorpo, emailDe, nomeDe } from './_comum.js';
import { criarToken, montarCookie, DURACAO } from './_token.js';
import { banco, sessoes, publico, hashSenha, confereSenha, senhaFraca, hashCodigo, esquecer } from './_sessao.js';
import { marcaComercial, pode } from './_permissoes.js';
import { gruposDoPainel } from './_metas.js';
import { registrar } from './_registro.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste

/** O usuário para a página. Administrador e gestor também vendem: sem a marca em Usuários, vale o time do Painel de gestão. */
async function quem(u) {
  const p = publico(u);
  if (!p.comercial && !marcaComercial(u) && pode(u, 'hub.controle')) p.comercial = (await gruposDoPainel())[u.email] || '';
  return p;
}

const TENTATIVAS = 5;            // erradas seguidas, e o e-mail fica bloqueado por
const BLOQUEIO = 15 * 60000;     // 15 minutos
const ERRO_LOGIN = 'E-mail ou senha incorretos.';

function json(status, corpo, cookie) {
  const h = { 'Cache-Control': 'no-store' };
  if (cookie) h['Set-Cookie'] = cookie;
  return Response.json(corpo, { status: status, headers: h });
}
async function cookieDaSessao(request, u) {
  const agora = Date.now();
  return montarCookie(request, await criarToken({ u: u.id, v: Number(u.sessao_versao) || 1, e: agora + DURACAO, n: agora }), DURACAO / 1000);
}
const foneDe = function (v) { return String(v || '').replace(/[^\d()+\- ]/g, '').slice(0, 20); };

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, 5000);
  if (corpo instanceof Response) return corpo;
  const apagar = montarCookie(request, '');

  try {
    if (corpo.acao === 'entrar') {
      const email = emailDe(corpo.email), senha = String(corpo.senha || '');
      if (!email || !senha) return json(400, { erro: 'Preencha o e-mail e a senha.' });
      const u = await banco.porEmail(email);
      if (u && u.bloqueado_ate && Date.parse(u.bloqueado_ate) > Date.now()) {
        return json(429, { erro: 'Muitas tentativas erradas. Espere 15 minutos ou peça um novo link de acesso ao administrador.' });
      }
      const certa = await confereSenha(senha, u && u.senha_hash);   // sem usuário, gasta o mesmo tempo
      if (!u || !certa) {
        if (u) {
          const falhas = (Number(u.falhas) || 0) + 1;
          await banco.mudar(u.id, falhas >= TENTATIVAS ? { falhas: 0, bloqueado_ate: new Date(Date.now() + BLOQUEIO).toISOString() } : { falhas: falhas });
          registro.depois(registro.registrar(request, { nome: u.nome, email: u.email }, 'login', 'Errou a senha' + (falhas >= TENTATIVAS ? ' (bloqueado por 15 min)' : '')));
        }
        return json(401, { erro: ERRO_LOGIN });
      }
      if (!u.ativo) return json(403, { erro: 'Seu acesso está desativado. Fale com o administrador.' });
      const agora = new Date().toISOString();
      await banco.mudar(u.id, { falhas: 0, bloqueado_ate: null, ultimo_acesso: agora });
      registro.depois(registro.registrar(request, { nome: u.nome, email: u.email }, 'login', 'Entrou no sistema'));
      return json(200, { usuario: await quem(u) }, await cookieDaSessao(request, u));
    }

    if (corpo.acao === 'sair') return json(200, { ok: true }, apagar);

    if (corpo.acao === 'convite' || corpo.acao === 'criarSenha') {
      const codigo = String(corpo.codigo || '');
      const u = /^[0-9a-f]{64}$/.test(codigo) ? await banco.porConvite(hashCodigo(codigo)) : null;
      if (!u || !u.convite_expira || Date.parse(u.convite_expira) < Date.now()) {
        return json(410, { erro: 'Este link de acesso não vale mais. Peça um novo ao administrador.' });
      }
      if (!u.ativo) return json(403, { erro: 'Seu acesso está desativado. Fale com o administrador.' });
      if (corpo.acao === 'convite') return json(200, { nome: u.nome, email: u.email, primeiro: !u.senha_hash });
      const fraca = senhaFraca(corpo.senha, u.email);
      if (fraca) return json(400, { erro: fraca });
      const novo = await banco.mudar(u.id, {
        senha_hash: await hashSenha(corpo.senha), convite_hash: null, convite_expira: null, falhas: 0, bloqueado_ate: null,
        sessao_versao: (Number(u.sessao_versao) || 1) + 1, ultimo_acesso: new Date().toISOString()
      });
      esquecer(u.id);
      registro.depois(registro.registrar(request, { nome: u.nome, email: u.email }, 'login', u.senha_hash ? 'Criou uma senha nova pelo link de acesso' : 'Fez o primeiro acesso e criou a senha'));
      return json(200, { usuario: await quem(novo) }, await cookieDaSessao(request, novo));
    }

    // Daqui para baixo, só logado
    const u = await sessoes.de(request);
    if (!u) return json(401, { erro: 'Sua sessão terminou. Entre de novo.', codigo: 'sem_sessao' }, apagar);

    if (corpo.acao === 'eu') {
      // Renova o cookie uma vez por dia de uso e anota o último acesso (sem gravar a cada página aberta)
      const velho = Date.now() - Number(u._token.n || 0) > 864e5;
      if (velho) await banco.mudar(u.id, { ultimo_acesso: new Date().toISOString() });
      return json(200, { usuario: await quem(u) }, velho ? await cookieDaSessao(request, u) : null);
    }

    if (corpo.acao === 'perfil') {
      const nome = nomeDe(corpo.nome);
      if (!/[A-Za-zÀ-ÿ]{2}/.test(nome)) return json(400, { erro: 'Preencha seu nome (com letras).' });
      const novo = await banco.mudar(u.id, { nome: nome, fone: foneDe(corpo.fone) });
      esquecer(u.id);
      if (novo.nome !== u.nome) registro.depois(registro.registrar(request, { nome: novo.nome, email: u.email }, 'usuarios', 'Mudou o próprio nome de ' + u.nome + ' para ' + novo.nome));
      return json(200, { usuario: await quem(novo) });
    }

    if (corpo.acao === 'senha') {
      if (!(await confereSenha(String(corpo.atual || ''), u.senha_hash))) return json(400, { erro: 'A senha atual não confere.' });
      const fraca = senhaFraca(corpo.nova, u.email);
      if (fraca) return json(400, { erro: fraca });
      const novo = await banco.mudar(u.id, { senha_hash: await hashSenha(corpo.nova), sessao_versao: (Number(u.sessao_versao) || 1) + 1 });
      esquecer(u.id);
      registro.depois(registro.registrar(request, { nome: u.nome, email: u.email }, 'login', 'Trocou a senha'));
      return json(200, { usuario: await quem(novo) }, await cookieDaSessao(request, novo));   // este aparelho continua; os outros saem
    }

    return json(400, { erro: 'Ação inválida.' });
  } catch (e) {
    console.error(e);
    return json(502, { erro: 'Não consegui conferir agora. Tente de novo em instantes.' });
  }
}
