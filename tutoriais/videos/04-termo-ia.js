const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '04-termo-ia', titulo: 'Hub Comercial · Termo de Adesão IA', inicio: '/',
  cenas: [
    cenaAbertura('Hub Comercial', 'Termo de Adesão IA', 'O contrato do agente de pré-vendas com IA, em poucos cliques.', ['Contratante', 'Franquias e condição', 'Gerar PDF'],
      '[warmly] Fechou a IA com o cliente? Então bora gerar o Termo de Adesão! É rapidinho.'),
    { fala: 'No Hub Comercial, clica em Termo de Adesão IA.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'hub'); await t.clicar('#tabGrupoTermoIa', { depois: 900 }); } },
    { fala: 'Primeiro, os dados do contratante: o nome empresarial e o CNPJ... ou o CPF, se for pessoa física.',
      acao: async function (t) {
        await t.zoom('#ta_nome', 1.4, 1000);
        await t.digitar('#ta_nome', 'Prado Car Multimarcas Ltda'); await t.digitar('#ta_doc', '12345678000190', { delay: 70 }); await t.afastar();
      } },
    { fala: 'Depois, quantas franquias. Cada franquia atende até quinhentos leads por mês... e o total já aparece calculado.',
      acao: async function (t) { await t.rolar('#ta_franquias'); await t.zoom('#ta_franquias', 1.5, 1000); await t.digitar('#ta_franquias', '2'); await t.destacar('#ta_franqTotal', { ms: 2200 }); await t.afastar(); } },
    { fala: 'Se tiver condição especial de lançamento, deixa essa opção marcada... e coloca o desconto e os meses em que ele vale.',
      acao: async function (t) { await t.rolar('#ta_promoOn'); await t.zoom('#ta_promoOn', 1.5, 1000); await t.destacar('#ta_promoDesc', { ms: 1800 }); await t.destacar('#ta_promoMeses', { ms: 1800 }); await t.afastar(); } },
    { fala: 'A cidade e a data já vêm preenchidas.',
      acao: async function (t) { await t.rolar('#ta_cidade'); await t.destacar('#ta_cidade', { ms: 1600 }); } },
    { fala: 'Aqui embaixo, a pré-visualização do contrato completo: o que o agente faz, o que ele não faz, o preço... e o cancelamento.',
      acao: async function (t) { await t.rolar('#ta_paper', 'topo', 1200); await t.zoom('#ta_paper', 1.35, 1100); await t.esperar(2500); await t.afastar(800); } },
    { fala: 'Confere tudo e clica em Gerar PDF... ou em Gerar Word. E pronto: é só mandar pro cliente assinar.',
      acao: async function (t) { await t.rolar('#btnTaPdf'); await t.zoom('#btnTaPdf', 1.5, 900); await t.mover('#btnTaDocx'); await t.esperar(500); await t.clicar('#btnTaPdf', { depois: 2500 }); await t.afastar(); } },
    cenaFim('Esse termo também fica guardado no seu Controle. E falando nele... é o próximo vídeo!', 'Próximo vídeo: Controle do mês')
  ]
};
