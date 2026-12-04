const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '00-boas-vindas', titulo: 'Boas-vindas ao Hub Comercial', inicio: '/',
  cenas: [
    cenaAbertura('Revenda Mais · Time Comercial', 'Bem-vindo ao Hub Comercial', 'Tudo o que o time usa no dia a dia, num lugar só.', ['Hub Comercial', 'Processos Comerciais', 'Distribuidor de Leads'],
      '[warmly] Oi, pessoal! Bem-vindos ao Hub Comercial da Revenda Mais. Neste vídeo rapidinho, eu vou te mostrar onde fica cada coisa... e, nos próximos, a gente entra em cada ferramenta com calma, beleza?'),
    { fala: 'Essa é a tela de entrada. Logo de cara, você já vê três caminhos.',
      acao: async function (t) { await tirarCard(t); await t.zoom('.ola', 1.45, 1300); } },
    { fala: 'Clicando aqui em Hub Comercial, você gera termos de renovação, propostas, termos de adesão da IA... e ainda usa o CRM com IA, que monta a ficha do lead sozinho a partir da transcrição da reunião.',
      acao: async function (t) { await t.mover('.ola-btn >> nth=0'); await t.destacar('.ola-btn >> nth=0', { etiqueta: 'Hub Comercial', ms: 7000 }); } },
    { fala: 'Em Processos Comerciais, fica tudo o que o time precisa saber: dúvidas frequentes, política comercial, objeções, materiais... e a trilha de treinamento pra quem está chegando.',
      acao: async function (t) { await t.mover('.ola-btn >> nth=1'); await t.destacar('.ola-btn >> nth=1', { etiqueta: 'Processos Comerciais', ms: 7000 }); } },
    { fala: 'E no Distribuidor de Leads, as SDRs mandam cada lead pro consultor certo, seguindo o rodízio... e todo mundo acompanha o histórico e os números em tempo real.',
      acao: async function (t) { await t.mover('.ola-btn >> nth=2'); await t.destacar('.ola-btn >> nth=2', { etiqueta: 'Distribuidor de Leads', ms: 7000 }); } },
    { fala: 'Aqui em cima, no seu nome, fica o seu perfil: nome, e-mail e telefone. Ele vale pra todas as ferramentas. Então capricha no e-mail... porque é ele que guarda o seu Controle e os seus documentos.',
      acao: async function (t) {
        await t.afastar(900);
        await t.zoom('.topo .perfil', 1.7, 1100);
        await t.clicar('.topo .perfil', { depois: 900 });
        await t.afastar(700);
        await t.destacar('.rm-perfil-card', { ms: 4500 });
        await t.page.keyboard.press('Escape');
      } },
    { fala: 'Do ladinho, esse botão troca entre o modo claro e o modo escuro. Fica a seu gosto.',
      acao: async function (t) {
        await t.zoom('.topo [data-rm-tema]', 1.7, 1000);
        await t.clicar('.topo [data-rm-tema]', { depois: 1300 });
        await t.clicar('.topo [data-rm-tema]', { depois: 600 });
        await t.afastar(800);
      } },
    { fala: 'Quando você entra numa ferramenta, aparece essa faixa aqui em cima. Com ela, você pula de uma ferramenta pra outra... sem perder o que estava fazendo.',
      acao: async function (t) {
        await entrarNa(t, 'hub');
        await t.dentro(null);
        await t.destacar('.faixa', { ms: 2400 });
        await t.clicar('.faixa [data-app="processos"]', { depois: 1400 });
        await t.clicar('.faixa [data-app="distribuidor"]', { depois: 1400 });
        await t.clicar('.faixa [data-app="hub"]', { depois: 800 });
      } },
    cenaFim('Agora que você já sabe onde fica cada coisa, bora pros próximos vídeos? A gente começa pela renovação!', 'Próximo vídeo: Renovação')
  ]
};
