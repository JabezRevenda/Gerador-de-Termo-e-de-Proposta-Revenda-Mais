// Usuários e permissões (página /usuarios). Só quem tem a permissão "usuarios".
//   listar   {}                                   todos, com a situação do acesso, e o catálogo de permissões e papéis
//   salvar   { usuario: { id?, nome, email, fone, papel, permissoes, comercial?, ativo } }   cria (e devolve o link de acesso) ou altera
//   comercial { id, comercial }                  só isso: 'interno', 'externo' ou 'nao' (metas e Painel de gestão). Não é acesso: cada um pode mudar o próprio
//   link     { id }                               novo link de acesso: primeiro acesso ou "esqueci a senha" (vale 7 dias)
//   excluir  { id }
// Travas: ninguém mexe no próprio papel, nas próprias permissões nem se desativa; sempre fica um administrador ativo;
// e só administrador cria ou altera administrador ou dá a permissão "usuarios" (senão daria para se promover).
import { waitUntil } from '@vercel/functions';
import { resposta, deOutroSite, lerCorpo, lerJson, emailDe, nomeDe } from './_comum.js';
import { banco, exigir, publico, novoConvite, esquecer, Duplicado, DIAS_CONVITE } from './_sessao.js';
import { GRUPOS, PAPEIS, COMERCIAL, papelDe, normalizar, proibida, marcaComercial, comercialDe, comComercial } from './_permissoes.js';
import { CAMINHO as METAS } from './_metas.js';
import { registrar } from './_registro.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste

const foneDe = function (v) { return String(v || '').replace(/[^\d()+\- ]/g, '').slice(0, 20); };

/** O usuário para a lista: o público e a situação do acesso. */
function naLista(u) {
  const agora = Date.now();
  return Object.assign(publico(u), {
    ativo: !!u.ativo,
    permissoesSalvas: normalizar(u.permissoes),
    comercial: comercialDe(u),
    temSenha: !!u.senha_hash,
    linkAte: u.convite_expira && Date.parse(u.convite_expira) > agora ? u.convite_expira : null,
    bloqueado: !!(u.bloqueado_ate && Date.parse(u.bloqueado_ate) > agora),
    ultimoAcesso: u.ultimo_acesso || null,
    criadoEm: u.criado_em || null,
    criadoPor: u.criado_por || ''
  });
}
/** Quem a gestão pôs no time pelo painel antes de existir a escolha aqui: aparece com o grupo de lá. */
async function doPainel(lista) {
  if (!lista.some(function (u) { return !marcaComercial(u) && !comercialDe(u); })) return {};
  try {
    const f = await lerJson(METAS), o = {};
    ((f && f.dados.pessoas) || []).forEach(function (p) { if (p.email && p.situacao !== 'fora') o[p.email] = p.grupo; });
    return o;
  } catch (e) { console.error(e); return {}; }   // sem o painel, a lista de usuários abre do mesmo jeito
}
const NOME_COMERCIAL = { interno: 'interno', externo: 'externo', '': 'não é comercial', nao: 'não é comercial' };
const nomePapel = function (id) { const p = papelDe(id); return p ? p.nome : id; };

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, 20000);
  if (corpo instanceof Response) return corpo;
  const eu = await exigir(request, corpo, 'usuarios');
  if (eu instanceof Response) return eu;
  const souAdmin = eu.papel === 'admin';
  const anotar = function (txt) { registro.depois(registro.registrar(request, { nome: eu.nome, email: eu.email }, 'usuarios', txt)); };

  try {
    if (corpo.acao === 'listar') {
      const lista = await banco.listar(), painel = await doPainel(lista);
      return resposta(200, { usuarios: lista.map(function (u) { const x = naLista(u); if (!x.comercial && !marcaComercial(u)) x.comercial = painel[u.email] || ''; return x; }), catalogo: { grupos: GRUPOS, papeis: PAPEIS, diasLink: DIAS_CONVITE }, eu: eu.id });
    }

    if (corpo.acao === 'salvar') {
      const d = corpo.usuario || {};
      const email = emailDe(d.email), nome = nomeDe(d.nome);
      if (!/[A-Za-zÀ-ÿ]{2}/.test(nome)) return resposta(400, { erro: 'Preencha o nome (com letras).' });
      if (!email) return resposta(400, { erro: 'Preencha um e-mail válido.' });
      const papel = papelDe(d.papel) ? d.papel : 'personalizado';
      // Consultor externo não usa o Distribuidor, e consultor e SDR não abrem o Painel de gestão: nem marcando a caixa
      const permissoes = papel === 'admin' ? [] : normalizar(d.permissoes).filter(function (p) { return !proibida(papel, p); });
      const ativo = d.ativo !== false, comercial = COMERCIAL.indexOf(d.comercial) === -1 ? '' : d.comercial;   // sem dizer, fica como estava
      const darAdmin = papel === 'admin' || permissoes.indexOf('usuarios') !== -1;

      if (!d.id) {
        if (darAdmin && !souAdmin) return resposta(403, { erro: 'Só um administrador pode criar outro administrador ou dar a permissão de usuários.' });
        const convite = novoConvite();
        const novo = await banco.criar(Object.assign({
          email: email, nome: nome, fone: foneDe(d.fone), papel: papel, permissoes: comComercial(permissoes, comercial), ativo: ativo, criado_por: eu.nome
        }, convite.campos));
        anotar('Criou o usuário ' + nome + ' (' + email + '), ' + nomePapel(papel));
        return resposta(200, { usuario: naLista(novo), codigo: convite.codigo });
      }

      const antes = await banco.porId(d.id);
      if (!antes) return resposta(404, { erro: 'Usuário não encontrado.' });
      const eraAdmin = antes.papel === 'admin' || normalizar(antes.permissoes).indexOf('usuarios') !== -1;
      if ((eraAdmin || darAdmin) && !souAdmin) return resposta(403, { erro: 'Só um administrador pode alterar um administrador ou a permissão de usuários.' });
      const mudouAcesso = antes.papel !== papel || JSON.stringify(normalizar(antes.permissoes)) !== JSON.stringify(permissoes) || !!antes.ativo !== ativo;
      if (antes.id === eu.id && mudouAcesso) return resposta(400, { erro: 'Você não pode mudar o seu próprio papel, permissões ou acesso. Peça a outro administrador.' });
      if (antes.papel === 'admin' && antes.ativo && (papel !== 'admin' || !ativo) && await banco.contarAdmins() <= 1) {
        return resposta(400, { erro: 'Este é o único administrador ativo. Crie outro antes de tirar o acesso dele.' });
      }
      const campos = { email: email, nome: nome, fone: foneDe(d.fone), papel: papel, permissoes: comComercial(permissoes, comercial || marcaComercial(antes)), ativo: ativo };
      if (!ativo && antes.ativo) campos.sessao_versao = (Number(antes.sessao_versao) || 1) + 1;   // desativado sai na hora de todos os aparelhos
      const novo = await banco.mudar(antes.id, campos);
      esquecer(antes.id);
      const o = [];
      if (antes.email !== email) o.push('e-mail de ' + antes.email + ' para ' + email);
      if (antes.nome !== nome) o.push('nome de ' + antes.nome + ' para ' + nome);
      if (antes.papel !== papel) o.push('papel de ' + nomePapel(antes.papel) + ' para ' + nomePapel(papel));
      else if (JSON.stringify(normalizar(antes.permissoes)) !== JSON.stringify(permissoes)) o.push('permissões');
      if (comercialDe(antes) !== comercialDe(campos)) o.push('comercial: ' + NOME_COMERCIAL[comercialDe(campos)]);
      if (!!antes.ativo !== ativo) o.push(ativo ? 'reativou' : 'desativou');
      if (o.length) anotar('Alterou o usuário ' + nome + ': ' + o.join(', '));
      return resposta(200, { usuario: naLista(novo) });
    }

    if (corpo.acao === 'link' || corpo.acao === 'excluir' || corpo.acao === 'comercial') {
      const alvo = await banco.porId(corpo.id);
      if (!alvo) return resposta(404, { erro: 'Usuário não encontrado.' });
      const ehAdmin = alvo.papel === 'admin' || normalizar(alvo.permissoes).indexOf('usuarios') !== -1;
      if (ehAdmin && !souAdmin && alvo.id !== eu.id) return resposta(403, { erro: 'Só um administrador pode mexer no acesso de um administrador.' });
      if (corpo.acao === 'comercial') {
        if (COMERCIAL.indexOf(corpo.comercial) === -1) return resposta(400, { erro: 'Escolha interno, externo ou não é comercial.' });
        const novo = await banco.mudar(alvo.id, { permissoes: comComercial(alvo.permissoes, corpo.comercial) });
        esquecer(alvo.id);
        if (marcaComercial(alvo) !== corpo.comercial) anotar('Alterou o usuário ' + alvo.nome + ': comercial: ' + NOME_COMERCIAL[corpo.comercial]);
        return resposta(200, { usuario: naLista(novo) });
      }
      if (corpo.acao === 'link') {
        const convite = novoConvite();
        const novo = await banco.mudar(alvo.id, Object.assign({ falhas: 0, bloqueado_ate: null }, convite.campos));
        anotar('Gerou um link de acesso para ' + alvo.nome);
        return resposta(200, { usuario: naLista(novo), codigo: convite.codigo });
      }
      if (alvo.id === eu.id) return resposta(400, { erro: 'Você não pode excluir o seu próprio usuário.' });
      if (alvo.papel === 'admin' && alvo.ativo && await banco.contarAdmins() <= 1) return resposta(400, { erro: 'Este é o único administrador ativo.' });
      await banco.apagar(alvo.id);
      esquecer(alvo.id);
      anotar('Excluiu o usuário ' + alvo.nome + ' (' + alvo.email + ')');
      return resposta(200, { ok: true });
    }

    return resposta(400, { erro: 'Ação inválida.' });
  } catch (e) {
    if (e instanceof Duplicado) return resposta(409, { erro: 'Já existe um usuário com esse e-mail.' });
    // Papel novo antes de atualizar a tabela no Supabase (supabase/consultor-interno-externo.sql)
    if (/usuarios_papel_check/.test(String(e && e.message))) return resposta(400, { erro: 'O banco ainda não conhece esse papel. Rode supabase/consultor-interno-externo.sql no SQL Editor do Supabase e tente de novo.' });
    console.error(e);
    return resposta(502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}
