// Guarda o controle de cada vendedor (renovações, calculadora e histórico de reuniões) no Vercel Blob,
// um arquivo .json por pessoa, privado. A pessoa é o e-mail do perfil do hub: sem PIN, sem senha.
// O Blob store precisa estar conectado ao projeto na Vercel (Storage → Blob, acesso Private).
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, emailDe, nomeDe, slug, mesmaVersao, lerJson, gravarJson, conflito, listar } from './_comum.js';
import { registrar } from './_registro.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste

export { blob, mesmaVersao };   // os testes trocam o Blob por um falso (testes/controle.test.js)

const LIMITE = 2000000;   // caracteres por vendedor: renovações, calculadora e até 100 reuniões com feedback

export function caminhoDo(email) {
  return 'controle/' + slug(email) + '.json';
}

// Quem entrava com nome + PIN tinha o arquivo pelo nome. No primeiro acesso pelo e-mail, os dados
// dele vêm para o arquivo novo (só se o e-mail já estava guardado lá) e o antigo é apagado.
async function trazerAntigo(email, caminho) {
  for (const c of await listar('controle/')) {
    if (c === caminho) continue;
    const a = await lerJson(c).catch(function () { return null; });
    if (!a || String(a.dados.email || '').toLowerCase() !== email) continue;
    await gravarJson(caminho, { nome: a.dados.nome, email: email, dados: a.dados.dados || { meses: {} } });
    await blob.del(c).catch(function (e) { console.error(e); });
    return true;
  }
  return false;
}

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;

  // ponytail: o e-mail é a chave e ninguém prova que é dono dele. Serve para dados internos do time;
  // se precisar de mais, trocar por login de verdade (ex.: entrar com a conta Microsoft da empresa).
  const email = emailDe(corpo.email);
  if (!email) return resposta(400, { erro: 'Coloque seu e-mail no perfil do hub.' });
  const nome = nomeDe(corpo.nome);
  const caminho = caminhoDo(email);

  let atual;
  try {
    atual = await lerJson(caminho);
    if (!atual && corpo.acao === 'ler' && await trazerAntigo(email, caminho)) atual = await lerJson(caminho);
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui ler os dados agora. Tente de novo.' });
  }

  if (corpo.acao === 'ler') {
    if (atual) return resposta(200, { dados: atual.dados.dados || { meses: {} }, etag: atual.etag, nome: atual.dados.nome || nome });
    // Primeiro acesso já cria o arquivo: as reuniões do Teams têm onde cair
    try {
      const r = await gravarJson(caminho, { nome: nome, email: email, dados: { meses: {} } });
      return resposta(200, { dados: { meses: {} }, etag: r.etag, nome: nome });
    } catch (e) {   // outro aparelho criou ao mesmo tempo
      const outro = await lerJson(caminho).catch(function () { return null; });
      return resposta(200, { dados: outro ? outro.dados.dados : { meses: {} }, etag: outro ? outro.etag : null, nome: nome });
    }
  }

  if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
  if (!corpo.dados || typeof corpo.dados !== 'object' || Array.isArray(corpo.dados)) return resposta(400, { erro: 'Dados inválidos.' });
  // Salvar em cima de uma versão antiga apagaria o que foi feito em outro aparelho
  if (!mesmaVersao(atual ? atual.etag : null, corpo.etag)) {
    return resposta(409, { erro: 'Os dados mudaram em outro aparelho.' });
  }
  try {
    const r = await gravarJson(caminho, { nome: nome || (atual && atual.dados.nome) || '', email: email, dados: corpo.dados }, { etag: atual && atual.etag });
    registro.depois(registro.registrar(request, { nome: nome, email: email }, 'hub', 'Salvou o Controle do mês'));
    return resposta(200, { etag: r.etag });
  } catch (e) {
    if (conflito(e) || !atual) return resposta(409, { erro: 'Os dados mudaram em outro aparelho.' });
    console.error(e);
    return resposta(502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}
