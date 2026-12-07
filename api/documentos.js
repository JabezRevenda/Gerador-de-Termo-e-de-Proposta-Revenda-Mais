// Propostas e termos que cada vendedor gerou no hub, um arquivo por pessoa (documentos/<email>.json, de quem está logado).
// Guarda os dados do documento (não o PDF): com eles o hub monta o mesmo PDF de novo.
import { waitUntil } from '@vercel/functions';
import { resposta, deOutroSite, lerCorpo, nomeDe, slug, lerJson, gravarJson, conflito } from './_comum.js';
import { registrar, quemDe } from './_registro.js';
import { exigir } from './_sessao.js';
import { PERMISSOES_HUB } from './_permissoes.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste

const LIMITE = 300000;   // um documento por pedido
const MAXIMO = 500;      // por pessoa; passando disso, saem os mais antigos
export const TIPOS = { termo: 'Termo de Renovação', proposta: 'Proposta Comercial', propostaRenov: 'Proposta de Renovação', termoIa: 'Termo de Adesão IA' };

export const caminhoDo = function (email) { return 'documentos/' + slug(email) + '.json'; };
const resumo = function (x) { return { id: x.id, data: x.data, tipo: x.tipo, cliente: x.cliente, numero: x.numero }; };

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;
  const eu = await exigir(request, corpo, ...PERMISSOES_HUB);   // os documentos de quem está logado
  if (eu instanceof Response) return eu;
  const email = eu.email;
  const caminho = caminhoDo(email);

  try {
    if (corpo.acao === 'listar' || corpo.acao === 'ler') {
      const r = await lerJson(caminho);
      const docs = r ? r.dados.docs : [];
      if (corpo.acao === 'listar') return resposta(200, { docs: docs.map(resumo) });
      const doc = docs.find(function (x) { return x.id === corpo.id; });
      return doc ? resposta(200, { doc: doc }) : resposta(404, { erro: 'Documento não encontrado.' });
    }

    let mudar, descricao;
    if (corpo.acao === 'guardar') {
      const d = corpo.doc;
      if (!d || !TIPOS[d.tipo] || !d.dados || typeof d.dados !== 'object') return resposta(400, { erro: 'Dados inválidos.' });
      const item = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data: new Date().toISOString(), tipo: d.tipo,
        cliente: nomeDe(d.cliente) || 'Sem nome', numero: nomeDe(d.numero), dados: d.dados
      };
      mudar = function (docs) { return [item].concat(docs).slice(0, MAXIMO); };
      descricao = 'Gerou ' + TIPOS[d.tipo] + ': ' + item.cliente;
    } else if (corpo.acao === 'apagar') {
      mudar = function (docs) { return docs.filter(function (x) { return x.id !== corpo.id; }); };
      descricao = 'Apagou um documento do histórico';
    } else return resposta(400, { erro: 'Ação inválida.' });

    // Lê, muda e grava; se outro aparelho gravou no meio, repete
    for (let i = 0; i < 4; i++) {
      const r = await lerJson(caminho);
      const docs = mudar(r ? r.dados.docs : []);
      try {
        await gravarJson(caminho, { email: email, docs: docs }, r ? { etag: r.etag } : {});
        registro.depois(registro.registrar(request, quemDe(corpo), 'hub', descricao));
        return resposta(200, { docs: docs.map(resumo) });
      } catch (e) { if (!conflito(e) && r) throw e; }
    }
    return resposta(409, { erro: 'Muita gente salvando ao mesmo tempo. Tente de novo.' });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui acessar os documentos agora.' });
  }
}
