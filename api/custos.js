// Painel de custos (custos.html): todos os pedidos à IA já registrados (api/_uso.js) e o dólar do dia.
// Só com a permissão "custos". Mostra nomes e valores, nada das reuniões.
import { resposta, deOutroSite } from './_comum.js';
import { exigir } from './_sessao.js';
import { listarUso, cotacaoDolar, PRECOS } from './_uso.js';

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const eu = await exigir(request, null, 'custos');
  if (eu instanceof Response) return eu;
  try {
    const [uso, dolar] = await Promise.all([listarUso(), cotacaoDolar()]);
    return resposta(200, { uso: uso, dolar: dolar, precos: PRECOS });
  } catch (e) {
    console.error(e);
    return resposta(502, { erro: 'Não consegui ler os custos agora. Tente de novo.' });
  }
}
