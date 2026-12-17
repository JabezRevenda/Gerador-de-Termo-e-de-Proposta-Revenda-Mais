// Peças comuns dos vídeos: vinhetas de abertura e encerramento, capítulos e a entrada em cada ferramenta
const abertura = function (secao, titulo, sub, topicos) {
  return '<img src="/logo-revenda-mais-escuro.png" alt=""/><small>' + secao + '</small><h1>' + titulo + '</h1><p>' + sub + '</p>' +
    (topicos ? '<ol>' + topicos.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' : '');
};
const cenaAbertura = function (secao, titulo, sub, topicos, fala) {
  return { fala: fala, folga: 0.4, acao: async function (t) { await t.card(abertura(secao, titulo, sub, topicos)); } };
};
const tirarCard = async function (t) { await t.card(null); await t.esperar(700); };
const cenaFim = function (fala, proximo, secao) {
  return {
    fala: fala, folga: 2.2,
    acao: async function (t) {
      await t.afastar(700); await t.esperar(1800);
      await t.card(abertura('Revenda Mais · ' + (secao || 'Hub Comercial'), 'Pronto!', proximo || 'Qualquer dúvida, chama o time. Bora vender!'));
    }
  };
};
// Capítulo dos vídeos completos: um cartão entre uma parte e outra (a cena seguinte tira o cartão)
const cenaCapitulo = function (secao, n, total, titulo, sub, fala) {
  return {
    fala: fala, folga: 0.4,
    acao: async function (t) { await t.afastar(600); await t.card(abertura(secao + ' · Parte ' + n + ' de ' + total, titulo, sub)); }
  };
};
// Vídeo completo: abertura, cada parte com o seu capítulo (as cenas do vídeo curto, sem a abertura e o fim dele) e o fim
const completo = function (op) {
  const cenas = [cenaAbertura(op.secao, op.titulo, op.sub, op.topicos || op.partes.map(function (p) { return p.nome; }), op.fala)];
  op.partes.forEach(function (p, i) {
    cenas.push(cenaCapitulo(op.secao, i + 1, op.partes.length, p.nome, p.sub, p.fala));
    p.cenas.forEach(function (c) { cenas.push(c); });
  });
  cenas.push(cenaFim(op.fim, op.proximo, op.secao));
  return cenas;
};
// Na entrada, clica no cartão da ferramenta e passa a mexer dentro dela (já está nela: só passa a mexer dentro)
const CARTAO = { hub: '.ola-btn >> nth=0', processos: '.ola-btn >> nth=1', distribuidor: '.ola-btn >> nth=2' };
const SRC = { hub: '/hub', processos: '/processos', distribuidor: '/distribuidor' };
const entrarNa = async function (t, qual) {
  await t.dentro(null);
  const aberta = await t.page.evaluate(function () { return location.hash.slice(1).split('/')[0]; });
  if (aberta !== qual) await t.clicar(CARTAO[qual], { depois: 300 });
  await t.dentro(SRC[qual]);
};
module.exports = { abertura, cenaAbertura, tirarCard, cenaFim, cenaCapitulo, completo, entrarNa };
