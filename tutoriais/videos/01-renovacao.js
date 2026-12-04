const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '01-renovacao', titulo: 'Hub Comercial · Renovação', inicio: '/',
  cenas: [
    cenaAbertura('Hub Comercial', 'Renovação', 'Do termo de renovação até o e-mail pro financeiro.', ['1 · Termo de Renovação', '2 · Enviar ao Financeiro'],
      '[warmly] Bora aprender a fazer uma renovação no Hub? São só duas etapas: primeiro, o Termo de Renovação... depois, o envio pro financeiro. Simples assim.'),
    { fala: 'Na entrada, clica em Hub Comercial. A aba Renovação já abre direto... e repara nas etapas aqui em cima: um, Termo de Renovação. Dois, Enviar ao Financeiro.',
      acao: async function (t) {
        await tirarCard(t); await entrarNa(t, 'hub');
        await t.zoom('#renovNav', 1.55, 1200); await t.destacar('#renovNav', { ms: 3200 }); await t.afastar();
      } },
    { fala: 'Antes, um tour rapidinho pelo topo. No centro, as abas do Hub: Renovação, CRM, Propostas, Termo de Adesão IA, Controle... e a Calculadora. No canto, você vê quem é o próximo da fila, troca o tema e acessa o seu perfil.',
      acao: async function (t) {
        await t.zoom('#tabsPrincipais', 1.5, 1100); await t.destacar('#tabsPrincipais', { ms: 4200 }); await t.afastar(900);
        await t.zoom('.side-dir [data-rm-topo]', 1.7, 1000); await t.destacar('.side-dir [data-rm-topo] [data-rm-fila]', { ms: 1600, etiqueta: 'Próximo da fila' });
        await t.destacar('.side-dir [data-rm-topo] [data-rm-perfil]', { ms: 1400, etiqueta: 'Seu perfil' });
      } },
    { fala: 'E esse botão de grade é o atalho pras outras ferramentas: Processos Comerciais, Distribuidor de Leads, Calculadora... ou de volta pro início. Ele fica no mesmo lugar em todas.',
      acao: async function (t) {
        await t.clicar('.side-dir .rm-apps-btn', { depois: 900 }); await t.destacar('.side-dir .rm-apps-menu', { ms: 4200 });
        await t.clicar('.side-dir .rm-apps-btn', { depois: 500 }); await t.afastar(900);
      } },
    { fala: 'Se você já fez a proposta de renovação pro cliente, é só subir ela aqui... e o termo se preenche sozinho. Se não fez, sem problema: dá pra preencher na mão.',
      acao: async function (t) { await t.zoom('#viewTermo .import-box', 1.6, 1100); await t.mover('#viewTermo .import-box button:has-text("Subir proposta")'); await t.destacar('#viewTermo .import-box', { ms: 3500 }); await t.afastar(); } },
    { fala: 'Primeiro, os dados da empresa: a razão social completa... e o CNPJ.',
      acao: async function (t) {
        await t.rolar('#nomeEmpresarial'); await t.zoom('#nomeEmpresarial', 1.45, 1000);
        await t.digitar('#nomeEmpresarial', 'Auto Center Exemplo Ltda'); await t.digitar('#cnpj', '12345678000190', { delay: 70 });
      } },
    { fala: 'Depois, plano e valores. Escolhe o plano, coloca o valor total, o número de veículos... e de usuários.',
      acao: async function (t) {
        await t.afastar(800); await t.rolar('#plano'); await t.zoom('#plano', 1.35, 1000);
        await t.escolher('#plano', '1.0'); await t.digitar('#valorPlano', '654000'); await t.digitar('#numVeiculos', '50'); await t.digitar('#numUsuarios', '10');
      } },
    { fala: 'Aqui, você escolhe o período de fidelidade e a forma de pagamento. Se for no cartão, ainda escolhe em quantas vezes.',
      acao: async function (t) {
        await t.escolher('#fidelidade', '12'); await t.escolher('#formaPagamento', 'cartao');
        await t.rolar('#parcelas'); await t.escolher('#parcelas', { index: 12 });
      } },
    { fala: 'Em Condições combinadas, você escreve exatamente o que foi acertado com o cliente. Isso vai certinho pro documento.',
      acao: async function (t) { await t.afastar(700); await t.rolar('#condicoesCombinadas'); await t.zoom('#condicoesCombinadas', 1.4, 1000); await t.digitar('#condicoesCombinadas', 'Plano 1.0 + Renave - 12x de R$ 545,00', { delay: 45 }); } },
    { fala: 'E a data do documento já vem preenchida com o dia de hoje.',
      acao: async function (t) { await t.afastar(700); await t.rolar('#dia'); await t.destacar('#dia', { ms: 2000 }); } },
    { fala: 'Agora, é só clicar em Gerar PDF... ou em Gerar Word, se quiser editar depois. Pronto! O termo está gerado... e ainda fica guardado no seu Controle.',
      acao: async function (t) { await t.rolar('#btnPdf'); await t.zoom('#btnPdf', 1.5, 1000); await t.mover('#btnDocx'); await t.clicar('#btnPdf', { depois: 2500 }); await t.afastar(); } },
    { fala: 'Depois que o cliente assinar, vem a etapa dois: enviar ao financeiro.',
      acao: async function (t) { await t.rolar('#viewTermo button[onclick="irParaFinanceiro()"]'); await t.clicar('#viewTermo button[onclick="irParaFinanceiro()"]', { depois: 900 }); } },
    { fala: 'Aqui, você sobe o termo assinado: em PDF, Word, ou até uma foto. Se for o termo que você gerou no Hub, os dados se preenchem sozinhos.',
      acao: async function (t) {
        await t.topo(700); await t.rolar('#finTermoBtn'); await t.zoom('#finTermoBtn', 1.45, 1000); await t.destacar('#finTermoBtn', { ms: 2200 });
        await t.js(function () { const b = document.getElementById('finUsarTermo'); if (b && b.offsetParent) b.click(); else if (window.finUsarTermo) finUsarTermo(); });
        await t.esperar(800); await t.afastar();
      } },
    { fala: 'Confere os dados pro financeiro. O único obrigatório que falta é o ID da loja... o resto já veio do termo.',
      acao: async function (t) { await t.rolar('#fin_idLoja'); await t.zoom('#fin_idLoja', 1.4, 1000); await t.digitar('#fin_idLoja', '10482', { delay: 90 }); await t.afastar(800); await t.rolar('#fin_valor'); } },
    { fala: 'Aqui embaixo, você já vê o e-mail do jeitinho que o financeiro vai receber. Se quiser, coloca alguém em cópia.',
      acao: async function (t) { await t.rolar('#fin_prev'); await t.zoom('#fin_prev', 1.3, 1100); await t.esperar(1500); await t.afastar(); } },
    { fala: 'Clicando em Abrir no Outlook, o e-mail abre prontinho. Só não esquece: anexa o termo assinado antes de enviar... porque o Outlook não anexa sozinho.',
      acao: async function (t) { await t.rolar('#btnOutlook'); await t.destacar('#finAvisoAnexo', { ms: 3000, etiqueta: 'Anexe o termo' }); await t.mover('#btnOutlook'); await t.destacar('#btnOutlook', { ms: 2000 }); } },
    cenaFim('E é isso! Termo gerado, financeiro avisado... renovação encaminhada. No próximo vídeo, a gente vê o CRM com IA.', 'Próximo vídeo: CRM com IA')
  ]
};
