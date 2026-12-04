// Peças comuns dos vídeos: vinhetas de abertura e encerramento e a entrada em cada ferramenta
const abertura = function (secao, titulo, sub, topicos) {
  return '<img src="/logo-revenda-mais-escuro.png" alt=""/><small>' + secao + '</small><h1>' + titulo + '</h1><p>' + sub + '</p>' +
    (topicos ? '<ol>' + topicos.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ol>' : '');
};
const cenaAbertura = function (secao, titulo, sub, topicos, fala) {
  return { fala: fala, folga: 0.4, acao: async function (t) { await t.card(abertura(secao, titulo, sub, topicos)); } };
};
const tirarCard = async function (t) { await t.card(null); await t.esperar(700); };
const cenaFim = function (fala, proximo) {
  return {
    fala: fala, folga: 2.2,
    acao: async function (t) {
      await t.afastar(700); await t.esperar(1800);
      await t.card(abertura('Revenda Mais · Hub Comercial', 'Pronto!', proximo || 'Qualquer dúvida, chama o time. Bora vender!'));
    }
  };
};
// Na entrada, clica no cartão da ferramenta e passa a mexer dentro dela
const CARTAO = { hub: '.ola-btn >> nth=0', processos: '.ola-btn >> nth=1', distribuidor: '.ola-btn >> nth=2' };
const SRC = { hub: '/hub', processos: '/processos', distribuidor: '/distribuidor' };
const entrarNa = async function (t, qual) {
  await t.dentro(null);
  await t.clicar(CARTAO[qual], { depois: 300 });
  await t.dentro(SRC[qual]);
};
module.exports = { abertura, cenaAbertura, tirarCard, cenaFim, entrarNa };
