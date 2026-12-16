const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
// A Calculadora abre em outra guia (sem o menu do Hub): no vídeo, a mesma janela vai para ela
const PARTE = {
  nome: 'Calculadora', sub: 'O preço do plano na hora, na frente do cliente.',
  cap: 'E pra fechar, a Calculadora: o preço na hora, na frente do cliente.',
  cenas: [
    { fala: 'No Hub Comercial, a última aba é a Calculadora. Ela abre em outra guia, sem o menu do Hub... pra você mostrar a tela pro cliente.',
      acao: async function (t) {
        await tirarCard(t); await entrarNa(t, 'hub');
        await t.zoom('#tabsPrincipais .tab-calc', 1.8, 1000); await t.mover('#tabsPrincipais .tab-calc');
        await t.destacar('#tabsPrincipais .tab-calc', { ms: 2400, etiqueta: 'Abre em outra guia' }); await t.afastar(700);
        await t.ir('/calculadora'); await t.esperar(600);
      } },
    { fala: 'Em cima, escolhe o produto: Software Gerencial, Nota Fiscal, CRM com WhatsApp... ou Agente de IA.',
      acao: async function (t) {
        await t.zoom('#produtos', 1.7, 1000);
        await t.clicar('#produtos button[data-p="crm"]', { depois: 1000 }); await t.clicar('#produtos button[data-p="ia"]', { depois: 1000 });
        await t.clicar('#produtos button[data-p="software"]', { depois: 700 }); await t.afastar();
      } },
    { fala: 'No Software Gerencial, pergunta quantos veículos a loja tem no estoque... e escolhe. O plano e o preço mudam na hora.',
      acao: async function (t) {
        await t.zoom('#blocoPlano .faixa-box', 1.45, 1000);
        await t.clicar('#marcas button >> nth=2', { depois: 1300 }); await t.clicar('#marcas button >> nth=0', { depois: 1300 });
        await t.clicar('#marcas button >> nth=1', { depois: 900 }); await t.afastar();
      } },
    { fala: 'Logo abaixo, tudo o que já vem no plano.',
      acao: async function (t) { await t.rolar('#recursos'); await t.destacar('#recursos', { ms: 2200 }); } },
    { fala: 'Em Adicione ao plano, marca os extras que o cliente quer: Nota Fiscal, Renave...',
      acao: async function (t) {
        await t.rolar('#blocoAdd', 'topo'); await t.zoom('#blocoAdd', 1.25, 1000);
        await t.clicar('#adds .opc[data-id="nf"]', { depois: 900 }); await t.clicar('#adds .opc[data-id="renave"]', { depois: 900 }); await t.afastar();
      } },
    { fala: 'Do lado, o investimento: o mensal... e o anual, que é a melhor oferta, com a economia no ano.',
      acao: async function (t) {
        await t.topo(900); await t.zoom('#resumo', 1.3, 1000);
        await t.destacar('#resumo .tile >> nth=0', { ms: 1600, etiqueta: 'Mensal' }); await t.destacar('#resumo .tile.destaque', { ms: 2200, etiqueta: 'Melhor oferta' });
      } },
    { fala: 'Coloca o nome do cliente e gera a proposta em PDF... ou copia o resumo pro WhatsApp.',
      acao: async function (t) {
        await t.digitar('#cliente', 'Prado Car Multimarcas', { delay: 60 }); await t.mover('#resumo .acao.sec');
        await t.esperar(500); await t.clicar('#btnPdf', { depois: 2200 }); await t.afastar();
      } }
  ]
};
module.exports = {
  id: '06-calculadora', titulo: 'Hub Comercial · Calculadora', inicio: '/', PARTE: PARTE,
  cenas: [cenaAbertura('Hub Comercial', 'Calculadora', 'O preço do plano na hora, na frente do cliente.', ['Produto', 'Veículos no estoque', 'Adicionais', 'Proposta em PDF'],
    '[warmly] O cliente quer saber o preço agora, na reunião? Abre a Calculadora! Em poucos cliques, ele vê o plano, os extras... e quanto vai pagar.')]
    .concat(PARTE.cenas, [cenaFim('E essa é a Calculadora: rápida pra mostrar o preço na frente do cliente. Bora vender!', 'Qualquer dúvida, chama o time. Bora vender!')])
};
