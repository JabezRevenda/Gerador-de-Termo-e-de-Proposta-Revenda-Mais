const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '03-propostas', titulo: 'Hub Comercial · Propostas', inicio: '/',
  cenas: [
    cenaAbertura('Hub Comercial', 'Propostas', 'Proposta comercial e proposta de renovação, prontas em minutos.', ['Proposta Comercial', 'Proposta de Renovação'],
      '[warmly] Agora, bora montar propostas! O Hub tem dois tipos: a proposta comercial, pra cliente novo... e a proposta de renovação, pra quem já é cliente.'),
    { fala: 'No Hub Comercial, clica em Propostas. Aqui em cima, você escolhe qual das duas vai fazer. Vamos começar pela Proposta Comercial.',
      acao: async function (t) {
        await tirarCard(t); await entrarNa(t, 'hub'); await t.clicar('#tabGrupoPropostas', { depois: 800 });
        await t.zoom('#subPropostas', 1.6, 1000); await t.destacar('#subPropostas', { ms: 2600 }); await t.afastar();
      } },
    { fala: 'Coloca o nome da loja e o telefone. O seu nome e o seu contato já vêm do seu perfil... e o número da proposta é gerado sozinho.',
      acao: async function (t) {
        await t.zoom('#viewProposta .card >> nth=0', 1.3, 1000);
        await t.digitar('#p_cliente', 'Prado Car Multimarcas'); await t.digitar('#p_fone', '62993001122', { delay: 70 });
        await t.destacar('#p_consultor', { ms: 1500 }); await t.destacar('#p_numero', { ms: 1500 }); await t.afastar();
      } },
    { fala: 'Na solução contratada, escolhe se é o Software Gerencial... ou só CRM, Nota Fiscal ou IA, avulso.',
      acao: async function (t) { await t.rolar('#tipoBtnSoftware'); await t.zoom('#tipoBtnSoftware', 1.5, 1000); await t.mover('#tipoBtnAvulso'); await t.esperar(600); await t.clicar('#tipoBtnSoftware'); await t.afastar(); } },
    { fala: 'Escolhe o plano. Veículos e usuários já se ajustam sozinhos... e os recursos inclusos aparecem marcados. Se algum não entra na negociação, é só desmarcar.',
      acao: async function (t) {
        await t.escolher('#p_plano', '2.0'); await t.destacar('#p_veiculos', { ms: 1400 });
        await t.rolar('#p_recursos'); await t.zoom('#p_recursos', 1.3, 1000); await t.esperar(1500); await t.afastar();
      } },
    { fala: 'Em Investimento, você escolhe a forma de pagamento e quais modalidades mostrar: mensal, trimestral e anual. Os valores são os de tabela.',
      acao: async function (t) { await t.rolar('#p_forma', 'topo'); await t.zoom('#p_forma', 1.45, 1100); await t.mover('#p_forma'); await t.esperar(900);
        await t.mover('#blocoInvSoftware .readonly-row >> nth=0'); await t.mover('#blocoInvSoftware .readonly-row >> nth=2'); await t.esperar(1200); await t.afastar(); } },
    { fala: 'Se tiver desconto, coloca aqui, em reais. E em Condições especiais, escreve o que foi combinado com o cliente.',
      acao: async function (t) { await t.rolar('#p_desconto'); await t.zoom('#p_desconto', 1.4, 900); await t.digitar('#p_desconto', '10000'); await t.digitar('#p_condicoes', 'Primeiro mês de cortesia.', { delay: 45 }); await t.afastar(); } },
    { fala: 'Em Produtos adicionais, marca o que o cliente vai levar. Repara que CRM e IA são cobrados à parte, em boleto.',
      acao: async function (t) {
        await t.rolar('#cardAddons', 'topo'); await t.zoom('#cardAddons', 1.2, 1000);
        await t.clicar('#ck_crm', { depois: 700 }); await t.clicar('#ck_renave', { depois: 700 }); await t.afastar();
      } },
    { fala: 'Aqui embaixo, o total já calculado... e a pré-visualização, exatamente do jeito que o cliente vai ver.',
      acao: async function (t) { await t.rolar('#p_totalView'); await t.zoom('#p_totalView', 1.5, 1000); await t.esperar(1200); await t.afastar(800); await t.rolar('#p_paper', 'topo', 1400); await t.esperar(1500); } },
    { fala: 'Agora, é só clicar em Gerar PDF... ou em Baixar imagem, que é ótima pra mandar no WhatsApp.',
      acao: async function (t) { await t.rolar('#btnPropPdf'); await t.zoom('#btnPropPdf', 1.5, 900); await t.mover('#btnPropPng'); await t.esperar(500); await t.clicar('#btnPropPdf', { depois: 2500 }); await t.afastar(); } },
    { fala: 'E se o cliente for levar só o CRM, ou o CRM com IA, escolhe CRM, Nota Fiscal ou IA avulso... e o plano CRM.',
      acao: async function (t) {
        await t.afastar(600); await t.rolar('#tipoBtnAvulso'); await t.zoom('#tipoBtnAvulso', 1.5, 900);
        await t.clicar('#tipoBtnAvulso', { depois: 700 }); await t.escolher('#av_plano', 'crm'); await t.afastar(800);
      } },
    { fala: 'Olha que importante: a proposta já mostra como fica o pagamento. Primeiro, o cliente paga só o setup de trezentos e noventa reais... e depois vem a mensalidade, todo mês, no boleto. Assim não fica dúvida nenhuma.',
      acao: async function (t) {
        await t.rolar('#p_paper .pp-passos', 'meio', 1300); await t.zoom('#p_paper .pp-passos', 1.45, 1100);
        await t.destacar('#p_paper .pp-passo.destaque', { ms: 2600, etiqueta: '1º pagamento' });
        await t.destacar('#p_paper .pp-passos-resumo', { ms: 2400 }); await t.afastar(900);
      } },
    { fala: 'Agora, a proposta de renovação. Clica aqui em cima, em Proposta de Renovação. A ideia é a mesma: os dados do cliente primeiro.',
      acao: async function (t) { await t.topo(900); await t.clicar('#tabPropostaRenov', { depois: 800 }); await t.digitar('#rv_cliente', 'Auto Center Exemplo'); } },
    { fala: 'Em Produtos e valores, coloca quanto o cliente paga por produto, no mensal e no anual. E esses atalhos adicionam os produtos mais comuns com um clique.',
      acao: async function (t) {
        await t.rolar('#rv_itensCard', 'topo'); await t.zoom('#rv_itensCard', 1.25, 1000);
        await t.digitar('#rvi1_m', '80000'); await t.digitar('#rvi1_a', '70000');
        await t.clicar('#rv_atalhos button >> nth=0', { depois: 700 });
        await t.js(function () { const ins = document.querySelectorAll('#rv_itens input.money, #rv_itens input[id$="_m"], #rv_itens input[id$="_a"]'); });
        await t.digitar('#rv_itens input[id$="_m"] >> nth=1', '15000'); await t.digitar('#rv_itens input[id$="_a"] >> nth=1', '12000');
        await t.afastar();
      } },
    { fala: 'Escolhe se mostra a mensalidade, a renovação anual ou as duas... e as formas de pagamento.',
      acao: async function (t) { await t.rolar('#rv_onMensal'); await t.zoom('#rv_onMensal', 1.4, 900); await t.destacar('#rv_tipoAnual', { ms: 1800 }); await t.afastar(); } },
    { fala: 'Confere a pré-visualização... e gera o PDF.',
      acao: async function (t) { await t.rolar('#rv_paper', 'topo', 1300); await t.esperar(1500); await t.rolar('#btnRvPdf'); await t.clicar('#btnRvPdf', { depois: 2500 }); } },
    { fala: 'E se o cliente fechou o anual, clica em Gerar o termo. O Hub leva tudo pro Termo de Renovação, já preenchido.',
      acao: async function (t) { await t.rolar('button[onclick="gerarTermoDaProposta()"]'); await t.zoom('button[onclick="gerarTermoDaProposta()"]', 1.5, 900); await t.clicar('button[onclick="gerarTermoDaProposta()"]', { depois: 1200 }); await t.afastar(); await t.esperar(1200); } },
    cenaFim('Toda proposta que você gera fica guardada no seu Controle, pra baixar de novo quando quiser. Próximo vídeo: Termo de Adesão da IA.', 'Próximo vídeo: Termo de Adesão IA')
  ]
};
