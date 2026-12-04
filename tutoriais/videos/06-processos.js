const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '06-processos', titulo: 'Processos Comerciais', inicio: '/',
  cenas: [
    cenaAbertura('Revenda Mais · Time Comercial', 'Processos Comerciais', 'Tudo o que o time precisa saber, organizado e fácil de achar.', ['Busca', 'Treinamento', 'Vendas', 'Apoio', 'Módulos'],
      '[warmly] Ficou com dúvida? Antes de perguntar no grupo... dá uma olhada nos Processos Comerciais! É a nossa central de respostas.'),
    { fala: 'Na entrada, clica em Processos Comerciais. Logo na visão geral, você vê quantas perguntas já estão respondidas e todos os assuntos.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'processos'); await t.esperar(1200); } },
    { fala: 'O jeito mais rápido de achar qualquer coisa é a busca, aqui em cima. Digita, por exemplo, no-show... e as respostas aparecem na hora.',
      acao: async function (t) { await t.zoom('#q', 1.5, 1000); await t.digitar('#q', 'no-show', { delay: 110 }); await t.esperar(1800); await t.afastar(900); await t.esperar(1500); } },
    { fala: 'No menu do lado, tudo é separado por assunto: treinamento, vendas, apoio... e, embaixo, os módulos de cada processo.',
      acao: async function (t) { await t.preencher('#q', ''); await t.clicar('#navHome', { depois: 700 }); await t.destacar('aside', { ms: 4200 }); } },
    { fala: 'Chegou agora no time? Começa pelo Sou novo: uma trilha de vídeos, passo a passo. Conforme você assiste, vai marcando o progresso... e, no final, ganha um certificado.',
      acao: async function (t) { await t.clicar('.nav-x[data-v="novo"]', { depois: 1200 }); await t.zoom('#view', 1.15, 1000); await t.esperar(2500); await t.afastar(); } },
    { fala: 'Em Simulados, você testa o que aprendeu: política, processos e fundamentos. Responde, clica em Corrigir... e vê a explicação de cada pergunta.',
      acao: async function (t) { await t.clicar('.nav-x[data-v="sim"]', { depois: 1500 }); await t.esperar(2000); } },
    { fala: 'Em Produtos, Política Comercial e Objeções de vendas, ficam as respostas do dia a dia: o que o cliente diz... e como responder.',
      acao: async function (t) { await t.clicar('.nav-x[data-v="pol"]', { depois: 1800 }); await t.clicar('.nav-x[data-v="obj"]', { depois: 1500 }); } },
    { fala: 'E em Materiais e Direcionamentos, os arquivos de apoio, os formulários e os links úteis.',
      acao: async function (t) { await t.clicar('.nav-x[data-v="dir"]', { depois: 1500 }); } },
    { fala: 'Por fim, os módulos: os processos de cada área, como SDR, renovações e cancelamentos. Cada um com os seus tópicos e perguntas.',
      acao: async function (t) { await t.clicar('#navHome', { depois: 900 }); await t.esperar(1200); await t.clicar('#nav .mod-head:has-text("SDR")', { depois: 1500 }); } },
    cenaFim('Lembra: na dúvida, busca primeiro nos Processos. Agora, bora pro Distribuidor de Leads!', 'Próximo vídeo: Distribuidor de Leads')
  ]
};
