const { cenaAbertura, tirarCard } = require('./_base');
module.exports = {
  id: 'teste', inicio: '/',
  cenas: [
    cenaAbertura('Hub Comercial', 'Teste', 'Subtítulo de teste', ['Um', 'Dois'], 'Fala rápida de teste, só para conferir o tempo.'),
    { fala: 'Aqui é a entrada. Clicando em Hub Comercial, você entra nas ferramentas.', acao: async function (t) {
      await tirarCard(t);
      await t.zoom('.ola', 1.5); await t.destacar('.ola-btn.claro', { etiqueta: 'Hub Comercial', ms: 1200 });
      await t.afastar(); await t.clicar('.ola-btn.claro'); await t.dentro('/hub');
      await t.clicar('#tabGrupoCrm');
    } }
  ]
};
