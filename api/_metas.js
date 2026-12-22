// Metas do time: a calculadora de cada comercial, que a gestão alimenta no Painel de gestão (/gestao) e cada um
// vê, sem mudar, no Controle do hub. Chamado pelo api/controle.js (não é uma função à parte: o plano da Vercel
// tem limite de 12 por site). Ações:
//   metas-ler      {}                 permissão gestao       tudo: time, meses, regras, nomes das planilhas
//   metas-gravar   { ... }            permissão gestao       uma ou várias mudanças de uma vez (ver gravar)
//   metas-minhas   {}                 permissão hub.controle só a calculadora de quem está logado
//   metas-linhas   { mes, id? }       as lojas e reuniões contadas no mês (id de outra pessoa: só com gestao)
//
//   gestao/metas.json   { pessoas: [{ id, nome, email, grupo, situacao }], regras, nomes: { 'nome na planilha': id | '' },
//                         meses: { 'AAAA-MM': { id: { meta, pesos, real, aus } } },
//                         planilhas: { 'AAAA-MM': { vendas|reunioes: { arquivo, em, por, linhas, ate, porNome: { nome: [todas, semRepetir] } } } } }
//   gestao/planilhas/<AAAA-MM>-<vendas|reunioes>.json   { linhas: [{ c, l, r, d, x }] }   código, loja, responsável, dia, plano ou nota
import { resposta, lerJson, gravarJson, conflito, norm, nomeDe, emailDe, slug } from './_comum.js';
import { banco, exigir, pode } from './_sessao.js';
import { diaDe } from './_registro.js';

export const CAMINHO = 'gestao/metas.json';
export const caminhoLinhas = function (mes, tipo) { return 'gestao/planilhas/' + mes + '-' + tipo + '.json'; };

// As linhas da calculadora e o peso de cada uma (%), iguais a CTL_LINHAS em precos.js (o teste confere)
export const LINHAS = { novas: { nome: 'Lojas novas', peso: 50 }, ia: { nome: 'IA', peso: 10 }, renov: { nome: 'Renovações', peso: 20 }, reun: { nome: 'Reuniões', peso: 20 } };
const CHAVES = Object.keys(LINHAS);
// Qual linha cada planilha preenche; as outras (IA e Renovações) a gestão lança à mão
const DA_PLANILHA = { vendas: 'novas', reunioes: 'reun' };
// verde/amarelo: faixas da cor; teto: máximo do resultado; tetoPor: o teto vale em cada linha ou só no total;
// repetida: a mesma loja, no mesmo dia, com o mesmo comercial, conta cada linha da planilha ou uma vez só;
// feriados: dias sem expediente além dos feriados nacionais (que o metas.js já conhece)
export const REGRAS = { verde: 100, amarelo: 85, teto: 150, tetoPor: 'linha', repetida: 'todas', feriados: [] };
const SITUACOES = ['ativo', 'saiu', 'fora'];
const NOVO = 'novo:';                  // pessoa criada no mesmo pedido: 'novo:<qualquer coisa>' vira o id dela
const MAX_LINHAS = 5000;

const mesOk = function (m) { return /^20\d{2}-(0[1-9]|1[0-2])$/.test(m || ''); };
const nomeMes = function (m) { return ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][+m.slice(5) - 1] + '/' + m.slice(0, 4); };
const grupoDoPapel = function (papel) { return ({ consultor: 'interno', externo: 'externo' })[papel] || ''; };
const obj = function (v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
class Invalido extends Error {}

function completo(d) {
  const x = obj(d);
  return { pessoas: Array.isArray(x.pessoas) ? x.pessoas : [], regras: Object.assign({}, REGRAS, x.regras), nomes: obj(x.nomes), meses: obj(x.meses), planilhas: obj(x.planilhas) };
}

/** Passa os meses e os nomes de uma pessoa para outra (o que a outra já tem vale mais) e tira a primeira. */
function juntar(d, de, para) {
  Object.keys(d.meses).forEach(function (m) {
    if (d.meses[m][de] && !d.meses[m][para]) d.meses[m][para] = d.meses[m][de];
    delete d.meses[m][de];
  });
  Object.keys(d.nomes).forEach(function (n) { if (d.nomes[n] === de) d.nomes[n] = para; });
  d.pessoas = d.pessoas.filter(function (p) { return p.id !== de; });
}

/** O time do painel: quem está gravado mais todo consultor interno e externo ativo de Usuários.
 *  Nome e grupo de quem tem login vêm de Usuários (consultor → interno, externo → externo). */
export function comUsuarios(d, usuarios) {
  const porEmail = new Map(usuarios.map(function (u) { return [u.email, u]; }));
  usuarios.forEach(function (u) {
    if (!u.ativo || !grupoDoPapel(u.papel) || d.pessoas.some(function (p) { return p.email === u.email; })) return;
    // Só pelo e-mail: cada um muda o próprio nome no perfil, então ligar pelo nome deixaria ver a calculadora de outro.
    // Pessoa sem login com o nome de um usuário novo: a gestão liga as duas em Time e regras
    d.pessoas.push({ id: idNovo(d, u.nome), nome: u.nome, email: u.email, grupo: grupoDoPapel(u.papel), situacao: 'ativo' });
  });
  d.pessoas.forEach(function (p) {
    const u = p.email ? porEmail.get(p.email) : null;
    if (u) { p.nome = u.nome || p.nome; p.grupo = grupoDoPapel(u.papel) || p.grupo; }
    // Login desativado ou excluído: fica nos meses que já tem, sai dos próximos
    p.semLogin = !u || !u.ativo;
  });
  return d;
}
function idNovo(d, nome) {
  const base = slug(nome) || 'pessoa';
  let id = base;
  for (let i = 2; d.pessoas.some(function (p) { return p.id === id; }); i++) id = base + '-' + i;
  return id;
}

/** Quantas lojas e reuniões as planilhas do mês dão para cada pessoa: { id: { novas, reun } }. */
export function contagens(d, mes) {
  const saida = {}, pl = d.planilhas[mes] || {};
  Object.keys(DA_PLANILHA).forEach(function (tipo) {
    const porNome = (pl[tipo] || {}).porNome || {};
    Object.keys(porNome).forEach(function (nome) {
      const id = d.nomes[norm(nome)];
      if (!id) return;
      const n = porNome[nome][tipo === 'reunioes' && d.regras.repetida === 'uma' ? 1 : 0];
      saida[id] = saida[id] || {};
      saida[id][DA_PLANILHA[tipo]] = (saida[id][DA_PLANILHA[tipo]] || 0) + n;
    });
  });
  return saida;
}

/** A calculadora de cada um no mês. real: o que vale (o ajuste da gestão, se houver, senão a planilha);
 *  lido: o que veio da planilha; ajuste: o que a gestão digitou. */
export function doMes(d, mes) {
  const lidos = contagens(d, mes), saida = {}, pl = d.planilhas[mes] || {};
  new Set(Object.keys(d.meses[mes] || {}).concat(Object.keys(lidos))).forEach(function (id) {
    const g = (d.meses[mes] || {})[id] || {}, ajuste = g.real || {}, lido = Object.assign({}, lidos[id]);
    Object.keys(DA_PLANILHA).forEach(function (t) { if (pl[t] && lido[DA_PLANILHA[t]] === undefined) lido[DA_PLANILHA[t]] = 0; });
    const r = { meta: {}, pesos: {}, real: {}, lido: lido, ajuste: ajuste, aus: g.aus || 0 };
    CHAVES.forEach(function (k) {
      r.meta[k] = (g.meta || {})[k] || 0;
      r.pesos[k] = (g.pesos || {})[k] === undefined ? LINHAS[k].peso : g.pesos[k];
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

function paraPainel(d, usuarios) {
  const meses = {}, ate = {};
  todosOsMeses(d).forEach(function (m) { meses[m] = doMes(d, m); ate[m] = ateDe(d, m); });
  const noTime = new Set(d.pessoas.map(function (p) { return p.email; })), papeis = {};
  usuarios.forEach(function (u) { if (noTime.has(u.email)) papeis[u.email] = u.papel; });
  return { pessoas: d.pessoas, meses: meses, ate: ate, regras: d.regras, nomes: d.nomes, planilhas: d.planilhas, hoje: diaDe(), papeis: papeis,
    logins: usuarios.filter(function (u) { return u.ativo && !noTime.has(u.email); }).map(function (u) { return { nome: u.nome, email: u.email, papel: u.papel }; }) };
}

/** A pessoa do painel que é este usuário (ou null: não está no time). */
const pessoaDe = function (d, eu) { return comUsuarios(d, [eu]).pessoas.find(function (p) { return p.email === eu.email && p.situacao !== 'fora'; }) || null; };

/* ---------- Gravar ---------- */
const numero = function (v, max, o) {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  if (!isFinite(n) || n < 0 || n > max) throw new Invalido('Número inválido em ' + o + ': ' + String(v).slice(0, 20));
  return Math.round(n * 100) / 100;
};
const vazio = function (v) { return v === null || v === undefined || v === ''; };

function gravarPessoas(d, corpo, usuarios, refs, ev) {
  (Array.isArray(corpo.novos) ? corpo.novos : []).slice(0, 200).forEach(function (n) {
    const email = emailDe(n.email), u = email ? usuarios.find(function (x) { return x.email === email; }) : null;
    if (email && !u) throw new Invalido('Não achei o usuário ' + email + '.');
    const nome = u ? u.nome : nomeDe(n.nome);
    if (!nome) throw new Invalido('Preencha o nome da pessoa.');
    const ja = email && d.pessoas.find(function (p) { return p.email === email; });
    const p = ja || { id: idNovo(d, nome), nome: nome, email: email, grupo: n.grupo === 'externo' ? 'externo' : 'interno', situacao: 'ativo' };
    if (!ja) { d.pessoas.push(p); ev.push('Colocou ' + nome + ' no time (' + p.grupo + ')'); }
    if (n.ref) refs[NOVO + n.ref] = p.id;
  });
  const mud = obj(corpo.pessoas);
  Object.keys(mud).forEach(function (id) {
    const p = d.pessoas.find(function (x) { return x.id === id; }), c = obj(mud[id]);
    if (!p) throw new Invalido('Pessoa não encontrada no time.');
    if (c.email !== undefined && emailDe(c.email) !== (p.email || '')) {
      const email = emailDe(c.email);
      if (email && !usuarios.some(function (u) { return u.email === email; })) throw new Invalido('Não achei o usuário ' + email + '.');
      const outra = email && d.pessoas.find(function (x) { return x.email === email && x.id !== id; });
      if (outra) juntar(d, outra.id, id);
      p.email = email;
      ev.push(email ? 'Ligou ' + p.nome + ' ao login ' + email : 'Tirou o login de ' + p.nome);
    }
    if (c.nome !== undefined && nomeDe(c.nome) && nomeDe(c.nome) !== p.nome) { ev.push('Renomeou ' + p.nome + ' para ' + nomeDe(c.nome)); p.nome = nomeDe(c.nome); }
    if ((c.grupo === 'interno' || c.grupo === 'externo') && c.grupo !== p.grupo) { p.grupo = c.grupo; ev.push('Passou ' + p.nome + ' para os ' + c.grupo + 's'); }
    if (SITUACOES.indexOf(c.situacao) !== -1 && c.situacao !== p.situacao) {
      p.situacao = c.situacao;
      ev.push(({ ativo: 'Voltou ' + p.nome + ' para o painel', saiu: 'Marcou que ' + p.nome + ' saiu do time', fora: 'Tirou ' + p.nome + ' do painel' })[c.situacao]);
    }
  });
}

function gravarMeses(d, corpo, idDe, ev) {
  const meses = obj(corpo.meses);
  Object.keys(meses).forEach(function (mes) {
    if (!mesOk(mes)) throw new Invalido('Mês inválido.');
    d.meses[mes] = d.meses[mes] || {};
    Object.keys(obj(meses[mes])).forEach(function (ref) {
      const id = idDe(ref), c = obj(meses[mes][ref]), p = d.pessoas.find(function (x) { return x.id === id; });
      const g = d.meses[mes][id] = d.meses[mes][id] || {}, o = [];
      [['meta', 100000, 'meta de '], ['pesos', 100, 'peso de '], ['real', 100000, 'realizado de ']].forEach(function (t) {
        const campo = obj(c[t[0]]);
        CHAVES.forEach(function (k) {
          if (!(k in campo)) return;
          const antes = (g[t[0]] || {})[k];
          if (corpo.soVazios && antes !== undefined) return;
          const novo = vazio(campo[k]) ? undefined : numero(campo[k], t[1], LINHAS[k].nome);
          if (novo === antes) return;
          g[t[0]] = g[t[0]] || {};
          if (novo === undefined) delete g[t[0]][k]; else g[t[0]][k] = novo;
          o.push(t[2] + LINHAS[k].nome + ' ' + (antes === undefined ? '—' : antes) + ' → ' + (novo === undefined ? (t[0] === 'real' && (k === 'novas' || k === 'reun') ? 'o da planilha' : '—') : novo));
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
  ['verde', 'amarelo', 'teto'].forEach(function (k) { if (r[k] !== undefined) n[k] = numero(r[k], 1000, k); });
  if (n.amarelo > n.verde) throw new Invalido('O amarelo precisa começar antes do verde.');
  if (n.teto < 100) throw new Invalido('O teto precisa ser de pelo menos 100%.');
  if (r.tetoPor) n.tetoPor = r.tetoPor === 'total' ? 'total' : 'linha';
  if (r.repetida) n.repetida = r.repetida === 'uma' ? 'uma' : 'todas';
  if (r.feriados) n.feriados = Array.from(new Set((Array.isArray(r.feriados) ? r.feriados : []).filter(function (x) { return /^20\d{2}-\d{2}-\d{2}$/.test(x); }))).sort().slice(0, 100);
  if (JSON.stringify(n) !== JSON.stringify(d.regras)) ev.push('Mudou as regras: verde a partir de ' + n.verde + '%, amarelo de ' + n.amarelo + '%, teto de ' + n.teto + '% ' + (n.tetoPor === 'total' ? 'só no total' : 'em cada linha') +
    ', reunião repetida no dia conta ' + (n.repetida === 'uma' ? 'uma vez' : 'cada uma') + (n.feriados.length ? ', dias sem expediente: ' + n.feriados.join(', ') : ''));
  d.regras = n;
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
    return x;
  });
  const porNome = Object.create(null), vistas = new Set();   // sem protótipo: o nome vem da planilha
  linhas.forEach(function (l) {
    const chave = [norm(l.r), l.c || norm(l.l), l.d].join('|'), n = porNome[l.r] = porNome[l.r] || [0, 0];
    n[0]++;
    if (!vistas.has(chave)) { vistas.add(chave); n[1]++; }
  });
  return { tipo: tipo, mes: p.mes, linhas: linhas, resumo: { arquivo: txt(p.arquivo, 80), linhas: linhas.length, ate: linhas.reduce(function (m, l) { return l.d > m ? l.d : m; }, ''), porNome: porNome } };
}

/** Várias mudanças de uma vez, tudo ou nada: novos (pessoas), pessoas, nomes (nome na planilha → pessoa, '' = não contar),
 *  meses (metas, pesos, realizado...), regras e planilhas. soVazios: não troca o que já estava lançado nos meses. */
async function gravar(corpo, eu) {
  const planilhas = (Array.isArray(corpo.planilhas) ? corpo.planilhas : []).slice(0, 24).map(planilhaLimpa);
  const usuarios = await banco.listar();
  let linhasGravadas = false;
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const a = await lerJson(CAMINHO), d = comUsuarios(completo(a && a.dados), usuarios), ev = [], refs = {};
    const idDe = function (ref) {
      const id = refs[ref] || ref;
      if (!d.pessoas.some(function (p) { return p.id === id; })) throw new Invalido('Pessoa não encontrada no time.');
      return id;
    };
    gravarPessoas(d, corpo, usuarios, refs, ev);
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
    planilhas.forEach(function (p) {
      const antes = (d.planilhas[p.mes] || {})[p.tipo];
      d.planilhas[p.mes] = d.planilhas[p.mes] || {};
      d.planilhas[p.mes][p.tipo] = Object.assign({ em: new Date().toISOString(), por: eu.nome }, p.resumo);
      ev.push('Subiu a planilha de ' + (p.tipo === 'vendas' ? 'vendas' : 'reuniões') + ' de ' + nomeMes(p.mes) + ': ' + p.resumo.linhas + ' linhas' + (antes ? ' (eram ' + antes.linhas + ')' : ''));
    });
    const guardar = Object.assign({}, d, { pessoas: d.pessoas.map(function (p) { return { id: p.id, nome: p.nome, email: p.email || '', grupo: p.grupo, situacao: p.situacao || 'ativo' }; }) });
    // As linhas só depois de conferir tudo, e antes do resumo: se der erro aqui, o painel continua com os números de antes
    if (!linhasGravadas) for (const p of planilhas) await gravarJson(caminhoLinhas(p.mes, p.tipo), { linhas: p.linhas }, { sobrescrever: true });
    linhasGravadas = true;
    try { await gravarJson(CAMINHO, guardar, { etag: a && a.etag }); }
    catch (e) { if (conflito(e) || !a) continue; throw e; }
    return { painel: paraPainel(d, usuarios), eventos: ev };
  }
  return null;
}

/* ---------- As ações ---------- */
export const ehMetas = function (acao) { return /^metas-(ler|gravar|minhas|linhas)$/.test(acao || ''); };

/** anotar(textos): grava no registro de acessos (o controle.js passa a função, trocada nos testes). */
export async function metas(request, corpo, anotar) {
  const acao = corpo.acao, gestao = acao === 'metas-ler' || acao === 'metas-gravar';
  const eu = await (gestao ? exigir(request, corpo, 'gestao') : exigir(request, corpo, 'hub.controle', 'gestao'));
  if (eu instanceof Response) return eu;
  try {
    if (acao === 'metas-gravar') {
      const r = await gravar(corpo, eu);
      if (!r) return resposta(409, { erro: 'Muita gente salvando ao mesmo tempo. Tente de novo.' });
      // Muitas mudanças de uma vez (as metas do time inteiro): as primeiras por extenso e o total
      const ev = r.eventos;
      if (ev.length) anotar(eu, ev.length > 40 ? ev.slice(0, 39).concat('Mais ' + (ev.length - 39) + ' mudanças nas metas do time') : ev);
      return resposta(200, r.painel);
    }
    const a = await lerJson(CAMINHO), d = completo(a && a.dados);
    if (acao === 'metas-ler') {
      const usuarios = await banco.listar();
      return resposta(200, paraPainel(comUsuarios(d, usuarios), usuarios));
    }
    const minha = pessoaDe(d, eu);
    if (acao === 'metas-minhas') {
      const meses = {}, ate = {};
      if (minha) todosOsMeses(d).forEach(function (m) { const r = doMes(d, m)[minha.id]; if (r) { meses[m] = r; ate[m] = ateDe(d, m); } });
      return resposta(200, { pessoa: minha && { id: minha.id, nome: minha.nome, grupo: minha.grupo }, meses: meses, ate: ate, regras: d.regras, hoje: diaDe() });
    }
    // metas-linhas: as da própria pessoa; as de outra, só a gestão
    const id = corpo.id && pode(eu, 'gestao') ? corpo.id : minha && minha.id;
    if (!mesOk(corpo.mes) || !id || (corpo.id && corpo.id !== id)) return resposta(400, { erro: 'Não achei essa pessoa no time.' });
    const saida = {};
    for (const tipo of Object.keys(DA_PLANILHA)) {
      const f = await lerJson(caminhoLinhas(corpo.mes, tipo));
      saida[tipo] = (f ? f.dados.linhas : []).filter(function (l) { return d.nomes[norm(l.r)] === id; })
        .map(function (l) { return { c: l.c, l: l.l, d: l.d, x: l.x }; }).sort(function (x, y) { return x.d.localeCompare(y.d) || x.l.localeCompare(y.l); });
    }
    return resposta(200, saida);
  } catch (e) {
    if (e instanceof Invalido) return resposta(400, { erro: e.message });
    console.error(e);
    return resposta(502, { erro: acao === 'metas-gravar' ? 'Não consegui salvar agora. Tente de novo.' : 'Não consegui ler as metas agora. Tente de novo.' });
  }
}
