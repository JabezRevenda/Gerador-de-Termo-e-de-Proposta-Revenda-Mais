// Guarda o controle de cada vendedor (renovações, calculadora e histórico de reuniões), um arquivo .json
// por pessoa (controle/<email>.json). A pessoa é quem está logado: o e-mail vem da sessão, nunca do pedido.
// A calculadora vem do Painel de gestão (ações "metas-...", em api/_metas.js): a que a pessoa digitava aqui (calc,
// em cada mês) só aparece nos meses de antes do painel.
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, slug, mesmaVersao, lerJson, gravarJson, conflito, listar } from './_comum.js';
import { registrar } from './_registro.js';
import { exigir } from './_sessao.js';
import { ehMetas, metas } from './_metas.js';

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

  if (ehMetas(corpo.acao)) {
    return metas(request, corpo, function (eu, textos) { registro.depois(registro.registrar(request, { nome: eu.nome, email: eu.email }, 'gestao', textos)); });
  }

  // O Controle é de quem está logado; o CRM também guarda nele as reuniões analisadas
  const eu = await exigir(request, corpo, 'hub.controle', 'hub.crm');
  if (eu instanceof Response) return eu;
  const email = eu.email, nome = eu.nome;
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
