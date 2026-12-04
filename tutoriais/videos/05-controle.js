const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '05-controle', titulo: 'Hub Comercial · Controle do mês', inicio: '/',
  cenas: [
    cenaAbertura('Hub Comercial', 'Controle do mês', 'Renovações, metas, reuniões e documentos num lugar só.', ['Renovações', 'Calculadora', 'Reuniões', 'Documentos gerados'],
      '[warmly] Agora, o Controle: o seu painel do mês. Renovações, metas, reuniões e documentos... tudo num lugar só.'),
    { fala: 'No Hub Comercial, clica em Controle. Ele abre pelo e-mail do seu perfil... então é só seu, e aparece igualzinho em qualquer computador.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'hub'); await t.clicar('#tabGrupoControle', { depois: 1500 }); } },
    { fala: 'Aqui em cima, você escolhe o mês. E tudo é salvo sozinho, não precisa apertar nenhum botão.',
      acao: async function (t) { await t.zoom('#ctl_mes', 1.7, 1000); await t.destacar('#ctl_mes', { ms: 2000 }); await t.destacar('#ctlStatus', { ms: 1600, etiqueta: 'Salvo' }); await t.afastar(); } },
    { fala: 'Em Renovações, você acompanha as lojas do mês: o ID, o nome, o link de pagamento, se o termo já foi assinado... e uma observação.',
      acao: async function (t) { await t.rolar('#ctlLojas'); await t.zoom('#ctlLojas', 1.35, 1100); await t.esperar(3500); } },
    { fala: 'Pra incluir uma loja, clica em Adicionar loja e preenche a linha. Dá até pra mudar a cor, pra destacar o que precisa de atenção.',
      acao: async function (t) {
        await t.afastar(700); await t.clicar('button[onclick="ctlAddLoja()"]', { depois: 600 });
        await t.zoom('#ctlLojas .ctl-linha >> nth=-1', 1.4, 900);
        await t.digitar('#ctlLojas .ctl-linha >> nth=-1 >> input[data-k="id"]', '13021');
        await t.digitar('#ctlLojas .ctl-linha >> nth=-1 >> input[data-k="loja"]', 'Rocha Multimarcas');
        await t.escolher('#ctlLojas .ctl-linha >> nth=-1 >> select[data-k="link"]', 'Proposta enviada');
        await t.escolher('#ctlLojas .ctl-linha >> nth=-1 >> select[data-k="cor"]', 'laranja');
        await t.afastar();
      } },
    { fala: 'Na calculadora, você coloca a meta e o realizado de cada linha: lojas novas, IA, renovações e reuniões. Cada uma tem um peso... e o Hub calcula o seu resultado do mês.',
      acao: async function (t) { await t.rolar('#ctlCalc'); await t.zoom('#ctlCalc', 1.3, 1100); await t.digitar('#ctlCalc input[data-c="novas"][data-k="real"]', '6'); await t.destacar('#ctlTotal', { ms: 2200, etiqueta: 'Resultado do mês' }); await t.afastar(); } },
    { fala: 'Em Reuniões, ficam as reuniões que você analisou no CRM: com a nota, o feedback... e a ficha do lead, pra copiar de novo.',
      acao: async function (t) { await t.rolar('#reuLista', 'topo'); await t.clicar('#reuLista details summary >> nth=0', { depois: 900 }); await t.zoom('#reuLista details >> nth=0', 1.2, 1000); await t.esperar(2500); await t.afastar(); await t.clicar('#reuLista details summary >> nth=0', { depois: 500 }); } },
    { fala: 'E em Propostas e termos gerados, fica tudo o que você gerou no Hub. Precisou de novo? Clica em Baixar PDF... e ele sai igualzinho ao original.',
      acao: async function (t) { await t.rolar('#docLista'); await t.zoom('#docLista', 1.3, 1000); await t.esperar(1200); await t.clicar('#docLista button:has-text("Baixar PDF") >> nth=0', { depois: 2500 }); await t.afastar(); } },
    cenaFim('E esse é o Controle! Com ele, você sabe exatamente onde está no mês. Agora, bora conhecer os Processos Comerciais.', 'Próximo vídeo: Processos Comerciais')
  ]
};
