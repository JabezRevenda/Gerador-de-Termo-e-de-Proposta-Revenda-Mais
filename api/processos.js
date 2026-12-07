// Conteúdo do Processos Comerciais (processos.html) no Vercel Blob, o mesmo para todo o time:
// o que se edita (textos, estrutura, trilha, direcionamentos, materiais, prints) e o que é de cada
// pessoa (progresso da trilha e resultados dos simulados, com o e-mail do perfil na chave).
//   processos/conteudo.json         { itens: { chave: texto }, arquivos: { chave: versão } }
//   processos/arquivos/<chave>.json  { valor: "data:image/jpeg;base64,..." }   prints e arquivos grandes
// A página lê tudo com { acao: 'ler' } e grava uma chave por vez com { acao: 'salvar', chave, valor }.
import { waitUntil } from '@vercel/functions';
import { blob, resposta, deOutroSite, lerCorpo, lerJson, gravarJson, conflito, slug } from './_comum.js';
import { registrar, quemDe } from './_registro.js';
import { exigir, pode } from './_sessao.js';

export const registro = { depois: waitUntil, registrar: registrar };   // trocado no teste

/** A chave editada, em palavras, para o registro de acessos ('' = não registra: progresso de cada um). */
function oQueMudou(chave, valor) {
  if (/^(vistos|simulados):/.test(chave)) return '';
  if (/^res:/.test(chave)) return valor ? 'Concluiu um simulado' : 'Removeu um resultado de simulado';
  const nomes = { 'cfg:struct': 'a estrutura de módulos e tópicos', 'cfg:onb': 'a trilha do novato', 'cfg:dir': 'os direcionamentos', 'cfg:lib': 'os materiais',
    'cfg:res': 'o painel de resultados', 'cfg:resp': 'o responsável pelos resultados', 'cfg:nov': 'a versão do novato', 'cfg:nav': 'o menu e as páginas', 'cfg:tbl': 'a tabela da política',
    'cfg:sim': 'os simulados (perguntas e respostas)', 'cfg:onbq': 'os testes da trilha do novato' };
  if (nomes[chave]) return 'Alterou ' + nomes[chave];
  if (/^cfg:abas:/.test(chave)) return 'Alterou as abas de ' + chave.slice(9);
  if (/^img:/.test(chave)) return valor ? 'Colocou uma imagem num texto' : 'Removeu uma imagem de um texto';
  if (/^txt:/.test(chave)) return 'Editou o texto ' + chave.slice(4);
  if (/^hide:/.test(chave)) return 'Mostrou/ocultou ' + chave.slice(5);
  if (/^file:/.test(chave)) return valor ? 'Anexou um arquivo nos materiais' : 'Removeu um arquivo dos materiais';
  return valor ? 'Colocou um print (' + chave + ')' : 'Removeu um print (' + chave + ')';
}

export { blob };   // trocado por um falso no teste (testes/processos.test.js)

/** Quem pode gravar a chave: o progresso e os simulados de cada um são da própria pessoa (a chave tem o
 *  e-mail dela) e um resultado novo de simulado qualquer um registra; o resto é conteúdo do time. */
export function semPermissao(eu, chave, valor) {
  if (pode(eu, 'processos.editar')) return '';
  const m = chave.match(/^(vistos|simulados):(.+)$/);
  if (m) return m[2] === slug(eu.email) ? '' : 'Esse progresso é de outra pessoa.';
  if (/^res:/.test(chave) && valor) return '';
  return 'Você pode ver o Processos, mas não editar. Fale com o administrador.';
}

const CONTEUDO = 'processos/conteudo.json';
const LIMITE = 4400000;      // a Vercel aceita até 4,5 MB por pedido
const GRANDE = 50000;        // acima disso, "data:..." vira arquivo à parte (a leitura do conteúdo continua leve)
const caminhoArquivo = function (chave) { return 'processos/arquivos/' + slug(chave).slice(0, 150) + '.json'; };

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, LIMITE);
  if (corpo instanceof Response) return corpo;
  // Ler e guardar o próprio progresso: permissão "processos". Mudar o conteúdo do time: "processos.editar".
  const eu = await exigir(request, corpo, 'processos');
  if (eu instanceof Response) return eu;
  try {
    if (corpo.acao === 'ler') {
      const c = (await lerJson(CONTEUDO)) || { dados: { itens: {}, arquivos: {} } };
      const itens = Object.assign({}, c.dados.itens);
      Object.keys(c.dados.arquivos || {}).forEach(function (k) {
        itens[k] = '/api/processos?arquivo=' + encodeURIComponent(k) + '&v=' + c.dados.arquivos[k];
      });
      return resposta(200, { itens: itens });
    }
    if (corpo.acao !== 'salvar') return resposta(400, { erro: 'Ação inválida.' });
    const chave = typeof corpo.chave === 'string' ? corpo.chave : '';
    const valor = typeof corpo.valor === 'string' ? corpo.valor : null;
    if (!chave || chave.length > 200 || valor === null) return resposta(400, { erro: 'Pedido inválido.' });
    const recusa = semPermissao(eu, chave, valor);
    if (recusa) return resposta(403, { erro: recusa });
    const arquivo = valor.length > GRANDE && valor.startsWith('data:');
    if (arquivo) await gravarJson(caminhoArquivo(chave), { valor: valor }, { sobrescrever: true });

    // Várias pessoas editando ao mesmo tempo: relê e tenta de novo, sem perder a chave de ninguém
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      const c = await lerJson(CONTEUDO);
      const d = c ? c.dados : { itens: {}, arquivos: {} };
      d.itens = d.itens || {};
      d.arquivos = d.arquivos || {};
      const tinhaArquivo = !!d.arquivos[chave];
      if (arquivo) { d.arquivos[chave] = Date.now(); delete d.itens[chave]; }
      else { d.itens[chave] = valor; delete d.arquivos[chave]; }
      try {
        await gravarJson(CONTEUDO, d, { etag: c && c.etag });
      } catch (e) {
        if (conflito(e) || !c) continue;
        throw e;
      }
      if (tinhaArquivo && !arquivo) await blob.del(caminhoArquivo(chave)).catch(console.error);
      const mudou = oQueMudou(chave, valor);
      if (mudou) registro.depois(registro.registrar(request, quemDe(corpo), 'processos', mudou));
      return resposta(200, { ok: true, valor: arquivo ? '/api/processos?arquivo=' + encodeURIComponent(chave) + '&v=' + d.arquivos[chave] : valor });
    }
    return resposta(409, { erro: 'Muita gente salvando ao mesmo tempo. Tente de novo.' });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui salvar agora. Tente de novo.' });
  }
}

// Print ou arquivo guardado à parte: /api/processos?arquivo=<chave>
export async function GET(request) {
  const eu = await exigir(request, null, 'processos');
  if (eu instanceof Response) return new Response(eu.status === 401 ? 'Entre no hub de novo.' : 'Sem permissão.', { status: eu.status });
  const chave = new URL(request.url).searchParams.get('arquivo') || '';
  try {
    const a = chave && await lerJson(caminhoArquivo(chave));
    const m = a && String(a.dados.valor).match(/^data:([^;,]+)?(;base64)?,(.*)$/s);
    if (!m) return new Response('Não encontrado.', { status: 404 });
    const bytes = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    return new Response(bytes, { headers: { 'Content-Type': m[1] || 'application/octet-stream', 'Cache-Control': 'private, max-age=31536000, immutable' } });
  } catch (e) {
    console.error(e);
    return new Response('Erro ao ler o arquivo.', { status: 502 });
  }
}
