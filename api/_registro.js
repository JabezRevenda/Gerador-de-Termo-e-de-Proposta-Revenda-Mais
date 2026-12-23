// Registro de acessos e alterações (a página /acessos mostra). Um arquivo por dia, no fuso de São Paulo:
//   logs/<AAAA-MM-DD>.json   [{ quando, nome, email, ferramenta, acao, ip, aparelho }, ...]
// Quem é a pessoa vem da sessão: exigir() (api/_sessao.js) põe o usuário logado em corpo._quem.
// Nunca derruba a ação: se não der para registrar, só fica no log da Vercel.
import { lerJson, gravarJson, conflito, nomeDe, emailDe } from './_comum.js';
import { proximo } from './_push.js';

export function diaDe(d) { return new Date(d || Date.now()).toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); }
export const caminhoDia = function (dia) { return 'logs/' + dia + '.json'; };

/** Navegador e sistema, em poucas palavras, a partir do user-agent. */
export function aparelho(ua) {
  const u = String(ua || '');
  const nav = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'Outro navegador';
  const so = /iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : '';
  return nav + (so ? ' · ' + so : '');
}

/** Quem está fazendo o pedido: o usuário logado (corpo._quem, posto por exigir), ou nome/e-mail do próprio corpo. */
export function quemDe(corpo) {
  const q = (corpo && corpo._quem) || {};
  return { nome: nomeDe(q.nome) || nomeDe(corpo && corpo.nome) || nomeDe(corpo && corpo.quem), email: emailDe(q.email) || emailDe(corpo && corpo.email) };
}

/** Acrescenta eventos ao arquivo do dia. acoes: texto ou lista de textos. */
export async function registrar(request, quem, ferramenta, acoes) {
  const lista = [].concat(acoes || []).filter(Boolean);
  if (!lista.length) return;
  const agora = new Date().toISOString();
  const h = request ? request.headers : new Headers();
  const base = {
    quando: agora, nome: quem.nome || '', email: quem.email || '', ferramenta: ferramenta,
    ip: String(h.get('x-real-ip') || h.get('x-forwarded-for') || '').split(',')[0].trim().slice(0, 45),
    aparelho: aparelho(h.get('user-agent'))
  };
  const caminho = caminhoDia(diaDe());
  try {
    for (let tentativa = 0; tentativa < 6; tentativa++) {   // várias pessoas ao mesmo tempo: relê e tenta de novo
      const atual = await lerJson(caminho);
      const eventos = (atual ? atual.dados : []).concat(lista.map(function (a) { return Object.assign({ acao: String(a).slice(0, 300) }, base); }));
      try { await gravarJson(caminho, eventos, { etag: atual && atual.etag }); return; }
      catch (e) { if (!conflito(e) && atual) throw e; }
    }
    console.error('registro: conflitos demais', ferramenta, lista);
  } catch (e) { console.error('registro não gravado', e); }
}

/* ---------- O que mudou no Distribuidor, em frases ---------- */
const ORIGEM = { rede: 'Rede Web', mkt: 'Lead Marketing', fila: 'fila de reuniões', pulo: 'pulo' };
function porId(lista) { const m = new Map(); (lista || []).forEach(function (x) { if (x && x.id) m.set(x.id, x); }); return m; }

export function mudancasDistribuidor(antes, depois) {
  if (!antes) return ['Criou os dados do Distribuidor'];
  const ev = [];
  const hA = porId(antes.historico), hD = porId(depois.historico);
  let andouFila = false;
  depois.historico.forEach(function (x) {
    if (hA.has(x.id)) return;
    if (x.origem === 'fila' || x.origem === 'pulo') andouFila = true;
    ev.push(x.origem === 'pulo'
      ? 'Pulou ' + x.consultor + ' na fila' + (x.obs ? ' (motivo: ' + x.obs + ')' : '')
      : 'Distribuiu o lead ' + ((x.lead && x.lead.nome) || '—') + (x.idLead ? ' (ID ' + x.idLead + ')' : '') + ' para ' + x.consultor + ' pela ' + (ORIGEM[x.origem] || x.origem));
  });
  hA.forEach(function (x, id) { if (!hD.has(id)) ev.push('Excluiu do histórico: ' + ((x.lead && x.lead.nome) || '—') + ' (' + x.consultor + ')'); });
  const REUNIAO = { '': 'pendente', Sim: 'teve reunião', 'Não': 'no-show', 'Negociação direta': 'negociação direta' };
  // Campos que mudam sozinhos no dia a dia (Kanban, ficha): uma frase para cada; o resto vira "Editou"
  const DIA_A_DIA = ['status', 'realizada', 'cadenciaSdr', 'cadMsgs', 'motivoNao', 'movimentos', 'atualizadoEm', 'atualizadoPor'];
  hD.forEach(function (x, id) {
    const a = hA.get(id);
    if (!a || JSON.stringify(a) === JSON.stringify(x)) return;
    const lead = ((x.lead && x.lead.nome) || '—') + (x.idLead ? ' (ID ' + x.idLead + ')' : '');
    if ((a.status || '') !== (x.status || '')) ev.push('Mudou o status de ' + lead + ': ' + (a.status || 'sem status') + ' → ' + (x.status || 'sem status'));
    if ((a.realizada || '') !== (x.realizada || '')) ev.push('Marcou a reunião de ' + lead + ': ' + (REUNIAO[x.realizada || ''] || x.realizada) + (a.realizada ? ' (era ' + (REUNIAO[a.realizada] || a.realizada) + ')' : ''));
    if ((a.cadenciaSdr || '') !== (x.cadenciaSdr || '')) ev.push(x.cadenciaSdr ? 'Colocou ' + lead + ' na cadência do SDR: ' + x.cadenciaSdr : 'Tirou ' + lead + ' da cadência do SDR');
    if (x.cadenciaSdr && (a.motivoNao || '') !== (x.motivoNao || '')) ev.push(x.motivoNao ? 'Marcou o motivo de não avanço de ' + lead + ': ' + x.motivoNao : 'Tirou o motivo de não avanço de ' + lead);
    // Mensagens da cadência: cada check de enviada e de resposta
    const porMsg = function (l) { return new Map((l || []).map(function (m) { return [m.c + '|' + m.id, m]; })); };
    const mA = porMsg(a.cadMsgs), mD = porMsg(x.cadMsgs);
    mD.forEach(function (m, k) {
      const antiga = mA.get(k), nome = '"' + m.t + '" (' + m.c + ')';
      if (!antiga) ev.push('Marcou como enviada para ' + lead + ' a mensagem ' + nome);
      if (!!(antiga && antiga.r) !== !!m.r) ev.push(m.r ? 'Marcou que ' + lead + ' respondeu à mensagem ' + nome : 'Desfez a resposta de ' + lead + ' à mensagem ' + nome);
    });
    mA.forEach(function (m, k) { if (!mD.has(k)) ev.push('Desmarcou o envio para ' + lead + ' da mensagem "' + m.t + '" (' + m.c + ')'); });
    const outros = Object.keys(Object.assign({}, a, x)).filter(function (k) { return DIA_A_DIA.indexOf(k) === -1 && JSON.stringify(a[k]) !== JSON.stringify(x[k]); });
    if (outros.length) {
      ev.push('Editou a distribuição de ' + lead +
        (a.consultor !== x.consultor ? ': consultor de ' + a.consultor + ' para ' + x.consultor : '') +
        (a.origem !== x.origem ? (a.consultor !== x.consultor ? ',' : ':') + ' origem de ' + (ORIGEM[a.origem] || a.origem) + ' para ' + (ORIGEM[x.origem] || x.origem) : ''));
    }
  });
  if (antes.historico.length && !depois.historico.length) ev.push('Apagou todo o histórico');
  // A fila é lida do histórico: se o próximo mudou sem distribuir nem pular, alguém editou ou excluiu um lead
  // (a mesma lista de consultores dos dois lados, para pausar ou reativar não entrar aqui: isso tem frase própria)
  if (!andouFila) {
    const pA = proximo(Object.assign({}, depois, { historico: antes.historico })), pD = proximo(depois);
    if (pA !== pD) ev.push('Mudou a fila pelo histórico: o próximo era ' + (pA || '—') + ', agora é ' + (pD || '—'));
  }
  // Consultores do rodízio e SDRs: entrou, saiu, pausou, voltou, mudou de nome ou de ordem
  [['consultores', 'consultor do rodízio'], ['sdrs', 'SDR']].forEach(function (par) {
    const A = porId(antes[par[0]]), D = porId(depois[par[0]]);
    D.forEach(function (c, id) {
      const a = A.get(id);
      if (!a) ev.push('Cadastrou o ' + par[1] + ' ' + c.nome);
      else {
        if (a.nome !== c.nome) ev.push('Renomeou o ' + par[1] + ' ' + a.nome + ' para ' + c.nome);
        if (a.ativo !== c.ativo) ev.push((c.ativo ? 'Reativou' : 'Pausou') + ' o ' + par[1] + ' ' + c.nome);
        if (JSON.stringify(a.empate || null) !== JSON.stringify(c.empate || null)) {
          ev.push(c.empate && c.empate.n ? 'Ajustou a fila de ' + c.nome + ' para o mesmo número de quem tem menos: conta ' + c.empate.n + (c.empate.n === 1 ? ' lead' : ' leads') + ' a mais no mês' : 'Tirou o ajuste da fila de ' + c.nome);
        }
      }
    });
    A.forEach(function (a, id) { if (!D.has(id)) ev.push('Removeu o ' + par[1] + ' ' + a.nome); });
  });
  const ordem = function (l) { return (l || []).map(function (c) { return c.id; }).filter(function (id) { return porId(antes.consultores).has(id) && porId(depois.consultores).has(id); }).join(','); };
  if (ordem(antes.consultores) !== ordem(depois.consultores)) ev.push('Mudou a ordem do rodízio: ' + depois.consultores.map(function (c) { return c.nome; }).join(', '));
  // Consultores externos (Gestão): o lead passado para eles não tem reunião
  const ext = function (e) { return (e.externos || []).slice().sort(); };
  const eA = ext(antes), eD = ext(depois);
  eD.forEach(function (n) { if (eA.indexOf(n) === -1) ev.push('Marcou ' + n + ' como consultor externo'); });
  eA.forEach(function (n) { if (eD.indexOf(n) === -1) ev.push('Tirou ' + n + ' dos consultores externos'); });
  // Canais e status novos (Bases → Canais e status)
  [['canaisNovos', 'o canal'], ['statusNovos', 'o status']].forEach(function (par) {
    const A = porId(antes[par[0]]), D = porId(depois[par[0]]);
    D.forEach(function (c, id) {
      const a = A.get(id);
      if (!a) ev.push('Cadastrou ' + par[1] + ' ' + c.nome);
      else {
        if (a.nome !== c.nome) ev.push('Renomeou ' + par[1] + ' ' + a.nome + ' para ' + c.nome);
        if ((a.cor || '') !== (c.cor || '')) ev.push('Mudou a cor d' + par[1] + ' ' + c.nome);
      }
    });
    A.forEach(function (a, id) { if (!D.has(id)) ev.push('Tirou ' + par[1] + ' ' + a.nome + ' da lista'); });
  });
  const ordemSt = function (e, outro) { return (e.ordemStatus || []).filter(function (k) { return (outro.ordemStatus || []).indexOf(k) !== -1; }).join(','); };
  if (depois.ordemStatus && (!antes.ordemStatus || ordemSt(antes, depois) !== ordemSt(depois, antes))) ev.push('Mudou a ordem dos status: ' + depois.ordemStatus.join(', '));
  [['redes', 'Rede Web'], ['marketing', 'Lead Marketing']].forEach(function (par) {
    if (JSON.stringify(antes[par[0]]) !== JSON.stringify(depois[par[0]])) {
      ev.push('Alterou a base ' + par[1] + ' (' + (antes[par[0]] || []).length + ' → ' + (depois[par[0]] || []).length + ' registros)');
    }
  });
  return ev;
}
