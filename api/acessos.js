// Registro de acessos (página /acessos): grava a abertura de cada ferramenta e lista os eventos dos dias pedidos.
// As alterações em si são registradas pelas próprias funções (api/_registro.js).
import { resposta, deOutroSite, lerCorpo, lerJson } from './_comum.js';
import { registrar, quemDe, diaDe, caminhoDia } from './_registro.js';
import { exigir } from './_sessao.js';

const FERRAMENTAS = { entrada: 'Entrada', hub: 'Hub Comercial', processos: 'Processos Comerciais', distribuidor: 'Distribuidor de Leads', calculadora: 'Calculadora', gestao: 'Painel de gestão', custos: 'Custos', acessos: 'Acessos', usuarios: 'Usuários' };
// Só aparecem no registro (não são páginas que se abrem)
const OUTROS = { login: 'Login' };

export async function POST(request) {
  const recusa = deOutroSite(request);
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, 5000);
  if (corpo instanceof Response) return corpo;

  // Abrir uma ferramenta: basta estar logado. Ver o registro: permissão "acessos".
  const eu = await exigir(request, corpo, ...(corpo.acao === 'listar' ? ['acessos'] : []));
  if (eu instanceof Response) return eu;

  if (corpo.acao === 'registrar') {
    const f = FERRAMENTAS[corpo.ferramenta] ? corpo.ferramenta : null;
    if (!f) return resposta(400, { erro: 'Ferramenta inválida.' });
    await registrar(request, quemDe(corpo), f, 'Abriu ' + FERRAMENTAS[f]);
    return resposta(200, { ok: true });
  }

  if (corpo.acao === 'listar') {
    const ate = /^\d{4}-\d{2}-\d{2}$/.test(corpo.ate || '') ? corpo.ate : diaDe();
    const de = /^\d{4}-\d{2}-\d{2}$/.test(corpo.de || '') ? corpo.de : ate;
    const dias = [];
    for (let d = new Date(ate + 'T12:00:00Z'); diaDe(d) >= de && dias.length < 62; d = new Date(d.getTime() - 864e5)) dias.push(diaDe(d));
    try {
      const arquivos = await Promise.all(dias.map(function (d) { return lerJson(caminhoDia(d)).catch(function () { return null; }); }));
      const eventos = [].concat.apply([], arquivos.map(function (a) { return a ? a.dados : []; }));
      eventos.sort(function (a, b) { return b.quando.localeCompare(a.quando); });
      return resposta(200, { eventos: eventos, ferramentas: Object.assign({}, FERRAMENTAS, OUTROS) });
    } catch (e) {
      console.error(e);
      return resposta(502, { erro: 'Não consegui ler o registro agora.' });
    }
  }
  return resposta(400, { erro: 'Ação inválida.' });
}
