// Calculadora de metas: as contas, a leitura das planilhas e o desenho, iguais no Controle do hub (a de cada um,
// só para ver) e no Painel de gestão (a de todos). Carregue depois do precos.js (CTL_LINHAS) e com o metas.css.
//   RMMetas.calcular(reg, mes, ctx, sim)   o resultado do mês; ctx = { regras, hoje, ate } e reg = o mês da pessoa (api/_metas.js)
//   RMMetas.grupo(lista)                   média, projeção, situação e soma por indicador de um grupo (tela e relatório do painel)
//   RMMetas.montar(el, o)                  a calculadora na página (com o simulador)
//   RMMetas.evolucao(o)                    média, melhor mês e o histórico por indicador
//   RMMetas.lerPlanilha(tabela, o)         linhas do Excel (listas de células) → vendas, reuniões ou IA, separadas por mês
// Testes em testes/metas.test.js.
const RMMetas = (function () {
  'use strict';
  const LINHAS = CTL_LINHAS.map(function (l) { return { k: l.k, nome: l.nome, peso: Math.round(l.peso * 100) }; });
  const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  // linha: como se chama cada linha da planilha; um/varios: como aparece na calculadora
  const PLANILHAS = { vendas: { nome: 'Vendas', k: 'novas', um: 'loja', varios: 'lojas', linha: ['venda', 'vendas'] }, reunioes: { nome: 'Reuniões', k: 'reun', um: 'reunião', varios: 'reuniões', linha: ['reunião', 'reuniões'] },
    ia: { nome: 'IA', k: 'ia', um: 'contratação', varios: 'contratações', linha: ['contratação', 'contratações'] } };
  /** Qual das contagens do porNome de cada planilha vale, pelas regras (igual ao "qual" do api/_metas.js). */
  const qual = function (tipo, regras) { return tipo === 'reunioes' ? (regras.repetida === 'uma' ? 1 : 0) : tipo === 'ia' ? { sempre: 0, mes: 1, nunca: 2 }[regras.iaCancelada] : 0; };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  const n1 = function (v) { return Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }); };
  const pct = function (v, d) { return Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) + '%'; };
  const pts = function (v) { return n1(v) + (n1(v) === '1' ? ' pt' : ' pts'); };
  const nomeMes = function (m) { return MESES[+m.slice(5) - 1] + '/' + m.slice(0, 4); };
  const mesCurto = function (m) { return MESES[+m.slice(5) - 1]; };
  const dia = function (d) { return d ? d.slice(8, 10) + '/' + d.slice(5, 7) : ''; };
  const media = function (l) { return l.length ? l.reduce(function (a, b) { return a + b; }, 0) / l.length : null; };
  const lista = function (l) { return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]; };
  const somaMes = function (m, n) { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

  /* ---------- Dias úteis ---------- */
  /** Feriados nacionais do ano (a Sexta-feira Santa anda com a Páscoa). Outros dias sem expediente: nas Regras. */
  function feriados(ano) {
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const pascoa = Date.UTC(ano, Math.floor((h + l - 7 * m + 114) / 31) - 1, (h + l - 7 * m + 114) % 31 + 1);
    return ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map(function (x) { return ano + '-' + x; })
      .concat(new Date(pascoa - 2 * 864e5).toISOString().slice(0, 10));
  }
  /** Dias úteis do mês: t no total, p até o dia "ate" (contando ele) e f os que faltam. */
  function dias(mes, ate, extras) {
    const ano = +mes.slice(0, 4), m = +mes.slice(5), fora = feriados(ano).concat(extras || []), fim = new Date(Date.UTC(ano, m, 0)).getUTCDate();
    let t = 0, p = 0;
    for (let i = 1; i <= fim; i++) {
      const x = new Date(Date.UTC(ano, m - 1, i)), s = x.toISOString().slice(0, 10), w = x.getUTCDay();
      if (w && w < 6 && fora.indexOf(s) === -1) { t++; if (s <= ate) p++; }
    }
    return { t: t, p: p, f: t - p };
  }

  /* ---------- A conta ---------- */
  // % realizado = realizado ÷ meta; % do total = % realizado (até o limite da linha, se ela tem) × peso; o mês é a soma, sem limite.
  // Dias ausentes (férias, entrada no meio do mês) diminuem a meta na mesma proporção.
  function conta(reg, reais, regras, uteis) {
    const fator = Math.max(0, 1 - (reg.aus || 0) / (uteis || 1));
    const ls = LINHAS.map(function (l) {
      const cheia = reg.meta[l.k] || 0, meta = cheia ? Math.max(1, Math.round(cheia * fator)) : 0, real = reais[l.k] || 0, peso = reg.pesos[l.k] || 0;
      const p = meta ? real / meta * 100 : 0, teto = regras.tetos[l.k] || 0, vai = teto ? Math.min(p, teto) : p;
      return { k: l.k, nome: l.nome, meta: meta, cheia: cheia, real: real, peso: peso, pct: p, corte: vai < p ? teto : 0, pts: vai * peso / 100,
        vale: meta ? peso / meta : 0, falta: Math.max(0, meta - real) };
    }).filter(function (l) { return l.peso; });   // peso 0: a pessoa não tem esse indicador
    return { ls: ls, total: ls.reduce(function (s, l) { return s + l.pts; }, 0) };
  }
  /** Tira um indicador da pessoa (peso 0) ou põe de volta (peso padrão); os outros dividem a diferença na proporção de
   *  cada um, e a soma dá sempre 100. null: é o único que ela tem. */
  function trocarLinha(pesos, k, fora) {
    const outros = LINHAS.filter(function (l) { return l.k !== k && pesos[l.k]; }), soma = outros.reduce(function (s, l) { return s + pesos[l.k]; }, 0), o = {};
    if (!soma) return null;
    LINHAS.forEach(function (l) { o[l.k] = 0; });
    o[k] = fora ? 0 : LINHAS.find(function (l) { return l.k === k; }).peso;
    outros.forEach(function (l) { o[l.k] = Math.round(pesos[l.k] * (100 - o[k]) / soma * 100) / 100; });
    const maior = outros.slice().sort(function (a, b) { return o[b.k] - o[a.k]; })[0].k;   // o que sobrar do arredondamento
    o[maior] = Math.round((o[maior] + 100 - LINHAS.reduce(function (s, l) { return s + o[l.k]; }, 0)) * 100) / 100;
    return o;
  }
  const faixa = function (v, regras) { return v >= regras.verde - 1e-6 ? 'ok' : v >= regras.amarelo - 1e-6 ? 'md' : 'no'; };

  /** O mês de uma pessoa. No mês em andamento, a cor segue a projeção: o realizado no ritmo dos dias úteis até onde
   *  vão os dados de cada linha (a data da planilha, não a de hoje: planilha de sexta não derruba o ritmo na terça).
   *  A IA fica fora disso: são poucas por mês, e a última contratação não diz até quando a planilha foi atualizada. */
  function calcular(reg, mes, ctx, sim) {
    const R = ctx.regras, ate = (ctx.ate || {})[mes] || {}, atual = ctx.hoje.slice(0, 7);
    const dados = Object.keys(ate).filter(function (k) { return k !== 'ia'; }).map(function (k) { return ate[k]; }).filter(Boolean).sort().pop() || ctx.hoje;
    const c = { mes: mes, aberto: mes >= atual, d: dias(mes, dados, R.feriados), dados: dados, tem: false };
    const reais = Object.assign({}, reg.real, sim || {});
    Object.assign(c, conta(reg, reais, R, c.d.t));
    c.tem = c.ls.some(function (l) { return l.meta && l.peso; });
    c.proj = c;
    // Mês em andamento sem planilha e sem nada lançado: ainda não dá para dizer se está no ritmo
    c.vazio = c.aberto && !Object.keys(reg.lido || {}).some(function (k) { return k !== 'ia'; }) && !LINHAS.some(function (l) { return reais[l.k]; });
    if (c.aberto) {
      const no = {}; let da = c.d.p > 0 && !c.vazio;
      LINHAS.forEach(function (l) {
        const d = l.k !== 'ia' && ate[l.k] && (reg.ajuste || {})[l.k] === undefined ? dias(mes, ate[l.k], R.feriados) : c.d;
        if (!d.p) da = false;
        no[l.k] = d.p ? (reais[l.k] || 0) * d.t / d.p : 0;
      });
      c.proj = da ? conta(reg, no, R, c.d.t) : null;
    }
    c.st = !c.tem || !c.proj ? 'nd' : faixa(c.proj.total, R);
    c.ls.forEach(function (l, i) { l.proj = c.proj ? c.proj.ls[i].pct : null; l.st = !l.meta || !c.proj ? 'nd' : faixa(l.proj, R); });
    return c;
  }
  const rotulo = function (c) {
    if (!c.tem) return 'sem meta';
    return c.aberto ? { ok: 'no ritmo da meta', md: 'perto do ritmo', no: 'abaixo do ritmo', nd: 'aguardando dados' }[c.st] : { ok: 'meta batida', md: 'quase lá', no: 'abaixo da meta' }[c.st];
  };
  const etiqueta = function (c) { return '<span class="mt-tag t-' + c.st + '">' + rotulo(c) + '</span>'; };

  /** Os números de um grupo de comerciais no mês: a tela e o relatório do painel usam estes. l = [{ c: o calcular() da pessoa, ou null, reg }].
   *  Na média entra só quem tem meta: n de time. st = quantos em cada situação. ls = por indicador, a soma de quem tem aquela meta (real, meta,
   *  pct e falta), a média do % de cada um (media), quantos têm (n) e o que fez quem não tem (fora: não entra em conta nenhuma). */
  function grupo(l) {
    const x = l.filter(function (y) { return y.c && y.c.tem; }), pr = x.filter(function (y) { return y.c.proj; }), st = { ok: 0, md: 0, no: 0, nd: 0 };
    x.forEach(function (y) { st[y.c.st]++; });
    return { time: l.length, n: x.length, vazio: x.every(function (y) { return y.c.vazio; }), media: media(x.map(function (y) { return y.c.total; })), proj: media(pr.map(function (y) { return y.c.proj.total; })), st: st,
      ls: LINHAS.map(function (k) {
        const o = { k: k.k, nome: k.nome, n: 0, real: 0, meta: 0, fora: 0 }, ps = [];
        l.forEach(function (y) {
          const z = y.c && y.c.ls.find(function (w) { return w.k === k.k; });
          if (z && z.meta) { o.n++; o.real += z.real; o.meta += z.meta; ps.push(z.pct); } else if (y.reg) o.fora += y.reg.real[k.k] || 0;
        });
        return Object.assign(o, { pct: o.meta ? o.real / o.meta * 100 : null, falta: Math.max(0, o.meta - o.real), media: media(ps) });
      }) };
  }

  /** Texto curto para mandar à pessoa. */
  function resumo(nome, c) {
    const f = c.ls.filter(function (l) { return l.falta > 0 && l.peso; }), top = f.slice().sort(function (a, b) { return b.vale - a.vale; })[0];
    return 'Oi, ' + String(nome).split(' ')[0] + '! ' + (c.aberto ? 'Parcial' : 'Fechamento') + ' de ' + nomeMes(c.mes) + ': ' + pct(c.total) + ' da meta.\n' +
      (!f.length ? 'Todos os indicadores bateram a meta. Parabéns!' :
        (c.aberto ? 'Faltam ' : 'Faltaram ') + lista(f.map(function (l) { return n1(l.falta) + ' em ' + l.nome; })) + '.' +
        (c.aberto && c.d.f ? '\nRestam ' + c.d.f + ' dias úteis. Maior impacto: cada entrega em ' + top.nome + ' soma ' + pts(top.vale) + '.' : ''));
  }

  /* ---------- Desenho ---------- */
  const ESCALA = 150;   // até onde vão o medidor e as barras; quem passa disso estica o medidor (a barra fica cheia)
  function medidor(c) {
    const T = Math.max(ESCALA, Math.ceil(c.total / 50) * 50), cx = 170, cy = 165, r = 125, w = 34;
    const pt = function (v, R) { const a = Math.PI * (1 - Math.min(v, T) / T); return [cx + R * Math.cos(a), cy - R * Math.sin(a)]; };
    const arco = function (v) { return 'M' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 0 1 ' + pt(v, r).join(' '); };
    const a = pt(100, r - w / 2 - 4), b = pt(100, r + w / 2 + 4), t = pt(100, r + w / 2 + 13);
    return '<svg class="mt-medidor" viewBox="0 0 340 192" role="img" aria-label="Resultado de ' + pct(c.total, 1) + '">' +
      '<path d="' + arco(T) + '" fill="none" stroke="var(--mt-trilho)" stroke-width="' + w + '"/>' +
      (c.total > 0 ? '<path d="' + arco(c.total) + '" fill="none" stroke="var(--mt-' + c.st + ')" stroke-width="' + w + '"/>' : '') +
      '<path d="M' + a.join(' ') + 'L' + b.join(' ') + '" stroke="var(--text-heading)" stroke-width="2"/><text x="' + t[0] + '" y="' + t[1] + '" text-anchor="' + (T > 200 ? 'end' : T === 200 ? 'middle' : 'start') + '">100%</text>' +
      '<text class="mt-medidor-v" x="' + cx + '" y="' + (cy - 8) + '" text-anchor="middle">' + pct(c.total, 1) + '</text>' +
      '<text x="' + (cx - r) + '" y="' + (cy + 20) + '" text-anchor="middle">0%</text>' + '<text x="' + (cx + r) + '" y="' + (cy + 20) + '" text-anchor="middle">' + n1(T) + '%</text></svg>';
  }
  /** Barra fina de 0 a 150%, com a marca nos 100%. */
  function barra(v, st) {
    const T = ESCALA;
    return '<div class="mt-barra"><i class="f-' + st + '" style="width:' + Math.min(v, T) / T * 100 + '%"></i><b style="left:calc(' + 100 / T * 100 + '% - 1px)"></b></div>';
  }
  const celula = function (st, a, b, dica) { return '<td><div class="mt-cel t-' + st + '" tabindex="0" data-dica="' + esc(dica) + '">' + a + (b ? '<small>' + b + '</small>' : '') + '</div></td>'; };

  /** Mês a mês, por indicador. o = { meses: { mes: reg }, ctx, max } */
  function historico(o) {
    const ms = Object.keys(o.meses).sort().slice(-(o.max || 6)), cs = ms.map(function (m) { return calcular(o.meses[m], m, o.ctx); });
    const linhas = LINHAS.filter(function (l) { return cs.some(function (c) { return c.ls.some(function (x) { return x.k === l.k; }); }); });
    return '<div class="mt-rola"><table class="mt-calor"><thead><tr><th></th>' + ms.map(function (m, i) { return '<th>' + mesCurto(m) + (cs[i].aberto ? '<br>em andamento' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      linhas.map(function (l) {
        return '<tr><td>' + esc(l.nome) + '</td>' + cs.map(function (c) {
          const x = c.ls.find(function (y) { return y.k === l.k; });
          if (!x) return '<td></td>';
          return celula(x.st, x.meta ? pct(x.pct) : '–', n1(x.real) + '/' + x.meta, l.nome + ' · ' + nomeMes(c.mes) + '\n' + n1(x.real) + ' de ' + x.meta + '\nPeso no mês: ' + n1(x.peso) + '%' + (c.aberto && x.proj != null ? '\nProjeção: ' + pct(x.proj) : ''));
        }).join('') + '</tr>';
      }).join('') +
      '<tr><td>Total</td>' + cs.map(function (c) { return celula(c.st, c.tem ? pct(c.total) : '–', 'total', nomeMes(c.mes) + '\n' + rotulo(c) + (c.aberto && c.proj ? '\nProjeção: ' + pct(c.proj.total) : '')); }).join('') + '</tr></tbody></table></div>' + legenda(o.ctx.regras);
  }
  const legenda = function (R) { return '<p class="mt-sub mt-legenda">Verde a partir de ' + n1(R.verde) + '%, amarelo a partir de ' + n1(R.amarelo) + '%. No mês em andamento, a cor segue a projeção pelo ritmo.</p>'; };

  const kpi = function (l, v, s, grupo) { return '<div class="mt-card"><div class="mt-kl">' + (grupo ? '<i class="mt-ponto ' + grupo + '"></i>' : '') + esc(l) + '</div><div class="mt-kv">' + v + '</div><div class="mt-sub">' + s + '</div></div>'; };
  /** A evolução da pessoa: média, melhor mês, metas batidas (a partir de dois meses fechados) e o mês a mês. '' com um mês só. */
  function evolucao(o) {
    const cs = Object.keys(o.meses).sort().map(function (m) { return calcular(o.meses[m], m, o.ctx); }).filter(function (c) { return c.tem; });
    const fech = cs.filter(function (c) { return !c.aberto; }), u = fech.slice(-3), melhor = fech.slice().sort(function (a, b) { return b.total - a.total; })[0];
    if (cs.length < 2) return '';
    const m = {}; cs.forEach(function (c) { m[c.mes] = o.meses[c.mes]; });
    const val = function (l) { return l.map(function (c) { return c.total; }); };
    return (fech.length > 1 ? '<div class="mt-g mt-g3 mt-kpis">' + kpi('Média de ' + u.length + ' meses', pct(media(val(u)), 1), u.map(function (c) { return mesCurto(c.mes); }).join(', ') + (fech.length > 3 ? ' · geral ' + pct(media(val(fech)), 1) : '')) +
      kpi('Melhor mês', pct(melhor.total, 1), nomeMes(melhor.mes)) + kpi('Meta batida', String(fech.filter(function (c) { return c.st === 'ok'; }).length), 'de ' + fech.length + ' meses fechados') + '</div>' : '') +
      '<section class="mt-card"><h2>Histórico por indicador</h2><div class="mt-sub mt-espaco">% realizado e, embaixo, realizado / meta de cada mês</div>' + historico({ meses: m, ctx: o.ctx }) + '</section>';
  }

  /** Você e a média do time, dia a dia, em linha. c = o "comp" do api/_metas.js: { dias, eu, time, n, semDia }. */
  function comparacao(c) {
    const f = c.dias.length - 1, dif = Math.round((c.eu[f] - c.time[f]) * 10) / 10;
    return '<section class="mt-card mt-solta"><div class="mt-topo"><div><h2>Você e a média do time</h2><div class="mt-sub">Resultado acumulado no mês, até ' + dia(c.dias[f]) + ' · média de ' + c.n + ' comerciais, com você</div></div>' +
      '<span class="mt-tag ' + (dif > 0 ? 't-ok' : dif < 0 ? 't-no' : 't-nd') + '">' + (dif ? n1(Math.abs(dif)) + (Math.abs(dif) === 1 ? ' ponto ' : ' pontos ') + (dif > 0 ? 'acima' : 'abaixo') + ' da média' : 'igual à média') + '</span></div>' +
      '<div class="mt-chaves"><span><i></i>Você <b>' + pct(c.eu[f], 1) + '</b></span><span><i class="time"></i>Média do time <b>' + pct(c.time[f], 1) + '</b></span></div><div class="mt-graf" data-graf></div>' +
      (c.semDia ? '<p class="mt-sub mt-legenda">Renovações e números lançados à mão não têm dia: entram no último ponto.</p>' : '') + '</section>';
  }
  function linhasDoTime(c, larg) {
    const W = Math.max(260, larg), H = 240, E = 44, D = 14, C = 12, B = 28, f = c.dias.length - 1, mx = Math.max(50, Math.ceil(Math.max.apply(null, c.eu.concat(c.time)) / 25) * 25), passo = mx > 150 ? 50 : 25;
    const X = function (i) { return f ? E + 8 + (W - E - D - 8) * i / f : (E + W - D) / 2; }, Y = function (v) { return C + (H - C - B) * (1 - v / mx); }, cada = Math.max(1, Math.ceil((f + 1) * 46 / (W - E - D)));
    let s = '';
    for (let g = 0; g <= mx; g += passo) s += '<path d="M' + E + ' ' + Y(g) + 'H' + (W - D) + '" stroke="var(--border)"/><text x="' + (E - 8) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + g + '%</text>';
    [[c.time, 'var(--mt-nd)'], [c.eu, 'var(--mt-int)']].forEach(function (l) {
      s += '<path d="M' + l[0].map(function (v, i) { return X(i) + ' ' + Y(v); }).join('L') + '" fill="none" stroke="' + l[1] + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="' + X(f) + '" cy="' + Y(l[0][f]) + '" r="4.5" fill="' + l[1] + '" stroke="var(--bg-card)" stroke-width="2"/>';
    });
    c.dias.forEach(function (d, i) {
      const l = f ? (W - E - D - 8) / f : W - E - D;
      if ((f - i) % cada === 0) s += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="' + (i === f && f ? 'end' : 'middle') + '"' + (i === f && f ? ' dx="' + D + '"' : '') + '>' + dia(d) + '</text>';
      s += '<rect x="' + (X(i) - l / 2) + '" y="0" width="' + l + '" height="' + H + '" fill="transparent" data-dica="' + esc('Até ' + dia(d) + '\n' + pct(c.eu[i], 1) + '  Você\n' + pct(c.time[i], 1) + '  Média do time') + '"/>';
    });
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc('Você: ' + pct(c.eu[f], 1) + '. Média do time: ' + pct(c.time[f], 1)) + '">' + s + '</svg>';
  }

  /** De onde vieram os números do mês, em palavras. */
  function fonte(ate) {
    const o = [];
    if (ate && ate.novas) o.push('Vendas até ' + dia(ate.novas));
    if (ate && ate.reun) o.push('Reuniões até ' + dia(ate.reun));
    if (ate && ate.ia) o.push('IA até ' + dia(ate.ia));
    return o.join(' · ') || 'Ainda sem planilha neste mês';
  }

  /** A calculadora. o = { reg, mes, ctx, sub, linhas: () => Promise<{ vendas, reunioes, ia }>, propria: a pessoa digitou (antes do painel),
   *  comp: a comparação com a média do time (só no Controle), linha: (k, fora) => tirar ou pôr de volta um indicador (só no painel), seguinte: { mes, pesos } do mês que vem } */
  function montar(el, o) {
    const R = o.ctx.regras, ate = (o.ctx.ate || {})[o.mes] || {}, of = calcular(o.reg, o.mes, o.ctx), lido = o.reg.lido || {}, ajuste = o.reg.ajuste || {};
    const tem = function (k) { return of.ls.some(function (l) { return l.k === k; }); }, sem = LINHAS.filter(function (l) { return !tem(l.k); });
    const doDele = {}; Object.keys(ate).forEach(function (k) { if (tem(k)) doDele[k] = ate[k]; });
    const aMao = ['ia', 'renov'].filter(function (k) { return tem(k) && lido[k] === undefined; });   // a gestão lança
    /** O que muda nos indicadores da pessoa no mês seguinte. */
    const noSeguinte = function () {
      const s = o.seguinte, nomes = function (l) { return lista(l.map(function (x) { return x.nome; })); };
      if (!s) return '';
      const volta = sem.filter(function (l) { return s.pesos[l.k]; }), sai = LINHAS.filter(function (l) { return tem(l.k) && !s.pesos[l.k]; });
      return 'Em ' + nomeMes(s.mes) + (volta.length || sai.length ? ' ' + [volta.length && (volta.length > 1 ? 'voltam ' : 'volta ') + nomes(volta), sai.length && (sai.length > 1 ? 'saem ' : 'sai ') + nomes(sai)].filter(Boolean).join(' e ') : ' continua assim') + '.';
    };
    // "Renovações e Reuniões contam até 150%"
    const comLimite = {}; LINHAS.forEach(function (l) { const t = R.tetos[l.k]; if (t && tem(l.k)) (comLimite[t] = comLimite[t] || []).push(l.nome); });
    const limites = Object.keys(comLimite).map(function (t) { return ' · ' + lista(comLimite[t]) + (comLimite[t].length > 1 || /s$/.test(comLimite[t][0]) ? ' contam' : ' conta') + ' até ' + n1(t) + '%'; }).join('');
    let sim = null, aberta = '';

    const partes = function () {
      const c = sim ? calcular(o.reg, o.mes, o.ctx, sim) : of, f = c.ls.filter(function (l) { return l.falta > 0 && l.peso; }).sort(function (a, b) { return b.vale - a.vale; });
      const top = f[0], fim = f[f.length - 1], p = {}, soma = c.ls.reduce(function (s, l) { return s + l.peso; }, 0);
      c.ls.forEach(function (l) { p['p-' + l.k] = '<b>' + (l.meta ? pct(l.pct) : 'sem meta') + '</b>' + (l.corte ? '<small>conta ' + n1(l.corte) + '%</small>' : ''); p['t-' + l.k] = pct(l.pts, 1); });
      p.total = pct(c.total, 1);
      p.obs = (sim ? '<div class="mt-dica">Oficial <b>' + pct(of.total, 1) + '</b> → simulado <b>' + pct(c.total, 1) + '</b> (' + (c.total >= of.total ? '+' : '−') + n1(Math.abs(c.total - of.total)) + ' pontos)</div>' : '') +
        (Math.abs(soma - 100) > 0.01 ? '<div class="mt-dica">Os pesos deste mês somam ' + n1(soma) + '%, e não 100%.</div>' : '') +
        (o.reg.aus ? '<p class="mt-sub mt-legenda">Meta proporcional: ' + n1(o.reg.aus) + (o.reg.aus === 1 ? ' dia útil' : ' dias úteis') + ' de ausência no mês.</p>' : '');
      p.medidor = medidor(c) + '<div class="mt-centro">' + etiqueta(c) + '</div>';
      p.falta = f.length ? f.map(function (l) { return '<div class="mt-lin"><span>' + esc(l.nome) + '</span><b>' + n1(l.falta) + ' <small>= ' + pts(l.falta * l.vale) + '</small></b></div>'; }).join('') +
        (c.aberto ? '<div class="mt-dica"><b>Onde focar:</b> cada entrega em ' + esc(top.nome) + ' soma ' + pts(top.vale) + (fim !== top && top.vale / fim.vale >= 1.5 ? ', o mesmo que ' + n1(top.vale / fim.vale) + ' em ' + esc(fim.nome) : '') + '.</div>' : '')
        : '<div class="mt-dica">' + (c.tem ? 'Tudo entregue: todos os indicadores em 100% ou mais.' : 'As metas deste mês ainda não foram lançadas.') + '</div>';
      p.ritmo = c.aberto
        ? '<div class="mt-sub">' + c.d.p + ' de ' + c.d.t + ' dias úteis corridos (dados até ' + dia(c.dados) + ')</div><div class="mt-v">' + (c.proj && c.tem ? pct(c.proj.total) : '–') + '</div><div class="mt-sub mt-espaco">projeção de fechamento mantendo o ritmo</div>' +
          '<div class="mt-lin"><span>Esperado até aqui</span><b>' + pct(c.d.t ? c.d.p / c.d.t * 100 : 0) + '</b></div><div class="mt-lin"><span>Realizado até aqui</span><b>' + pct(c.total) + '</b></div>' +
          (c.d.f && f.length ? '<div class="mt-lin"><span>Precisa por dia útil</span><b>' + f.map(function (l) { return n1(l.falta / c.d.f) + ' ' + esc(l.nome); }).join('<br>') + '</b></div>' : '')
        : '<div class="mt-sub">Mês fechado</div><div class="mt-v">' + pct(c.total) + '</div><div class="mt-sub">resultado final</div>';
      return { p: p, c: c };
    };

    const botao = function (tipo) {
      const P = PLANILHAS[tipo], n = lido[P.k];
      if (!tem(P.k)) return '';
      if (n === undefined) return '<div class="mt-lin"><span>' + P.nome + '</span><b>' + (ajuste[P.k] === undefined ? 'sem planilha' : 'lançadas pela gestão') + '</b></div>';
      return '<div class="mt-lin"><span>' + P.nome + ' até ' + dia(ate[P.k]) + '</span>' + (n ? '<button type="button" class="mt-ver" data-mt="ver" data-tipo="' + tipo + '" aria-expanded="' + (aberta === tipo) + '">' + n + ' ' + (n === 1 ? P.um : P.varios) + '</button>' : '<b>nenhuma</b>') + '</div>';
    };
    // O gráfico acompanha a largura do cartão (menu recolhido, celular virado, aba que só agora apareceu)
    const tracar = function () {
      const g = el.querySelector('[data-graf]');
      if (g && g.clientWidth && g.dataset.w !== String(g.clientWidth)) { g.dataset.w = g.clientWidth; g.innerHTML = linhasDoTime(o.comp, g.clientWidth); }
    };
    if (el.mtOlho) el.mtOlho.disconnect();
    el.mtOlho = o.comp && window.ResizeObserver ? new ResizeObserver(tracar) : null;
    if (el.mtOlho) el.mtOlho.observe(el);
    const desenhar = function () {
      const x = partes(), c = x.c, L = function (k) { return '<div data-vivo="' + k + '">' + x.p[k] + '</div>'; }, S = function (k) { return '<span data-vivo="' + k + '">' + x.p[k] + '</span>'; };
      el.classList.add('mt');
      el.innerHTML = '<div class="mt-g mt-g2"><section class="mt-card' + (sim ? ' sim' : '') + '"><div class="mt-topo"><div><h2>Indicadores de ' + nomeMes(o.mes) + '</h2><div class="mt-sub">' + (sim ? 'Simulação: os números oficiais não mudam.' : esc(o.sub || (Object.keys(doDele).length || !Object.keys(ajuste).length ? fonte(doDele) : 'Realizado lançado pela gestão'))) + '</div></div>' +
          '<div class="mt-botoes"><span class="mt-tag ' + (sim ? 't-md' : c.aberto ? 't-nd' : 't-ok') + '">' + (sim ? 'simulação' : c.aberto ? 'em andamento' : 'mês fechado') + '</span>' +
          (of.tem ? '<button type="button" class="mt-b' + (sim ? ' on' : '') + '" data-mt="sim">' + (sim ? 'Voltar ao oficial' : 'Simular resultado') + '</button>' : '') + '</div></div>' +
        '<div class="mt-rola"><table class="mt-tab"><thead><tr><th>Indicador</th><th>Meta</th><th>Realizado</th><th>% realizado</th><th class="mt-vale">Cada um vale</th><th>% do total</th></tr></thead><tbody>' +
        c.ls.map(function (l) {
          return '<tr><td>' + esc(l.nome) + '<small>peso ' + n1(l.peso) + '%' + (o.linha && !sim && c.ls.length > 1 ? ' · <button type="button" class="mt-tira" data-mt="tirar" data-k="' + l.k + '" aria-label="Tirar ' + esc(l.nome) + ' desta calculadora">tirar</button>' : '') + '</small></td><td>' + (l.meta || '–') + (l.meta !== l.cheia ? '<small>de ' + n1(l.cheia) + '</small>' : '') + '</td><td>' +
            (sim ? '<span class="mt-passo"><button type="button" data-mt="menos" data-k="' + l.k + '" aria-label="Diminuir ' + esc(l.nome) + '">−</button><input type="number" min="0" data-sim="' + l.k + '" value="' + l.real + '" aria-label="Realizado em ' + esc(l.nome) + '"/><button type="button" data-mt="mais" data-k="' + l.k + '" aria-label="Aumentar ' + esc(l.nome) + '">+</button></span>'
              : n1(l.real) + (lido[l.k] !== undefined && ajuste[l.k] !== undefined && ajuste[l.k] !== lido[l.k] ? '<small class="mt-quebra">ajustado · planilha ' + lido[l.k] + '</small>' : '')) +
            '</td><td>' + S('p-' + l.k) + '</td><td class="mt-vale">' + (l.meta ? pts(l.vale) : '–') + '</td><td>' + S('t-' + l.k) + '</td></tr>';
        }).join('') +
        '<tr class="mt-tot"><td colspan="2">Realizado mensal</td><td colspan="2"></td><td class="mt-vale"></td><td>' + S('total') + '</td></tr></tbody></table></div>' +
        (o.linha && !sim && (sem.length || /(volta|voltam|sai|saem) /.test(noSeguinte())) ? '<div class="mt-fora">' + (sem.length ? '<span>Fora desta calculadora:</span>' : '') + sem.map(function (l) { return '<button type="button" class="mt-b" data-mt="por" data-k="' + l.k + '" aria-label="Colocar ' + esc(l.nome) + ' de volta">+ ' + esc(l.nome) + '</button>'; }).join('') + '<span class="mt-sub">' + noSeguinte() + '</span></div>' : '') + L('obs') + '</section>' +
        '<section class="mt-card"><h2>Resultado do mês</h2><div class="mt-sub mt-espaco">A marca indica 100% da meta' + limites + '</div>' + L('medidor') + '</section></div>' + (o.comp ? comparacao(o.comp) : '') +
        '<div class="mt-g mt-g3"><section class="mt-card"><h2>' + (c.aberto ? 'Quanto falta' : 'Quanto faltou') + '</h2><div class="mt-sub mt-espaco">Para 100% em cada indicador</div>' + L('falta') + '</section>' +
        '<section class="mt-card"><h2>Ritmo e projeção</h2>' + L('ritmo') + '</section>' +
        '<section class="mt-card"><h2>De onde vêm os números</h2>' + (o.propria ? '<div class="mt-sub">Metas e realizado que você digitou. Quando a gestão lançar as metas deste mês, elas entram no lugar.</div>'
          : '<div class="mt-sub mt-espaco">Clique para conferir uma por uma</div>' + botao('vendas') + botao('reunioes') + (lido.ia === undefined ? '' : botao('ia')) + (aMao.length ? '<div class="mt-lin"><span>' + lista(aMao.map(function (k) { return LINHAS.find(function (l) { return l.k === k; }).nome; })) + '</span><b>pela gestão</b></div>' : '') + '<div data-lista></div>') + '</section></div>';
      tracar();
    };
    const vivo = function () { const p = partes().p; el.querySelectorAll('[data-vivo]').forEach(function (x) { x.innerHTML = p[x.dataset.vivo]; }); };
    const ver = async function (b) {
      const caixa = el.querySelector('[data-lista]'), tipo = b.dataset.tipo;
      aberta = aberta === tipo ? '' : tipo;
      el.querySelectorAll('[data-mt="ver"]').forEach(function (x) { x.setAttribute('aria-expanded', String(x.dataset.tipo === aberta)); });
      if (!aberta) { caixa.innerHTML = ''; return; }
      caixa.innerHTML = '<p class="mt-sub mt-legenda">Carregando…</p>';
      try {
        const l = (await o.linhas())[tipo];
        if (aberta !== tipo) return;   // clicou em outra enquanto carregava
        caixa.innerHTML = '<ul class="mt-lista">' + l.map(function (x) { return '<li><span>' + dia(x.d) + '</span><b>' + esc(x.l || 'Loja ' + x.c) + '</b><small>' + esc([x.c, x.x].filter(Boolean).join(' · ')) + '</small></li>'; }).join('') + '</ul>';
      } catch (e) { caixa.innerHTML = '<p class="mt-sub mt-legenda">' + esc(e.message || 'Não consegui carregar.') + '</p>'; }
    };

    el.onclick = function (e) {
      const b = e.target.closest('[data-mt]');
      if (!b) return;
      if (b.dataset.mt === 'ver') { ver(b); return; }
      if (b.dataset.mt === 'tirar' || b.dataset.mt === 'por') { o.linha(b.dataset.k, b.dataset.mt === 'tirar'); return; }
      if (b.dataset.mt === 'sim') { sim = sim ? null : Object.assign({}, o.reg.real); aberta = ''; desenhar(); el.querySelector('[data-mt="sim"]').focus(); return; }
      const k = b.dataset.k;
      sim[k] = Math.max(0, (sim[k] || 0) + (b.dataset.mt === 'mais' ? 1 : -1));
      el.querySelector('[data-sim="' + k + '"]').value = sim[k];
      vivo();
    };
    el.oninput = function (e) {
      if (!sim || !e.target.dataset.sim) return;
      sim[e.target.dataset.sim] = Math.max(0, parseFloat(e.target.value) || 0);
      vivo();
    };
    desenhar();
  }

  /* ---------- Planilhas (exportação do Power BI e, a de IA, o controle feito à mão) ---------- */
  const TITULOS = {
    c: ['reve cod', 'codigo', 'cod', 'id'], l: ['nome fantasia', 'loja', 'revenda'], r: ['responsavel', 'consultor', 'comercial', 'vendedor', 'representante'],
    dv: ['data venda', 'data da venda'], dr: ['data reuniao', 'data da reuniao'], dc: ['data contratacao', 'data da contratacao'],
    fim: ['data cancelamento', 'data do cancelamento'], sit: ['status ia sdr', 'status ia'], obs: ['observacoes', 'observacao'], plano: ['nome plano', 'plano'], nota: ['nota'], cadastro: ['data cadastro']
  };
  /** Data de uma célula: número do Excel, dd/mm/aaaa ou aaaa-mm-dd. '' se não for data. */
  function dataDe(v) {
    if (v instanceof Date && !isNaN(v)) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    if (typeof v === 'number') return v > 40000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5).toISOString().slice(0, 10) : '';
    const s = String(v == null ? '' : v).trim(), i = s.match(/^(\d{4})-(\d{2})-(\d{2})/), b = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/);
    const r = i ? [i[1], i[2], i[3]] : b ? [b[3].length === 2 ? '20' + b[3] : b[3], b[2].padStart(2, '0'), b[1].padStart(2, '0')] : null;
    return r && +r[1] >= 1 && +r[1] <= 12 && +r[2] >= 1 && +r[2] <= 31 ? r.join('-') : '';
  }
  /** tabela: listas de células, como vêm do Excel. Descobre se é de vendas, de reuniões ou de IA pelos títulos das colunas.
   *  o (só para a de IA): { hoje: 'AAAA-MM-DD', notas: { posição da linha: comentário da célula } }.
   *  Devolve { tipo, meses: { mes: [linhas] }, sem: linhas de loja sem responsável ou sem data, repetidas, filtros,
   *  futuras: linhas de IA com data depois de hoje (data digitada errado), notas: [{ d, l, r, t }] } ou lança erro. */
  function lerPlanilha(tabela, o_) {
    const op = o_ || {};
    let cab = -1, col = {};
    for (let i = 0; i < Math.min(tabela.length, 15) && cab < 0; i++) {
      const t = (tabela[i] || []).map(function (x) { return norm(String(x == null ? '' : x).replace(/_/g, ' ')); }), c = {};
      Object.keys(TITULOS).forEach(function (k) { for (const nome of TITULOS[k]) { const j = t.indexOf(nome); if (j !== -1) { c[k] = j; break; } } });
      if (c.r !== undefined && (c.dv !== undefined || c.dr !== undefined || c.dc !== undefined)) { cab = i; col = c; }
    }
    if (cab < 0) throw new Error('Não reconheci esta planilha. A de vendas precisa das colunas "responsavel" e "data_venda"; a de reuniões, de "responsável" e "data reunião"; a de IA, da aba Controle, com "Representante" e "Data Contratação".');
    const tipo = col.dv !== undefined ? 'vendas' : col.dr !== undefined ? 'reunioes' : 'ia', cd = { vendas: col.dv, reunioes: col.dr, ia: col.dc }[tipo], cx = { vendas: col.plano, reunioes: col.nota, ia: col.sit }[tipo];
    const o = { tipo: tipo, meses: {}, sem: 0, repetidas: 0, filtros: '', futuras: [], notas: [] }, vistas = {};
    const txt = function (l, j) { return j === undefined || l[j] == null ? '' : String(l[j]).replace(/\s+/g, ' ').trim(); };
    tabela.slice(cab + 1).forEach(function (l, i) {
      if (!l || !l.some(function (x) { return x != null && x !== ''; })) return;
      const cheias = l.filter(function (x) { return x != null && x !== ''; });
      if (cheias.length === 1) { if (/^filtros aplicados/i.test(String(cheias[0]))) o.filtros = String(cheias[0]).trim(); return; }   // rodapé do Power BI
      if (/^total/i.test(txt(l, 0)) && !txt(l, col.r)) return;
      const r = txt(l, col.r), d = dataDe(l[cd]);
      if (!r || !d) { o.sem++; return; }
      let x = txt(l, cx);
      if (tipo === 'reunioes') { const n = (x.match(/⭐|★/g) || []).length; x = n ? 'nota ' + n : /^\d/.test(x) ? 'nota ' + x : x; }
      const linha = { c: txt(l, col.c), l: txt(l, col.l), r: r, d: d, x: x }, chave = [norm(r), linha.c || norm(linha.l), d].join('|');
      if (tipo === 'ia') {
        const fim = col.fim === undefined ? '' : dataDe(l[col.fim]), nota = (op.notas || {})[cab + 1 + i];
        // Cancelada: pelo status, pela data ou, com o status por atualizar, por "Cancelado" nas observações
        if (fim || /^cancelad/.test(norm(x)) || /^cancelad[oa]$/.test(norm(txt(l, col.obs)))) { linha.fim = fim || 'sim'; linha.x = 'cancelada' + (fim ? ' em ' + dia(fim) : ', sem data'); }
        else linha.x = norm(x) === 'ativo' ? '' : x.toLowerCase();
        if (op.hoje && d > op.hoje) { o.futuras.push(linha); return; }
        if (nota) o.notas.push({ d: d, l: linha.l, r: r, t: nota });
      }
      if (vistas[chave]) o.repetidas++;
      vistas[chave] = true;
      (o.meses[d.slice(0, 7)] = o.meses[d.slice(0, 7)] || []).push(linha);
    });
    if (!Object.keys(o.meses).length && !o.futuras.length) throw new Error('A planilha não tem nenhuma linha com responsável e data.');
    return o;
  }

  /** Quem é "LARA - RECIFE PE" no time? Devolve { id, certo }: certo quando um nome cabe no outro (Lara Recife);
   *  só o primeiro nome igual é um palpite para a gestão confirmar. Dois candidatos: { id: undefined }, a gestão escolhe.
   *  null: não tem ninguém com esse primeiro nome no time (é gente nova). */
  function sugerir(nome, pessoas) {
    const partes = function (s) { return norm(s).split(/[^a-z0-9]+/).filter(function (x) { return x.length > 1 && ['de', 'da', 'do', 'das', 'dos'].indexOf(x) === -1; }); };
    const a = partes(nome), cabe = function (x, y) { return x.every(function (t) { return y.indexOf(t) !== -1; }); };
    const mesmos = pessoas.filter(function (p) { return a.length && partes(p.nome)[0] === a[0]; });
    const iguais = mesmos.filter(function (p) { return partes(p.nome).join(' ') === a.join(' '); });
    if (iguais.length === 1) return { id: iguais[0].id, certo: true };
    const certos = mesmos.filter(function (p) { const b = partes(p.nome); return cabe(a, b) || cabe(b, a); });
    if (certos.length === 1) return { id: certos[0].id, certo: true };
    if (mesmos.length) return { id: mesmos.length === 1 ? mesmos[0].id : undefined, certo: false };
    // Apelido: "Leo" (Leonardo) ou "Malu" (Maria Lucia). Também só palpite
    const curto = function (c, l) {
      const x = c[0], y = l[0];
      if (x.length < 3 || (c.length > 1 && l.length > 1 && !c.slice(1).some(function (t) { return l.indexOf(t) !== -1; }))) return false;
      return y.indexOf(x) === 0 || (c.length === 1 && l.length > 1 && [2, 3].some(function (n) { return x.length - n >= 2 && x === y.slice(0, n) + l[1].slice(0, x.length - n); }));
    };
    const ap = pessoas.filter(function (p) { const b = partes(p.nome); return a.length && b.length && (curto(a, b) || curto(b, a)); });
    return ap.length ? { id: ap.length === 1 ? ap[0].id : undefined, certo: false } : null;
  }

  /* ---------- Calculadora de Variável antiga (JSON do bloco 1 de exportar_dados.sql) ---------- */
  const DE_ANTES = { lojas: 'novas', reunioes: 'reun', renovacao: 'renov', ia_sdr: 'ia' };
  /** Devolve { pessoas: [{ ref, nome, email, grupo, padrao }], meses: { mes: { ref: { meta, pesos, real } } }, ajustados, deFora } */
  function lerAntiga(j) {
    const t = {};
    (Array.isArray(j) ? j : []).forEach(function (l) { if (l && l.tabela) t[l.tabela] = typeof l.dados === 'string' ? JSON.parse(l.dados) : l.dados; });
    if (!Array.isArray(j) && j && typeof j === 'object') Object.assign(t, j);
    if (!Array.isArray(t.vendedores)) throw new Error('Este arquivo não é a exportação da calculadora antiga (faltou a tabela "vendedores").');
    const o = { pessoas: [], meses: {}, ajustados: 0, deFora: {} };
    const passar = function (de, vezes, faltando) {
      const s = {};
      Object.keys(de || {}).forEach(function (k) { if (DE_ANTES[k]) s[DE_ANTES[k]] = Math.round(+de[k] * vezes * 100) / 100; else o.deFora[k] = true; });
      if (faltando !== undefined) LINHAS.forEach(function (l) { if (s[l.k] === undefined) s[l.k] = faltando; });
      return s;
    };
    const vale = {};
    t.vendedores.forEach(function (v) {
      if (v.perfil === 'admin' || v.ativo === false) return;
      vale[v.id] = true;
      o.pessoas.push({ ref: String(v.id), nome: v.nome, email: v.email || '', grupo: /extern/i.test(v.equipe || '') ? 'externo' : 'interno', padrao: { meta: passar(v.metas, 1), pesos: passar(v.pesos, 100, 0) } });
    });
    (t.lancamentos || []).forEach(function (l) {
      if (!vale[l.vendedor_id] || !/^20\d{2}-\d{2}$/.test(l.mes)) return;
      if (l.override != null && l.override !== '') o.ajustados++;
      (o.meses[l.mes] = o.meses[l.mes] || {})[l.vendedor_id] = { meta: passar(l.meta, 1), pesos: passar(l.pesos, 100, 0), real: passar(l.real, 1) };
    });
    o.deFora = Object.keys(o.deFora);
    return o;
  }

  /* ---------- Dica ao passar o mouse ou focar: qualquer elemento com data-dica ---------- */
  if (typeof document !== 'undefined') {
    let caixa = null;
    const mostrar = function (el, x, y) {
      if (!caixa) { caixa = document.createElement('div'); caixa.className = 'mt-flutua'; document.body.appendChild(caixa); }
      caixa.textContent = el.dataset.dica;
      caixa.classList.add('on');
      caixa.style.left = Math.max(8, Math.min(x + 14, innerWidth - caixa.offsetWidth - 8)) + 'px';
      caixa.style.top = Math.max(8, y - caixa.offsetHeight - 12) + 'px';
    };
    const sumir = function () { if (caixa) caixa.classList.remove('on'); };
    document.addEventListener('pointermove', function (e) { const a = e.target.closest && e.target.closest('[data-dica]'); if (a) mostrar(a, e.clientX, e.clientY); else sumir(); });
    document.addEventListener('focusin', function (e) { const a = e.target.closest('[data-dica]'); if (a) { const r = a.getBoundingClientRect(); mostrar(a, r.left, r.top); } });
    document.addEventListener('focusout', sumir);
  }

  const VERSAO = 2;   // igual à do api/_metas.js; vai no "v" de cada pedido, e o servidor manda recarregar a página que ficou para trás

  return { VERSAO: VERSAO, LINHAS: LINHAS, PLANILHAS: PLANILHAS, qual: qual, esc: esc, norm: norm, n1: n1, pct: pct, pts: pts, nomeMes: nomeMes, mesCurto: mesCurto, dia: dia, media: media, somaMes: somaMes,
    feriados: feriados, dias: dias, calcular: calcular, grupo: grupo, faixa: faixa, rotulo: rotulo, etiqueta: etiqueta, resumo: resumo, barra: barra, celula: celula, legenda: legenda, historico: historico, evolucao: evolucao, kpi: kpi, fonte: fonte, montar: montar,
    trocarLinha: trocarLinha, lerPlanilha: lerPlanilha, dataDe: dataDe, sugerir: sugerir, lerAntiga: lerAntiga };
})();
