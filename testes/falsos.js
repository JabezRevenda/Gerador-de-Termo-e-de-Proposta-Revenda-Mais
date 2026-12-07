// Tabela "usuarios" em memória, com o mesmo comportamento do Supabase (e-mail único, id uuid).
// Usada pelos testes e pelo servidor local (testes/servidor.mjs). Não é um teste: npm test só roda *.test.js.
import { randomUUID } from 'node:crypto';
import { Duplicado } from '../api/_sessao.js';

export function bancoEmMemoria(banco) {
  const linhas = new Map();
  const copia = function (u) { return u ? JSON.parse(JSON.stringify(u)) : null; };
  const emailUsado = function (email, menos) { for (const u of linhas.values()) if (u.email === email && u.id !== menos) return true; return false; };
  banco.porEmail = async function (email) { for (const u of linhas.values()) if (u.email === email) return copia(u); return null; };
  banco.porId = async function (id) { return copia(linhas.get(id)); };
  banco.porConvite = async function (hash) { for (const u of linhas.values()) if (u.convite_hash === hash) return copia(u); return null; };
  banco.listar = async function () { return [...linhas.values()].map(copia).sort(function (a, b) { return a.nome.localeCompare(b.nome); }); };
  banco.contarAdmins = async function () { return [...linhas.values()].filter(function (u) { return u.papel === 'admin' && u.ativo; }).length; };
  banco.criar = async function (l) {
    if (emailUsado(l.email)) throw new Duplicado();
    const agora = new Date().toISOString();
    const u = Object.assign({ id: randomUUID(), fone: '', papel: 'consultor', permissoes: [], ativo: true, senha_hash: null, convite_hash: null, convite_expira: null,
      sessao_versao: 1, falhas: 0, bloqueado_ate: null, ultimo_acesso: null, criado_em: agora, criado_por: '', atualizado_em: agora }, copia(l));
    linhas.set(u.id, u);
    return copia(u);
  };
  banco.mudar = async function (id, campos) {
    const u = linhas.get(id);
    if (!u) return null;
    if (campos.email && emailUsado(campos.email, id)) throw new Duplicado();
    Object.assign(u, copia(campos), { atualizado_em: new Date().toISOString() });
    return copia(u);
  };
  banco.apagar = async function (id) { linhas.delete(id); };
  return linhas;
}

/** Faz de conta que alguém está logado (sessoes.de de api/_sessao.js). Sem usuário: ninguém logado.
 *  Sem papel, é administrador (tem tudo). Devolve o usuário, para o teste trocar de pessoa no meio. */
export function logar(sessoes, u) {
  const quem = u ? Object.assign({ id: 'u-' + (u.email || 'x'), nome: 'Ana', email: 'ana@x.com', fone: '', papel: 'admin', permissoes: [], ativo: true, sessao_versao: 1 }, u) : null;
  sessoes.de = async function () { return quem; };
  return quem;
}
