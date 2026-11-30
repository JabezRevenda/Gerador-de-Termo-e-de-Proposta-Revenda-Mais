// Painel de custos (custos.html): todos os pedidos à IA já registrados (api/_uso.js) e o dólar do dia.
// ponytail: aberto, sem login, por decisão do dono. Mostra nomes e valores, nada das reuniões.
import { listarUso, cotacaoDolar, PRECOS } from './_uso.js';

export async function POST(request) {
  const origem = request.headers.get('origin');
  if (origem) {
    let hostOrigem = '';
    try { hostOrigem = new URL(origem).host; } catch (e) { /* origem inválida */ }
    if (hostOrigem !== request.headers.get('host')) return Response.json({ erro: 'Origem não permitida.' }, { status: 403 });
  }
  try {
    const [uso, dolar] = await Promise.all([listarUso(), cotacaoDolar()]);
    return Response.json({ uso: uso, dolar: dolar, precos: PRECOS });
  } catch (e) {
    console.error(e);
    return Response.json({ erro: 'Não consegui ler os custos agora. Tente de novo.' }, { status: 502 });
  }
}
