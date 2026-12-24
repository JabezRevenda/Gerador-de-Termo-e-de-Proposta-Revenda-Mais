// Metas do time: a calculadora de cada comercial, que a gestão alimenta no Painel de gestão (/gestao) e cada um
// vê, sem mudar, no Controle do hub. Chamado pelo api/controle.js (não é uma função à parte: o plano da Vercel
// tem limite de 12 por site). Ações:
//   metas-ler      {}                 permissão gestao       tudo: time, meses, regras, nomes das planilhas
//   metas-gravar   { ... }            permissão gestao       uma ou várias mudanças de uma vez (ver gravar)
//   metas-conferir { planilhas }      permissão gestao       o que cada planilha traz de novo, sem gravar nada
//   metas-minhas   {}                 permissão hub.controle só a calculadora de quem está logado, só do mês atual, e a média do time dia a dia (comp)
//   metas-linhas   { mes, id? }       as lojas, reuniões e IAs do mês (outra pessoa ou outro mês: só com gestao)
//
//   gestao/metas.json   { pessoas: [{ id, nome, email, grupo, situacao }], regras, nomes: { 'nome na planilha': id | '' },
//                         meses: { 'AAAA-MM': { id: { meta, pesos, depois, real, base, aus } } },   depois: os pesos dos meses seguintes, quando os
//                         deste valem só neste mês (ex.: sem Reuniões em dezembro, com Reuniões em janeiro)
//                         planilhas: { 'AAAA-MM': { vendas|reunioes|ia: { arquivo, em, por, novas, linhas, ate, porNome } } } }
//                         porNome: { nome: [todas, sem repetir] }; na de IA, [todas, sem as canceladas no mesmo mês, sem nenhuma cancelada]
//   gestao/planilhas/<AAAA-MM>-<vendas|reunioes|ia>.json   { linhas: [{ c, l, r, d, x, fim? }] }   código, loja, responsável, dia, plano, nota
//                         ou situação; fim (só IA): o dia do cancelamento, ou 'sim' quando a planilha não diz o dia
import { resposta, lerJson, gravarJson, conflito, norm, nomeDe, emailDe, slug } from './_comum.js';
import { banco, exigir, pode, esquecer } from './_sessao.js';
import { marcaComercial, comercialDe, comComercial } from './_permissoes.js';
import { diaDe } from './_registro.js';

export const CAMINHO = 'gestao/metas.json';
// A versão da conta: igual à VERSAO do metas.js (o teste confere). Some 1 nos dois quando mudar o que a página lê daqui
// (regras, pesos...): a página aberta desde antes faria a conta errada, e em vez disso pede para recarregar.
export const VERSAO = 2;
export const caminhoLinhas = function (mes, tipo) { return 'gestao/planilhas/' + mes + '-' + tipo + '.json'; };

// As linhas da calculadora e o peso de cada uma (%), iguais a CTL_LINHAS em precos.js (o teste confere)
export const LINHAS = { novas: { nome: 'Lojas novas', peso: 50 }, ia: { nome: 'IA', peso: 10 }, renov: { nome: 'Renovações', peso: 20 }, reun: { nome: 'Reuniões', peso: 20 } };
const CHAVES = Object.keys(LINHAS);
// Qual linha cada planilha preenche; Renovações a gestão lança à mão (e IA, no mês que não tem planilha)
const DA_PLANILHA = { vendas: 'novas', reunioes: 'reun', ia: 'ia' };
const NOME_PLANILHA = { vendas: 'vendas', reunioes: 'reuniões', ia: 'IA' };
// verde/amarelo: faixas da cor; tetos: até quantos % cada linha conta (0 = sem limite); a soma do mês não tem limite;
// repetida: a mesma loja, no mesmo dia, com o mesmo comercial, conta cada linha da planilha ou uma vez só;
// iaCancelada: 'mes' = não conta a IA cancelada no mesmo mês da contratação (cancelada depois, continua contando no mês em
// que foi vendida); 'nunca' = cancelada não conta, seja quando for; 'sempre' = conta do mesmo jeito;
// feriados: dias sem expediente além dos feriados nacionais (que o metas.js já conhece)
export const REGRAS = { verde: 100, amarelo: 85, tetos: { novas: 0, ia: 0, renov: 150, reun: 150 }, repetida: 'todas', iaCancelada: 'mes', feriados: [] };
const SITUACOES = ['ativo', 'saiu', 'fora'];
const NOVO = 'novo:';                  // pessoa criada no mesmo pedido: 'novo:<qualquer coisa>' vira o id dela
const MAX_LINHAS = 5000;

const mesOk = function (m) { return /^20\d{2}-(0[1-9]|1[0-2])$/.test(m || ''); };
const nomeMes = function (m) { return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m.slice(5) - 1] + '/' + m.slice(0, 4); };
const obj = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
class Invalido extends Error {}

function completo(d) {
  const x = obj(d), regras = Object.assign({}, REGRAS, x.regras);
  regras.tetos = Object.assign({}, REGRAS.tetos, obj(regras.tetos));
  delete regras.teto; delete regras.tetoPor;   // como era antes: um limite só, para todas as linhas
  return { pessoas: Array.isArray(x.pessoas) ? x.pessoas : [], regras: regras, nomes: obj(x.nomes), meses: obj(x.meses), planilhas: obj(x.planilhas) };
}

/** Passa os meses e os nomes de uma pessoa para outra e tira a primeira. Campo a campo: o que a outra já tem vale mais, o
 *  que falta nela vem da primeira. */
function juntar(d, de, para) {
  Object.keys(d.meses).forEach(function (m) {
    const a = d.meses[m][de], b = d.meses[m][para];
    delete d.meses[m][de];
    if (!a) return;
    if (!b) { d.meses[m][para] = a; return; }
    if (!b.pesos && a.depois) b.depois = a.depois;
    ['meta', 'pesos'].forEach(function (t) { if (a[t]) b[t] = Object.assign({}, a[t], b[t]); });
    Object.keys(a.real || {}).forEach(function (k) {   // a correção à mão anda junto com a base dela
      if ((b.real || {})[k] !== undefined) return;
      b.real = Object.assign({}, b.real); b.real[k] = a.real[k];
      if ((a.base || {})[k] !== undefined) { b.base = Object.assign({}, b.base); b.base[k] = a.base[k]; }
    });
    if (b.aus === undefined && a.aus !== undefined) b.aus = a.aus;
  });
  Object.keys(d.nomes).forEach(function (n) { if (d.nomes[n] === de) d.nomes[n] = para; });
  d.pessoas = d.pessoas.filter(function (p) { return p.id !== de; });
}

/** O time do painel: quem está gravado mais todo usuário ativo marcado como comercial em Usuários (interno ou externo).
 *  Nome e grupo de quem tem usuário vêm sempre de lá. */
export function comUsuarios(d, usuarios) {
  const porEmail = new Map(usuarios.map(function (u) { return [u.email, u]; }));
  usuarios.forEach(function (u) {
    if (!u.ativo || !comercialDe(u) || d.pessoas.some(function (p) { return p.email === u.email; })) return;
    // Só pelo e-mail: cada um muda o próprio nome no perfil, então ligar pelo nome deixaria ver a calculadora de outro.
    // Pessoa sem login com o nome de um usuário novo: a gestão liga as duas em Time e regras
    d.pessoas.push({ id: idNovo(d, u.nome), nome: u.nome, email: u.email, grupo: comercialDe(u), situacao: 'ativo' });
  });
  d.pessoas.forEach(function (p) {
    const u = p.email ? porEmail.get(p.email) : null;
    if (u) { p.nome = u.nome || p.nome; p.grupo = comercialDe(u) || p.grupo; }
    // Login desativado ou excluído: fica nos meses que já tem, sai dos próximos
    p.semLogin = !u || !u.ativo;
    // Marcado como "não é comercial" em Usuários: fica nos meses que já tem, sai dos próximos
    if (u && marcaComercial(u) === 'nao') p.naoVende = true; else delete p.naoVende;
  });
  return d;
}
function idNovo(d, nome) {
  const base = slug(nome) || 'pessoa';
  let id = base;
  for (let i = 2; d.pessoas.some(function (p) { return p.id === id; }); i++) id = base + '-' + i;
  return id;
}

/** { e-mail: 'interno' | 'externo' } de quem a gestão pôs no time pelo painel (vale para quem não tem a marca em Usuários). */
export async function gruposDoPainel() {
  try {
    const f = await lerJson(CAMINHO), o = {};
    ((f && f.dados.pessoas) || []).forEach(function (p) { if (p.email && p.situacao !== 'fora') o[p.email] = p.grupo; });
    return o;
  } catch (e) { console.error(e); return {}; }   // sem o painel, quem chamou segue do mesmo jeito
}

/** Qual das contagens do porNome vale, pelas regras. */
const qual = function (tipo, regras) { return tipo === 'reunioes' ? (regras.repetida === 'uma' ? 1 : 0) : tipo === 'ia' ? { sempre: 0, mes: 1, nunca: 2 }[regras.iaCancelada] : 0; };
/** Quais contagens a linha de IA entra: [todas, sem as canceladas no mesmo mês, sem nenhuma cancelada]. */
const contaIA = function (l) { return [true, !l.fim || (l.fim !== 'sim' && l.fim.slice(0, 7) > l.d.slice(0, 7)), !l.fim]; };

/** Quantas lojas, reuniões e IAs as planilhas do mês dão para cada pessoa: { id: { novas, reun, ia } }. */
export function contagens(d, mes) {
  const saida = {}, pl = d.planilhas[mes] || {};
  Object.keys(DA_PLANILHA).forEach(function (tipo) {
    const porNome = (pl[tipo] || {}).porNome || {};
    Object.keys(porNome).forEach(function (nome) {
      const id = d.nomes[norm(nome)];
      if (!id) return;
      const n = porNome[nome][qual(tipo, d.regras)];
      saida[id] = saida[id] || {};
      saida[id][DA_PLANILHA[tipo]] = (saida[id][DA_PLANILHA[tipo]] || 0) + n;
    });
  });
  return saida;
}

/** Lojas novas, Reuniões ou IA que a gestão digitou: o que chegar depois na planilha soma por cima (base = o que a planilha
 *  tinha quando foi digitado). Digitado antes de existir planilha: vale o maior dos dois. */
const corrigido = function (digitado, base, lido) { return lido === undefined ? digitado : base === undefined ? Math.max(digitado, lido) : Math.max(0, digitado + lido - base); };

/** Os pesos da pessoa no mês: os do próprio mês ou, se ele não tem, os do último mês antes dele que tem (quem ficou sem um
 *  indicador continua sem ele nos meses seguintes, a não ser que tenha saído só naquele mês: aí vale o "depois" dele).
 *  Peso 0 = a pessoa não tem aquele indicador. */
function pesosDe(d, mes, id) {
  const m = Object.keys(d.meses).filter(function (x) { return x <= mes && (d.meses[x][id] || {}).pesos; }).sort().pop(), g = m ? d.meses[m][id] : {}, p = (m < mes && g.depois) || g.pesos || {}, o = {};
  CHAVES.forEach(function (k) { o[k] = p[k] === undefined ? LINHAS[k].peso : p[k]; });
  return o;
}

/** A calculadora de cada um no mês. real: o que vale (o ajuste da gestão, se houver, senão a planilha);
 *  lido: o que veio da planilha; ajuste: o que a gestão digitou, já com o que entrou depois. */
export function doMes(d, mes) {
  const lidos = contagens(d, mes), saida = {}, pl = d.planilhas[mes] || {};
  new Set(Object.keys(d.meses[mes] || {}).concat(Object.keys(lidos))).forEach(function (id) {
    const g = (d.meses[mes] || {})[id] || {}, ajuste = Object.assign({}, g.real), lido = Object.assign({}, lidos[id]);
    Object.keys(DA_PLANILHA).forEach(function (t) {
      const k = DA_PLANILHA[t];
      if (pl[t] && lido[k] === undefined) lido[k] = 0;
      if (ajuste[k] !== undefined) ajuste[k] = corrigido(ajuste[k], (g.base || {})[k], lido[k]);
    });
    const r = { meta: {}, pesos: pesosDe(d, mes, id), real: {}, lido: lido, ajuste: ajuste, aus: g.aus || 0 };
    if (g.pesos) r.proprio = true;   // pesos do próprio mês, e não os que vieram do anterior
    if (g.depois) r.depois = g.depois;
    CHAVES.forEach(function (k) {
      r.meta[k] = (g.meta || {})[k] || 0;
      r.real[k] = ajuste[k] !== undefined ? ajuste[k] : (lido[k] || 0);
    });
    saida[id] = r;
  });
  return saida;
}
const todosOsMeses = function (d) { return Array.from(new Set(Object.keys(d.meses).concat(Object.keys(d.planilhas)))).sort(); };
/** Até que dia vai cada planilha do mês: { novas: 'AAAA-MM-DD', reun: ... }. É por ele que se calcula o ritmo. */
function ateDe(d, mes) {
  const o = {}, pl = d.planilhas[mes] || {};
  Object.keys(DA_PLANILHA).forEach(function (t) { if (pl[t]) o[DA_PLANILHA[t]] = pl[t].ate; });
  return o;
}

/* ---------- A pessoa e a média do time, dia a dia ---------- */
export const MIN_TIME = 3;   // com menos gente que isso, a média mostraria o resultado de um colega
/** Feriados nacionais e dias úteis do mês: iguais aos do metas.js (o teste confere). */
function uteisDe(mes, extras) {
  const ano = +mes.slice(0, 4), a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30, l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
  const santa = new Date(Date.UTC(ano, Math.floor(x / 31) - 1, x % 31 + 1) - 2 * 864e5).toISOString().slice(0, 10);
  const fora = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map(function (y) { return ano + '-' + y; }).concat(santa, extras || []), o = [];
  for (let i = 1; i <= new Date(Date.UTC(ano, +mes.slice(5), 0)).getUTCDate(); i++) {
    const y = new Date(Date.UTC(ano, +mes.slice(5) - 1, i)), s = y.toISOString().slice(0, 10), w = y.getUTCDay();
    if (w && w < 6 && fora.indexOf(s) === -1) o.push(s);
  }
  return o;
}
/** O resultado do mês (%), a mesma conta do metas.js (o teste confere). null: não tem meta. */
function totalDe(reg, reais, regras, uteis) {
  const fator = Math.max(0, 1 - (reg.aus || 0) / (uteis || 1));
  let soma = 0, tem = false;
  CHAVES.forEach(function (k) {
    if (!reg.pesos[k] || !reg.meta[k]) return;
    tem = true;
    const p = (reais[k] || 0) / Math.max(1, Math.round(reg.meta[k] * fator)) * 100, teto = regras.tetos[k];
    soma += (teto ? Math.min(p, teto) : p) * reg.pesos[k] / 100;
  });
  return tem ? soma : null;
}
/** Compara a pessoa com a média de quem tem meta no mês (ela junto, como no painel): { dias, eu, time, n, semDia }.
 *  linhas: { vendas, reunioes, ia } do mês. Só saem médias, nunca o número de um colega. O que não tem dia (Renovações e o que a
 *  gestão digitou) entra no último ponto, que é o resultado de agora; semDia diz se há algum. null: não dá para comparar. */
export function comparar(d, mes, id, linhas) {
  const ate = ateDe(d, mes), fim = [ate.novas, ate.reun].filter(Boolean).sort().pop(), regs = doMes(d, mes);
  if (!fim) return null;
  const uteis = uteisDe(mes, d.regras.feriados), t = uteis.length, dias = uteis.filter(function (x) { return x < fim; }).concat(fim);
  const time = d.pessoas.filter(function (p) { return p.email && p.situacao !== 'fora' && regs[p.id] && totalDe(regs[p.id], {}, d.regras, t) !== null; }).map(function (p) { return p.id; });
  if (time.length < MIN_TIME || time.indexOf(id) === -1) return null;
  const datas = {}, vistas = new Set();
  Object.keys(DA_PLANILHA).forEach(function (tipo) {
    (linhas[tipo] || []).forEach(function (l) {
      const dono = d.nomes[norm(l.r)], chave = [norm(l.r), l.c || norm(l.l), l.d].join('|');
      if (!dono || (tipo === 'ia' && !contaIA(l)[qual('ia', d.regras)])) return;
      if (tipo === 'reunioes' && d.regras.repetida === 'uma') { if (vistas.has(chave)) return; vistas.add(chave); }
      datas[dono] = datas[dono] || {};
      (datas[dono][DA_PLANILHA[tipo]] = datas[dono][DA_PLANILHA[tipo]] || []).push(l.d);
    });
  });
  let semDia = false;
  const curva = {};
  time.forEach(function (p) {
    const r = regs[p], ate_ = function (dia) {
      const o = {};
      CHAVES.forEach(function (k) { o[k] = Math.min(r.real[k], ((datas[p] || {})[k] || []).filter(function (x) { return x <= dia; }).length); });
      return o;
    };
    const comDia = ate_(mes + '-31');
    if (CHAVES.some(function (k) { return r.pesos[k] && r.meta[k] && r.real[k] > comDia[k]; })) semDia = true;
    curva[p] = dias.map(function (x, i) { return totalDe(r, i === dias.length - 1 ? r.real : ate_(x), d.regras, t); });
  });
  const casa = function (v) { return Math.round(v * 10) / 10; };
  return { dias: dias, eu: curva[id].map(casa), n: time.length, semDia: semDia,
    time: dias.map(function (x, i) { return casa(time.reduce(function (s, p) { return s + curva[p][i]; }, 0) / time.length); }) };
}

function paraPainel(d, usuarios) {
  const meses = {}, ate = {};
  todosOsMeses(d).forEach(function (m) { meses[m] = doMes(d, m); ate[m] = ateDe(d, m); });
  const noTime = new Set(d.pessoas.map(function (p) { return p.email; })), papeis = {};
  usuarios.forEach(function (u) { if (noTime.has(u.email)) papeis[u.email] = u.papel; });
  return { pessoas: d.pessoas, meses: meses, ate: ate, regras: d.regras, nomes: d.nomes, planilhas: d.planilhas, hoje: diaDe(), papeis: papeis,
    logins: usuarios.filter(function (u) { return u.ativo && !noTime.has(u.email); }).map(function (u) { return { nome: u.nome, email: u.email, papel: u.papel }; }) };
}

/** A pessoa do painel que é este usuário (ou null: não está no time). */
const pessoaDe = function (d, eu) { return comUsuarios(d, [eu]).pessoas.find(function (p) { return p.email === eu.email && p.situacao !== 'fora' && !p.naoVende; }) || null; };

/* ---------- Gravar ---------- */
const numero = function (v, max, o) {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  if (!isFinite(n) || n < 0 || n > max) throw new Invalido('Número inválido em ' + o + ': ' + String(v).slice(0, 20));
  return Math.round(n * 100) / 100;
};
const vazio = function (v) { return v === null || v === undefined || v === ''; };

/** marcar(usuário, grupo): interno e externo de quem tem usuário ficam em Usuários; mudar aqui muda lá. */
function gravarPessoas(d, corpo, usuarios, refs, ev, marcar) {
  (Array.isArray(corpo.novos) ? corpo.novos : []).slice(0, 200).forEach(function (n) {
    const email = emailDe(n.email), u = email ? usuarios.find(function (x) { return x.email === email; }) : null;
    if (email && !u) throw new Invalido('Não achei o usuário ' + email + '.');
    const nome = u ? u.nome : nomeDe(n.nome);
    if (!nome) throw new Invalido('Preencha o nome da pessoa.');
    const ja = email && d.pessoas.find(function (p) { return p.email === email; });
    const p = ja || { id: idNovo(d, nome), nome: nome, email: email, grupo: n.grupo === 'externo' || n.grupo === 'interno' ? n.grupo : comercialDe(u) || 'interno', situacao: 'ativo' };
    if (u && (n.grupo === 'interno' || n.grupo === 'externo') && comercialDe(u) !== n.grupo) { p.grupo = n.grupo; marcar(u, n.grupo); }
    if (ja && n.grupo && ja.situacao !== 'ativo') ja.situacao = 'ativo';   // escolhido de novo: volta para o time
    if (!ja) { d.pessoas.push(p); ev.push('Colocou ' + nome + ' no time (' + p.grupo + ')'); }
    if (n.ref) refs[NOVO + n.ref] = p.id;
  });
  const mud = obj(corpo.pessoas);
  Object.keys(mud).forEach(function (id) {
    let p = d.pessoas.find(function (x) { return x.id === id; });
    const c = obj(mud[id]);
    if (!p) throw new Invalido('Pessoa não encontrada no time.');
    if (c.email !== undefined && emailDe(c.email) !== (p.email || '')) {
      const email = emailDe(c.email);
      const u = usuarios.find(function (x) { return x.email === email; });
      if (email && !u) throw new Invalido('Não achei o usuário ' + email + '.');
      const outra = email && d.pessoas.find(function (x) { return x.email === email && x.id !== id; });
      const nome = p.nome;
      // Nome antigo, sem usuário, que é alguém que já está no time: fica a pessoa do usuário, com as metas e o histórico dos dois
      if (outra && !p.email) { juntar(d, id, outra.id); refs[id] = outra.id; if (outra.situacao === 'fora') outra.situacao = 'ativo'; if (u && !comercialDe(u)) outra.grupo = p.grupo; p = outra; }
      else if (outra) juntar(d, outra.id, id);
      p.email = email;
      if (u && !comercialDe(u)) marcar(u, p.grupo);   // o administrador que também vende passa a constar como comercial em Usuários
      ev.push(email ? 'Ligou ' + nome + ' ao usuário ' + email : 'Tirou o usuário de ' + p.nome);
    }
    if (c.nome !== undefined && nomeDe(c.nome) && nomeDe(c.nome) !== p.nome) { ev.push('Renomeou ' + p.nome + ' para ' + nomeDe(c.nome)); p.nome = nomeDe(c.nome); }
    const dono = p.email && usuarios.find(function (x) { return x.email === p.email; });
    if (c.grupo === 'nao' && dono) { marcar(dono, 'nao'); ev.push('Marcou que ' + p.nome + ' não é comercial'); }
    if ((c.grupo === 'interno' || c.grupo === 'externo') && (c.grupo !== p.grupo || p.naoVende)) {
      p.grupo = c.grupo; ev.push('Passou ' + p.nome + ' para os ' + c.grupo + 's');
      if (dono) marcar(dono, c.grupo);
    }
    if (SITUACOES.indexOf(c.situacao) !== -1 && c.situacao !== p.situacao) {
      p.situacao = c.situacao;
      ev.push(({ ativo: 'Voltou ' + p.nome + ' para o painel', saiu: 'Marcou que ' + p.nome + ' saiu do time', fora: 'Tirou ' + p.nome + ' do painel' })[c.situacao]);
    }
  });
}

function gravarMeses(d, corpo, idDe, ev) {
  const meses = obj(corpo.meses);
  Object.keys(meses).sort().forEach(function (mes) {   // do mais antigo para o mais novo: os pesos passam de um mês para o outro
    if (!mesOk(mes)) throw new Invalido('Mês inválido.');
    d.meses[mes] = d.meses[mes] || {};
    const lidos = contagens(d, mes), pl = d.planilhas[mes] || {}, temPlanilha = function (k) { return Object.keys(DA_PLANILHA).some(function (t) { return DA_PLANILHA[t] === k && pl[t]; }); };
    Object.keys(obj(meses[mes])).forEach(function (ref) {
      const id = idDe(ref), c = obj(meses[mes][ref]), p = d.pessoas.find(function (x) { return x.id === id; });
      const g = d.meses[mes][id] = d.meses[mes][id] || {}, o = [];
      // Pesos: mudou um, o mês guarda os quatro, para a soma não depender dos meses de antes
      const pesos = obj(c.pesos), dados = CHAVES.filter(function (k) { return k in pesos && !(corpo.soVazios && (g.pesos || {})[k] !== undefined); });
      if (dados.length) {
        const antes = pesosDe(d, mes, id), novos = Object.assign({}, antes);
        dados.forEach(function (k) {
          novos[k] = vazio(pesos[k]) ? LINHAS[k].peso : numero(pesos[k], 100, LINHAS[k].nome);
          if (novos[k] !== antes[k]) o.push(!novos[k] ? 'tirou ' + LINHAS[k].nome : !antes[k] ? 'voltou com ' + LINHAS[k].nome + ' (peso ' + novos[k] + ')' : 'peso de ' + LINHAS[k].nome + ' ' + antes[k] + ' → ' + novos[k]);
        });
        if (!CHAVES.some(function (k) { return novos[k]; })) throw new Invalido('Deixe pelo menos um indicador na calculadora.');
        g.pesos = novos;
        // depois: os pesos dos próximos meses, quando estes valem só neste. Sem ele, os deste mês passam para os próximos
        const era = JSON.stringify(g.depois || null), segue = obj(c.depois);
        delete g.depois;
        if (c.depois) {
          const x = {};
          CHAVES.forEach(function (k) { x[k] = vazio(segue[k]) ? 0 : numero(segue[k], 100, LINHAS[k].nome); });
          if (!CHAVES.some(function (k) { return x[k]; })) throw new Invalido('Deixe pelo menos um indicador na calculadora.');
          if (CHAVES.some(function (k) { return x[k] !== novos[k]; })) g.depois = x;
        }
        if (JSON.stringify(g.depois || null) !== era) o.push(g.depois ? 'só neste mês; nos próximos, ' + CHAVES.filter(function (k) { return g.depois[k]; }).map(function (k) { return LINHAS[k].nome + ' ' + g.depois[k]; }).join(', ') : 'os mesmos pesos nos próximos meses');
      }
      [['meta', 100000, 'meta de '], ['real', 100000, 'realizado de ']].forEach(function (t) {
        const campo = obj(c[t[0]]);
        CHAVES.forEach(function (k) {
          if (!(k in campo)) return;
          const daPlanilha = t[0] === 'real' && temPlanilha(k), lido = daPlanilha ? (lidos[id] || {})[k] || 0 : undefined;
          let antes = (g[t[0]] || {})[k];
          if (corpo.soVazios && (antes !== undefined || daPlanilha)) return;
          if (daPlanilha && antes !== undefined) antes = corrigido(antes, (g.base || {})[k], lido);
          const novo = vazio(campo[k]) ? undefined : numero(campo[k], t[1], LINHAS[k].nome);
          if (novo === antes) return;
          if (t[0] === 'real' && g.base) { delete g.base[k]; if (!Object.keys(g.base).length) delete g.base; }
          if (daPlanilha && novo !== undefined) { g.base = g.base || {}; g.base[k] = lido; }
          g[t[0]] = g[t[0]] || {};
          if (novo === undefined) delete g[t[0]][k]; else g[t[0]][k] = novo;
          if (!Object.keys(g[t[0]]).length) delete g[t[0]];
          o.push(t[2] + LINHAS[k].nome + ' ' + (antes === undefined ? '—' : antes) + ' → ' + (novo === undefined ? (t[0] === 'real' && (daPlanilha || k === 'novas' || k === 'reun') ? 'o da planilha' : '—') : novo));
        });
      });
      if (c.aus !== undefined) { const n = vazio(c.aus) ? 0 : numero(c.aus, 31, 'dias ausentes'); if (n !== (g.aus || 0)) { o.push('dias ausentes ' + (g.aus || 0) + ' → ' + n); g.aus = n; } }
      if (o.length) ev.push((p ? p.nome : id) + ' em ' + nomeMes(mes) + ': ' + o.join(', '));
      if (!Object.keys(g).length) delete d.meses[mes][id];
    });
    if (!Object.keys(d.meses[mes]).length) delete d.meses[mes];
  });
}

function gravarRegras(d, r, ev) {
  if (!r) return;
  const n = Object.assign({}, d.regras);
  ['verde', 'amarelo'].forEach(function (k) { if (r[k] !== undefined) n[k] = numero(r[k], 1000, k); });
  if (n.amarelo > n.verde) throw new Invalido('O amarelo precisa começar antes do verde.');
  n.tetos = Object.assign({}, n.tetos);
  CHAVES.forEach(function (k) {
    if (!(k in obj(r.tetos))) return;
    n.tetos[k] = vazio(r.tetos[k]) ? 0 : numero(r.tetos[k], 1000, 'limite de ' + LINHAS[k].nome);
    if (n.tetos[k] && n.tetos[k] < 100) throw new Invalido('O limite de ' + LINHAS[k].nome + ' precisa ser de pelo menos 100%, ou vazio para não ter limite.');
  });
  if (r.repetida) n.repetida = r.repetida === 'uma' ? 'uma' : 'todas';
  if (r.iaCancelada) n.iaCancelada = ['mes', 'nunca', 'sempre'].indexOf(r.iaCancelada) !== -1 ? r.iaCancelada : 'mes';
  if (r.feriados) n.feriados = Array.from(new Set((Array.isArray(r.feriados) ? r.feriados : []).filter(function (x) { return /^20\d{2}-\d{2}-\d{2}$/.test(x); }))).sort().slice(0, 100);
  if (JSON.stringify(n) !== JSON.stringify(d.regras)) ev.push('Mudou as regras: verde a partir de ' + n.verde + '%, amarelo de ' + n.amarelo + '%, limite por linha: ' + CHAVES.map(function (k) { return LINHAS[k].nome + ' ' + (n.tetos[k] ? n.tetos[k] + '%' : 'sem limite'); }).join(', ') +
    ', reunião repetida no dia conta ' + (n.repetida === 'uma' ? 'uma vez' : 'cada uma') + ', IA cancelada ' + { mes: 'no mesmo mês não conta', nunca: 'nunca conta', sempre: 'conta' }[n.iaCancelada] + (n.feriados.length ? ', dias sem expediente: ' + n.feriados.join(', ') : ''));
  d.regras = n;
}

/** Tira do mês o que foi lançado de cada um nestes campos ({ real: ['novas'], meta: [...] }) ou o campo todo (true). */
function limparMes(d, mes, campos) {
  const pessoas = d.meses[mes] || {};
  Object.keys(pessoas).forEach(function (id) {
    const g = pessoas[id];
    Object.keys(campos).forEach(function (t) {
      if (campos[t] === true) delete g[t];
      else campos[t].forEach(function (k) { if (g[t]) delete g[t][k]; });
      if (g[t] && typeof g[t] === 'object' && !Object.keys(g[t]).length) delete g[t];
    });
    if (!Object.keys(g).length) delete pessoas[id];
  });
  if (d.meses[mes] && !Object.keys(pessoas).length) delete d.meses[mes];
}
/** Apaga dados do painel. z = { meses: ['AAAA-MM'] ou 'todos', planilhas: [tipos], real: [linhas], metas, nomes, soltos }.
 *  planilhas e real (o lançado à mão) e metas (com pesos e dias ausentes) são dos meses pedidos; nomes (quem é quem) e soltos
 *  (os nomes antigos sem usuário, com o que eles têm) são do painel todo. O time não muda: vem de Usuários.
 *  Devolve os arquivos de linhas a esvaziar. */
function zerar(d, z, ev) {
  if (!z) return [];
  const lista = function (v, ok) { return (Array.isArray(v) ? v : []).filter(function (x) { return ok.indexOf(x) !== -1; }); };
  const todos = z.meses === 'todos', tipos = lista(z.planilhas, Object.keys(DA_PLANILHA)), real = lista(z.real, CHAVES), o = [];
  const meses = todos ? Array.from(new Set(todosOsMeses(d).concat(diaDe().slice(0, 7)))) : (Array.isArray(z.meses) ? z.meses : []);
  if (!meses.every(mesOk) || (!meses.length && (tipos.length || real.length || z.metas))) throw new Invalido('Escolha o mês para apagar.');
  meses.forEach(function (m) {
    tipos.forEach(function (t) { if (d.planilhas[m]) delete d.planilhas[m][t]; });
    if (d.planilhas[m] && !Object.keys(d.planilhas[m]).length) delete d.planilhas[m];
    limparMes(d, m, Object.assign({ real: real, base: real }, z.metas === true ? { meta: true, pesos: true, depois: true, aus: true } : {}));
  });
  if (tipos.length) o.push(tipos.length === 1 ? 'a planilha de ' + NOME_PLANILHA[tipos[0]] : 'as planilhas de ' + tipos.map(function (t) { return NOME_PLANILHA[t]; }).join(', '));
  if (real.length) o.push('o realizado lançado à mão' + (real.length < CHAVES.length ? ' em ' + real.map(function (k) { return LINHAS[k].nome; }).join(', ') : ''));
  if (z.metas === true) o.push('metas, pesos e dias ausentes');
  if (o.length) ev.push('Apagou ' + o.join(' e ') + ' de ' + (todos ? 'todos os meses' : meses.map(nomeMes).join(', ')));
  if (z.soltos === true) {
    const fora = d.pessoas.filter(function (p) { return !p.email; }).map(function (p) { return p.id; });
    d.pessoas = d.pessoas.filter(function (p) { return p.email; });
    Object.keys(d.meses).forEach(function (m) { fora.forEach(function (id) { delete d.meses[m][id]; }); if (!Object.keys(d.meses[m]).length) delete d.meses[m]; });
    Object.keys(d.nomes).forEach(function (n) { if (fora.indexOf(d.nomes[n]) !== -1) delete d.nomes[n]; });
    if (fora.length) ev.push('Apagou ' + fora.length + (fora.length === 1 ? ' nome antigo que não estava' : ' nomes antigos que não estavam') + ' em Usuários');
  }
  if (z.nomes === true && Object.keys(d.nomes).length) { d.nomes = {}; ev.push('Apagou quem é quem nas planilhas'); }
  return meses.flatMap(function (m) { return tipos.map(function (t) { return caminhoLinhas(m, t); }); });
}

/** Confere uma planilha já lida pela página: um tipo e um mês, com as linhas dele. */
export function planilhaLimpa(p) {
  const tipo = obj(p).tipo;
  if (!DA_PLANILHA[tipo] || !mesOk(p.mes)) throw new Invalido('Planilha inválida.');
  if (!Array.isArray(p.linhas) || !p.linhas.length || p.linhas.length > MAX_LINHAS) throw new Invalido('A planilha não tem linhas para gravar.');
  const txt = function (v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); };
  const linhas = p.linhas.map(function (l) {
    const x = { c: txt(l.c, 20), l: txt(l.l, 80), r: txt(l.r, 80), d: txt(l.d, 10), x: txt(l.x, 60) };
    if (!x.r || !/^\d{4}-\d{2}-\d{2}$/.test(x.d) || x.d.slice(0, 7) !== p.mes) throw new Invalido('A planilha tem linhas fora do mês ou sem responsável.');
    if (tipo === 'ia' && /^(sim|\d{4}-\d{2}-\d{2})$/.test(l.fim)) x.fim = l.fim;
    return x;
  });
  return { tipo: tipo, mes: p.mes, linhas: linhas, arquivo: txt(p.arquivo, 80), trocar: p.trocar === true || p.substituir === true, substituir: p.substituir === true };
}
/** O que as contas usam das linhas do mês: quantas, até que dia e quantas de cada nome (ver porNome, lá em cima). */
function resumoDe(linhas, tipo) {
  const porNome = Object.create(null), vistas = new Set();   // sem protótipo: o nome vem da planilha
  linhas.forEach(function (l) {
    if (tipo === 'ia') { const n = porNome[l.r] = porNome[l.r] || [0, 0, 0]; contaIA(l).forEach(function (sim, i) { if (sim) n[i]++; }); return; }
    const chave = [norm(l.r), l.c || norm(l.l), l.d].join('|'), n = porNome[l.r] = porNome[l.r] || [0, 0];
    n[0]++;
    if (!vistas.has(chave)) { vistas.add(chave); n[1]++; }
  });
  return { linhas: linhas.length, ate: linhas.reduce(function (m, l) { return l.d > m ? l.d : m; }, ''), porNome: porNome };
}
/** Soma a planilha nova ao que o mês já tinha: entra o que é novo e nada do que estava sai, venha a planilha com o mês
 *  inteiro ou só com as novas. A linha já estava quando são a mesma loja, o mesmo dia e a mesma pessoa (repetida na
 *  planilha, conta quantas vezes aparecer nela). ficaram: as do painel que não vieram desta vez. */
export function somarLinhas(antes, novas, nomes) {
  const chave = function (l) { return [(nomes || {})[norm(l.r)] || norm(l.r), l.c || norm(l.l), l.d].join('|'); }, filas = new Map();
  antes.forEach(function (l) { const k = chave(l); if (!filas.has(k)) filas.set(k, []); filas.get(k).push(l); });
  let n = 0;
  novas.forEach(function (l) { const f = filas.get(chave(l)); if (f && f.length) f.shift(); else n++; });
  const ficaram = Array.from(filas.values()).flat();
  return { novas: n, ficaram: ficaram, linhas: ficaram.concat(novas).sort(function (a, b) { return a.d.localeCompare(b.d); }) };
}
const queContam = function (linhas, regras) { return linhas.filter(function (l) { return contaIA(l)[qual('ia', regras)]; }).length; };
/** O que as planilhas trazem de novo, na ordem em que seriam gravadas. Na de IA, também quantas contam no mês (contam) e quais
 *  linhas da planilha não contam, por estarem canceladas (fora: as posições). */
async function conferir(planilhas) {
  const a = await lerJson(CAMINHO), d = completo(a && a.dados), nomes = d.nomes, mem = {}, saida = [];
  for (const p of planilhas) {
    const c = caminhoLinhas(p.mes, p.tipo);
    if (!mem[c]) { const f = await lerJson(c); mem[c] = f ? f.dados.linhas : []; }
    const j = somarLinhas(mem[c], p.linhas, nomes);
    saida.push({ tipo: p.tipo, mes: p.mes, novas: j.novas, ja: p.linhas.length - j.novas, total: j.linhas.length, ficaram: j.ficaram.length, quais: j.ficaram.slice(0, 50) });
    if (p.tipo === 'ia') Object.assign(saida[saida.length - 1], { contam: queContam(j.linhas, d.regras), fora: p.linhas.map(function (l, i) { return contaIA(l)[qual('ia', d.regras)] ? -1 : i; }).filter(function (i) { return i !== -1; }) });
    mem[c] = j.linhas;
  }
  return saida;
}
const limpas = function (l) { return (Array.isArray(l) ? l : []).slice(0, 24).map(planilhaLimpa); };

/** Várias mudanças de uma vez, tudo ou nada: novos (pessoas), pessoas, nomes (nome na planilha → pessoa, '' = não contar),
 *  meses (metas, pesos, realizado...), regras e planilhas (somam ao mês; trocar: true põe no lugar do que havia;
 *  substituir: true também tira o que foi corrigido à mão naquele indicador) e zerar (apaga antes do resto; ver zerar).
 *  soVazios: não troca o que já estava lançado nos meses. */
async function gravar(corpo, eu) {
  const planilhas = limpas(corpo.planilhas);
  const usuarios = await banco.listar(), marcas = new Map();
  const marcar = function (u, grupo) { u.permissoes = comComercial(u.permissoes, grupo); marcas.set(u.id, grupo); };
  tentar: for (let tentativa = 0; tentativa < 6; tentativa++) {
    const a = await lerJson(CAMINHO), d = comUsuarios(completo(a && a.dados), usuarios), ev = [], refs = {};
    const idDe = function (ref) {
      const id = refs[ref] || ref;
      if (!d.pessoas.some(function (p) { return p.id === id; })) throw new Invalido('Pessoa não encontrada no time.');
      return id;
    };
    const esvaziar = zerar(d, corpo.zerar, ev);
    planilhas.forEach(function (p) { if (p.substituir) { const k = [DA_PLANILHA[p.tipo]]; limparMes(d, p.mes, { real: k, base: k }); } });
    gravarPessoas(d, corpo, usuarios, refs, ev, marcar);
    comUsuarios(d, usuarios);   // quem ganhou ou perdeu o login agora: nome e grupo certos já na resposta
    const nomes = obj(corpo.nomes);
    Object.keys(nomes).forEach(function (n) {
      const k = norm(n).slice(0, 80), para = nomes[n] === null ? null : nomes[n] ? idDe(nomes[n]) : '';
      if (!k || d.nomes[k] === para || (para === null && d.nomes[k] === undefined)) return;
      if (para === null) delete d.nomes[k]; else d.nomes[k] = para;
      ev.push('Nome "' + n.slice(0, 60) + '" das planilhas ' + (para ? 'conta para ' + d.pessoas.find(function (p) { return p.id === para; }).nome : para === '' ? 'não conta para ninguém' : 'ficou sem dono'));
    });
    gravarMeses(d, corpo, idDe, ev);
    gravarRegras(d, corpo.regras, ev);
    // As linhas só depois de conferir tudo, e antes do resumo: se der erro aqui, o painel continua com os números de antes.
    // Tentar de novo não soma duas vezes: o que já entrou é reconhecido
    for (const c of esvaziar) {   // sem isto, a próxima planilha acharia as linhas apagadas e não contaria como novas
      const f = await lerJson(c);
      if (!f || !f.dados.linhas.length) continue;
      try { await gravarJson(c, { linhas: [] }, { etag: f.etag }); } catch (e) { if (conflito(e)) continue tentar; throw e; }
    }
    for (const p of planilhas) {
      const c = caminhoLinhas(p.mes, p.tipo), f = await lerJson(c), j = somarLinhas(f && !p.trocar ? f.dados.linhas : [], p.linhas, d.nomes);
      try { await gravarJson(c, { linhas: j.linhas }, { etag: f && f.etag }); }
      catch (e) { if (conflito(e) || !f) continue tentar; throw e; }
      if (p.novas === undefined) p.novas = p.trocar && f ? somarLinhas(f.dados.linhas, p.linhas, d.nomes).novas : j.novas;
      const fora = p.tipo === 'ia' ? j.linhas.length - queContam(j.linhas, d.regras) : 0;
      if (p.tipo === 'ia' && p.mudou === undefined) p.mudou = !!f && queContam(f.dados.linhas, d.regras) !== j.linhas.length - fora;
      d.planilhas[p.mes] = d.planilhas[p.mes] || {};
      d.planilhas[p.mes][p.tipo] = Object.assign({ arquivo: p.arquivo, em: new Date().toISOString(), por: eu.nome, novas: p.novas }, resumoDe(j.linhas, p.tipo));
      ev.push('Subiu a planilha de ' + NOME_PLANILHA[p.tipo] + ' de ' + nomeMes(p.mes) + ': ' + p.novas + (p.novas === 1 ? ' nova, ' : ' novas, ') + j.linhas.length + ' no mês' + (fora ? ', ' + fora + (fora === 1 ? ' cancelada não conta' : ' canceladas não contam') : '') + (p.substituir ? ' (substituiu os dados que estavam)' : p.trocar ? ' (trocou as que estavam)' : ''));
    }
    for (const [id, grupo] of marcas) {   // só a marca: o resto do usuário fica como está agora no banco
      const u = await banco.porId(id);
      if (u && marcaComercial(u) !== grupo) { await banco.mudar(id, { permissoes: comComercial(u.permissoes, grupo) }); esquecer(id); }
    }
    const guardar = Object.assign({}, d, { pessoas: d.pessoas.map(function (p) { return { id: p.id, nome: p.nome, email: p.email || '', grupo: p.grupo, situacao: p.situacao || 'ativo' }; }) });
    try { await gravarJson(CAMINHO, guardar, { etag: a && a.etag }); }
    catch (e) { if (conflito(e) || !a) continue; throw e; }
    return { painel: Object.assign(paraPainel(d, usuarios), { entraram: planilhas.map(function (p) { return Object.assign({ tipo: p.tipo, mes: p.mes, novas: p.novas }, p.tipo === 'ia' ? { mudou: p.mudou } : {}); }) }), eventos: ev };
  }
  return null;
}

/* ---------- As ações ---------- */
export const ehMetas = function (acao) { return /^metas-(ler|gravar|conferir|minhas|linhas)$/.test(acao || ''); };

/** anotar(textos): grava no registro de acessos (o controle.js passa a função, trocada nos testes). */
export async function metas(request, corpo, anotar) {
  const acao = corpo.acao, gestao = ['metas-ler', 'metas-gravar', 'metas-conferir'].indexOf(acao) !== -1;
  const eu = await (gestao ? exigir(request, corpo, 'gestao') : exigir(request, corpo, 'hub.controle', 'gestao'));
  if (eu instanceof Response) return eu;
  const velha = (Number(corpo.v) || 0) < VERSAO;
  const recarregar = function (antes) { return resposta(409, { erro: antes + 'A calculadora mudou desde que esta página foi aberta. Recarregue a página (F5) para ver os números certos.', codigo: 'recarregar' }); };
  try {
    if (acao === 'metas-gravar') {
      const r = await gravar(corpo, eu);
      if (!r) return resposta(409, { erro: 'Muita gente salvando ao mesmo tempo. Tente de novo.' });
      // Muitas mudanças de uma vez (as metas do time inteiro): as primeiras por extenso e o total
      const ev = r.eventos;
      if (ev.length) anotar(eu, ev.length > 40 ? ev.slice(0, 39).concat('Mais ' + (ev.length - 39) + ' mudanças nas metas do time') : ev);
      return velha ? recarregar('Salvo. ') : resposta(200, r.painel);
    }
    if (acao === 'metas-conferir') return resposta(200, { planilhas: await conferir(limpas(corpo.planilhas)) });
    const a = await lerJson(CAMINHO), d = completo(a && a.dados);
    if (velha && (acao === 'metas-ler' || acao === 'metas-minhas')) return recarregar('');
    if (acao === 'metas-ler') {
      const usuarios = await banco.listar();
      return resposta(200, paraPainel(comUsuarios(d, usuarios), usuarios));
    }
    const minha = pessoaDe(d, eu);
    if (acao === 'metas-minhas') {
      // O comercial acompanha só o mês atual; os outros meses são da gestão, no painel
      const meses = {}, ate = {}, m = diaDe().slice(0, 7), r = minha && doMes(d, m)[minha.id];
      if (r) { delete r.depois; delete r.proprio; meses[m] = r; ate[m] = ateDe(d, m); }
      const saida = { pessoa: minha && { id: minha.id, nome: minha.nome, grupo: minha.grupo }, meses: meses, ate: ate, regras: d.regras, hoje: diaDe() };
      if (r) try {   // sem a comparação, a calculadora abre do mesmo jeito
        const linhas = {};
        await Promise.all(Object.keys(d.planilhas[m] || {}).map(async function (t) { const f = await lerJson(caminhoLinhas(m, t)); linhas[t] = f ? f.dados.linhas : []; }));
        const comp = comparar(d, m, minha.id, linhas);
        if (comp) saida.comp = comp;
      } catch (e) { console.error(e); }
      return resposta(200, saida);
    }
    // metas-linhas: as da própria pessoa, no mês atual; as de outra ou de outro mês, só a gestão
    const id = corpo.id && pode(eu, 'gestao') ? corpo.id : minha && minha.id;
    if (!mesOk(corpo.mes) || !id || (corpo.id && corpo.id !== id)) return resposta(400, { erro: 'Não achei essa pessoa no time.' });
    if (corpo.mes !== diaDe().slice(0, 7) && !pode(eu, 'gestao')) return resposta(403, { erro: 'Aqui aparece só o mês atual. Os outros meses ficam com a gestão.' });
    const saida = {};
    for (const tipo of Object.keys(DA_PLANILHA)) {
      const f = await lerJson(caminhoLinhas(corpo.mes, tipo));
      saida[tipo] = (f ? f.dados.linhas : []).filter(function (l) { return d.nomes[norm(l.r)] === id; })
        .map(function (l) { return { c: l.c, l: l.l, d: l.d, x: tipo === 'ia' && !contaIA(l)[qual(tipo, d.regras)] ? l.x + ' (não conta)' : l.x }; }).sort(function (x, y) { return x.d.localeCompare(y.d) || x.l.localeCompare(y.l); });
    }
    return resposta(200, saida);
  } catch (e) {
    if (e instanceof Invalido) return resposta(400, { erro: e.message });
    console.error(e);
    return resposta(502, { erro: acao === 'metas-gravar' ? 'Não consegui salvar agora. Tente de novo.' : 'Não consegui ler as metas agora. Tente de novo.' });
  }
}
