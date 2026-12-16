// Cenas dos Processos Comerciais, uma parte por aba do menu. Os vídeos curtos (10 a 21) usam uma parte cada;
// o vídeo completo (42) junta todas, na mesma ordem, com um capítulo entre elas.
const { cenaAbertura, tirarCard, cenaFim, completo, entrarNa } = require('./_base');

const SECAO = 'Processos Comerciais';
// abre um item do menu do lado (rola o menu até ele antes, para o cursor ir no lugar certo)
const menu = async function (t, v, depois) {
  await t.js(function (x) { const e = document.querySelector('.nav-x[data-v="' + x + '"]'); if (e) e.scrollIntoView({ block: 'nearest' }); }, v);
  await t.esperar(250);
  await t.clicar('.nav-x[data-v="' + v + '"]', { depois: depois || 1000 });
};
// primeira cena de cada parte: tira o cartão, entra nos Processos (se ainda não estiver) e abre a aba
const abrir = async function (t, v) { await tirarCard(t); await entrarNa(t, 'processos'); await t.esperar(300); await menu(t, v); };
const menuTopo = function (t) { return t.js(function () { const a = document.querySelector('aside'); if (a) a.scrollTo({ top: 0, behavior: 'smooth' }); }); };
const menuFim = function (t) { return t.js(function () { const a = document.querySelector('aside'); if (a) a.scrollTo({ top: a.scrollHeight, behavior: 'smooth' }); }); };
const daquiA = function (dias) { const d = new Date(Date.now() + dias * 86400e3); return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }); };

const PARTES = {
  visao: {
    nome: 'Visão geral e busca', sub: 'A central de respostas do time: tudo organizado e fácil de achar.', topicos: ['Visão geral', 'Busca', 'Menu', 'Módulos'],
    abre: '[warmly] Ficou com dúvida no dia a dia? Antes de perguntar no grupo, dá uma olhada nos Processos Comerciais! Neste vídeo, você aprende a se achar por lá.',
    cap: 'Primeiro, a visão geral: como achar qualquer resposta em segundos.',
    cenas: [
      { fala: 'Na entrada, clica em Processos Comerciais. Ele abre na Visão geral: quantas perguntas já estão respondidas, quantos módulos... e os tópicos publicados.',
        acao: async function (t) {
          await tirarCard(t); await entrarNa(t, 'processos'); await t.esperar(400); await menuTopo(t);
          await t.zoom('.stats', 1.45, 1100); await t.esperar(2600); await t.afastar();
        } },
      { fala: 'Logo abaixo, a última decisão da diretoria aparece em destaque. E esses atalhos levam direto pra cada parte: tutoriais, objeções, follow-up, política...',
        acao: async function (t) {
          await t.rolar('.dec-aviso'); await t.destacar('.dec-aviso', { ms: 2600, etiqueta: 'Última decisão' });
          await t.rolar('.quick', 'topo'); await t.zoom('.quick', 1.2, 1000); await t.mover('.quick .qk >> nth=3'); await t.mover('.quick .qk >> nth=6'); await t.esperar(800);
          await t.afastar(800); await t.topo(800);
        } },
      { fala: 'O jeito mais rápido de achar qualquer coisa é a busca, aqui em cima. Digita, por exemplo, no-show... e a resposta aparece na hora, com o link pra página completa.',
        acao: async function (t) {
          await t.zoom('#q', 1.5, 1000); await t.digitar('#q', 'no-show', { delay: 110 }); await t.esperar(700); await t.afastar(900);
          await t.zoom('#view .faq >> nth=0', 1.25, 1000); await t.esperar(2200); await t.afastar();
        } },
      { fala: 'No menu do lado, tudo é separado por grupo: Diretoria, Treinamento, Vendas e Apoio. O número do lado mostra quantos itens tem em cada página.',
        acao: async function (t) {
          await t.preencher('#q', ''); await t.clicar('#navHome', { depois: 600 }); await menuTopo(t); await t.esperar(400);
          await t.destacar('.nav-grp[data-grp="dirt"]', { ms: 1200, etiqueta: 'Diretoria' });
          await t.destacar('.nav-grp[data-grp="tre"]', { ms: 1300, etiqueta: 'Treinamento' });
          await t.destacar('.nav-grp[data-grp="ven"]', { ms: 1700, etiqueta: 'Vendas' });
          await t.destacar('.nav-grp[data-grp="apo"]', { ms: 1300, etiqueta: 'Apoio' });
        } },
      { fala: 'Mais embaixo, ficam os módulos: os processos de cada área, como SDR, renovações e cancelamentos. Clica no módulo pra abrir os tópicos dele.',
        acao: async function (t) {
          await menuFim(t); await t.esperar(900);
          await t.destacar('#nav', { ms: 1800 });
          await t.clicar('#nav .mod-head:has-text("Renovações")', { depois: 900 }); await t.destacar('#nav .mod.open', { ms: 1800 });
          await t.clicar('#nav .mod-head:has-text("Renovações")', { depois: 400 }); await menuTopo(t);
        } },
      { fala: 'E no topo, igual no Hub: o atalho pras outras ferramentas, quem é o próximo da fila, o tema claro ou escuro... e o seu perfil. Quem é da gestão ainda vê o Modo edição, pra atualizar o conteúdo.',
        acao: async function (t) {
          await t.zoom('.top-r', 1.55, 1000);
          await t.destacar('.top-r .rm-apps-btn', { ms: 1300, etiqueta: 'Outras ferramentas' });
          await t.destacar('.top-r [data-rm-fila]', { ms: 1300, etiqueta: 'Próximo da fila' });
          await t.destacar('.top-r [data-rm-perfil]', { ms: 1300, etiqueta: 'Seu perfil' });
          await t.destacar('#btnEdit', { ms: 1600, etiqueta: 'Só para a gestão' }); await t.afastar();
        } }
    ],
    fim: 'Na dúvida, busca primeiro nos Processos. Nos próximos vídeos, a gente passa por cada parte do menu!', proximo: 'Próximo vídeo: Decisões e diretrizes'
  },

  dec: {
    nome: 'Decisões e diretrizes', sub: 'O que a diretoria decidiu, sempre atualizado.', topicos: ['Mais recente em cima', 'Em resumo', 'Avisos no celular'],
    abre: '[warmly] Mudou alguma regra comercial? Vai estar em Decisões e diretrizes. Bora ver como acompanhar?',
    cap: 'Agora, as Decisões e diretrizes: o que a diretoria decidiu.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Decisões e diretrizes, no topo do menu.',
        acao: async function (t) { await abrir(t, 'dec'); } },
      { fala: 'Cada decisão mostra a data, o tipo e a área. A mais recente fica sempre em cima: leia antes de negociar.',
        acao: async function (t) { await t.zoom('.dec >> nth=0', 1.3, 1000); await t.destacar('.dec-topo >> nth=0', { ms: 2600 }); await t.afastar(); } },
      { fala: 'Tá sem tempo? O quadro Em resumo traz os pontos principais. E logo abaixo vem o comunicado completo.',
        acao: async function (t) {
          await t.zoom('.dec-resumo >> nth=0', 1.4, 1000); await t.destacar('.dec-resumo >> nth=0', { ms: 2400, etiqueta: 'Em resumo' }); await t.afastar(800);
          await t.rolar('.dec-x >> nth=0'); await t.esperar(900);
        } },
      { fala: 'E pra não perder nada: clica aqui pra receber avisos no celular e no navegador. Toda decisão nova chega na hora... mesmo com o sistema fechado.',
        acao: async function (t) { await t.topo(700); await t.zoom('.dec-sino', 1.7, 1000); await t.mover('.dec-sino'); await t.destacar('.dec-sino', { ms: 3200, etiqueta: 'Avisos no celular' }); await t.afastar(); } },
      { fala: 'E na Visão geral, a última decisão também aparece em destaque, logo de cara.',
        acao: async function (t) { await t.clicar('#navHome', { depois: 800 }); await t.rolar('.dec-aviso'); await t.destacar('.dec-aviso', { ms: 2400 }); await t.topo(700); } }
    ],
    fim: 'Decisão nova? Leia antes de negociar. No próximo vídeo: Tutoriais e Sou novo.', proximo: 'Próximo vídeo: Tutoriais e Sou novo'
  },

  trein: {
    nome: 'Tutoriais e Sou novo', sub: 'Os vídeos das ferramentas e a trilha de quem está chegando.', topicos: ['Tutoriais', 'Sou novo', 'Teste da seção', 'Certificado'],
    abre: '[warmly] Quer aprender no seu ritmo? No Treinamento tem os tutoriais das ferramentas... e a trilha completa pra quem acabou de chegar.',
    cap: 'No Treinamento: os Tutoriais e a trilha do Sou novo.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Tutoriais. Tem uma caixinha pra cada ferramenta: Hub, Distribuidor e Processos. Abre uma: em cima, o guia completo... e embaixo, um vídeo curtinho pra cada aba, igual a este.',
        acao: async function (t) {
          await abrir(t, 'tut'); await t.zoom('.tutg-grade', 1.1, 900);
          await t.mover('.tutg >> nth=0'); await t.esperar(400); await t.mover('.tutg >> nth=1'); await t.esperar(400); await t.mover('.tutg >> nth=2'); await t.esperar(300);
          await t.afastar(500);
          await t.clicar('.tutg >> nth=0', { depois: 600 });
          await t.destacar('.tut-guia', { ms: 1500, etiqueta: 'Guia completo' });
          await t.rolar('.tut-grade', 'meio', 800); await t.mover('.tut-grade .tut >> nth=1'); await t.esperar(700);
        } },
      { fala: 'Clica no vídeo pra assistir. E, no final, marca como assistido: assim você sabe o que já viu.',
        acao: async function (t) {
          await t.clicar('.tut-grade .tut >> nth=0', { depois: 1400 });
          await t.destacar('.vm-f .btn-sec', { ms: 2200, etiqueta: 'Marcar como assistido' });
          await t.clicar('.vm-h button', { depois: 600 });
        } },
      { fala: 'Chegou agora no time? Começa pelo Sou novo: uma trilha de vídeos sobre o sistema, separada por seções.',
        acao: async function (t) { await menu(t, 'novo', 1200); await t.zoom('.onb-sec >> nth=0', 1.25, 1000); await t.esperar(1600); await t.afastar(); } },
      { fala: 'Aqui do lado, o seu progresso: quantas seções você já concluiu... e quantos vídeos assistiu.',
        acao: async function (t) { await t.zoom('.onb-prog', 1.5, 1000); await t.destacar('.onb-prog', { ms: 2600 }); await t.afastar(); } },
      { fala: 'Assistiu um vídeo? Clica em Marcar como assistido.',
        acao: async function (t) { await t.zoom('.vcard >> nth=0', 1.5, 900); await t.clicar('.vcard >> nth=0 >> .vchk', { depois: 1200 }); await t.afastar(); } },
      { fala: 'E cada seção tem um teste rapidinho, de poucas perguntas. Clica em Fazer o teste, escolhe a resposta de cada pergunta, sem pressa... e clica em Corrigir.',
        acao: async function (t) {
          await t.rolar('.onb-quiz >> nth=0'); await t.clicar('.onb-quiz >> nth=0 >> button', { depois: 600 });
          await t.rolar('.onb-quiz >> nth=0', 'topo'); await t.zoom('.onb-quiz >> nth=0', 1.2, 800);
          await t.clicar('.onb-quiz >> nth=0 >> .qz-q >> nth=0 >> .qz-o button >> nth=0', { depois: 500 });
          await t.clicar('.onb-quiz >> nth=0 >> .qz-q >> nth=1 >> .qz-o button >> nth=1', { depois: 500 });
          await t.clicar('.onb-quiz >> nth=0 >> .btn-start', { depois: 900 });
          await t.afastar();
        } },
      { fala: 'Pronto: a nota e a explicação de cada resposta. Quando você conclui todas as seções, aparece o seu certificado... pra mostrar pro seu gestor.',
        acao: async function (t) { await t.rolar('.onb-quiz >> nth=0'); await t.zoom('.onb-quiz >> nth=0', 1.25, 900); await t.esperar(2400); await t.afastar(); await t.topo(900); } }
    ],
    fim: 'Bons estudos! No próximo vídeo: os Simulados.', proximo: 'Próximo vídeo: Simulados'
  },

  sim: {
    nome: 'Simulados', sub: 'Teste o que você sabe e veja a explicação de cada resposta.', topicos: ['Escolha o simulado', 'Responda', 'Corrigir', 'Melhor nota'],
    abre: '[excited] Bora testar o que você sabe? Nos Simulados, você responde, corrige... e aprende com a explicação de cada pergunta.',
    cap: 'Nos Simulados, você testa o que aprendeu.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Simulados. Tem três: Política Comercial, Processos... e Para os novos, com os fundamentos.',
        acao: async function (t) {
          await abrir(t, 'sim'); await t.zoom('.sim-grid', 1.15, 1000);
          await t.mover('.sim-card >> nth=0'); await t.mover('.sim-card >> nth=1'); await t.mover('.sim-card >> nth=2'); await t.afastar();
        } },
      { fala: 'Escolhe um e clica em Começar. O seu nome já vem preenchido, direto do seu perfil.',
        acao: async function (t) { await t.clicar('.sim-card >> nth=0 >> .sim-go', { depois: 900 }); await t.zoom('.nov-name', 1.7, 900); await t.destacar('.nov-name input', { ms: 1600 }); await t.afastar(); } },
      { fala: 'Agora é só responder: lê a pergunta, clica na alternativa que você acha certa... e vai descendo, uma por uma.',
        acao: async function (t) {
          const certas = await t.js(function () { return quizData('sim:' + simKeys()[0]).map(function (q) { return q.c; }); });
          await t.rolar('.qz-q >> nth=0', 'topo'); await t.zoom('.qz-q >> nth=0', 1.25, 900);
          for (let i = 0; i < 3; i++) {
            await t.clicar('.qz-q >> nth=' + i + ' >> .qz-o button >> nth=' + (i === 2 ? (certas[i] + 1) % 4 : certas[i]), { depois: 400 });
            if (i < 2) await t.rolar('.qz-q >> nth=' + (i + 1), 'meio', 600);
          }
          await t.afastar(700);
          // o resto, respondido rapidinho (duas erradas, para mostrar a explicação)
          await t.js(function (cs) { const k = 'sim:' + simKeys()[0]; cs.forEach(function (c, i) { if (i > 2) qPick(k, i, i === 6 ? (c + 1) % 4 : c); }); }, certas);
        } },
      { fala: 'Respondeu todas as perguntas? Lá no final da página, é só clicar em Corrigir.',
        acao: async function (t) { await t.rolar('.qz-f'); await t.zoom('.qz-f', 1.5, 900); await t.clicar('.qz-f .btn-start', { depois: 1000 }); await t.afastar(); } },
      { fala: 'Pronto: a sua nota... e se foi aprovado. A nota mínima é setenta por cento.',
        acao: async function (t) { await t.rolar('.qz-score'); await t.zoom('.qz-score', 1.6, 1000); await t.destacar('.qz-score', { ms: 2200 }); await t.afastar(); } },
      { fala: 'E em cada pergunta, a resposta certa com a explicação. Errou? Aprende ali mesmo.',
        acao: async function (t) { await t.rolar('.qz-q.bad >> nth=0'); await t.zoom('.qz-q.bad >> nth=0', 1.35, 1000); await t.destacar('.qz-q.bad >> nth=0 >> .qz-e', { ms: 2600 }); await t.afastar(); } },
      { fala: 'Quer tentar de novo? É só clicar em Refazer. E o seu melhor resultado fica guardado aqui em cima, no seu histórico.',
        acao: async function (t) {
          await t.rolar('.qz-f'); await t.destacar('.qz-f button:has-text("Refazer")', { ms: 1800 });
          await t.topo(900); await t.zoom('.t-head .rule', 1.5, 900); await t.destacar('.t-head .rule', { ms: 2000, etiqueta: 'Seu histórico' }); await t.afastar();
        } }
    ],
    fim: 'Treino é tudo! No próximo vídeo: Produtos.', proximo: 'Próximo vídeo: Produtos'
  },

  prod: {
    nome: 'Produtos', sub: 'O que a gente vende, pra quem é e o que falar pro cliente.', topicos: ['Categorias', 'Para quem é', 'Benefícios', 'Preço'],
    abre: '[warmly] Na hora de apresentar um produto, bateu a dúvida? Em Produtos tem tudo: pra quem é, os benefícios... e o preço.',
    cap: 'Agora, o grupo Vendas. Começando pelos Produtos.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Produtos, no grupo Vendas do menu. Aqui fica todo o portfólio da Revenda Mais.',
        acao: async function (t) { await abrir(t, 'prod'); } },
      { fala: 'Aqui em cima, você filtra por categoria: vendas e leads, anúncios e marketing, gestão, serviços...',
        acao: async function (t) {
          await t.zoom('#view .chips', 1.5, 1000);
          await t.clicar('#view .chips .chip >> nth=2', { depois: 1100 }); await t.clicar('#view .chips .chip >> nth=3', { depois: 1100 });
          await t.clicar('#view .chips .chip >> nth=0', { depois: 700 }); await t.afastar();
        } },
      { fala: 'Cada card mostra o que é o produto... e pra quem ele é: o perfil de loja que mais aproveita.',
        acao: async function (t) { await t.zoom('.prod >> nth=0', 1.35, 1000); await t.destacar('.prod >> nth=0 >> .prod-desc', { ms: 1800 }); await t.esperar(800); } },
      { fala: 'Depois, os principais benefícios, pra usar na conversa com o cliente... e o preço ou a condição.',
        acao: async function (t) {
          await t.afastar(700); await t.rolar('.prod >> nth=0 >> .prod-ben'); await t.destacar('.prod >> nth=0 >> .prod-ben', { ms: 2200, etiqueta: 'Benefícios' });
          await t.rolar('.prod >> nth=0 >> .prod-price'); await t.destacar('.prod >> nth=0 >> .prod-price', { ms: 1800, etiqueta: 'Preço' });
        } },
      { fala: 'E é só rolar pra conhecer os quinze produtos do portfólio.',
        acao: async function (t) { await t.rolar('.prod >> nth=6', 'meio', 1800); await t.esperar(500); await t.rolar('.prod >> nth=12', 'meio', 1800); await t.topo(1000); } }
    ],
    fim: 'Conhecer o produto é meio caminho pra venda. No próximo vídeo: Política Comercial.', proximo: 'Próximo vídeo: Política Comercial'
  },

  pol: {
    nome: 'Política Comercial', sub: 'Tabelas de preço, regras de alçada e condições.', topicos: ['Planos', 'Adicionais', 'Perguntas frequentes', 'Objetivo das tabelas'],
    abre: '[warmly] Qual é o preço? Até onde dá pra negociar? A resposta tá na Política Comercial.',
    cap: 'Na Política Comercial, os preços e as regras de negociação.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Política Comercial, no grupo Vendas. É aqui que ficam os preços de cada plano.',
        acao: async function (t) { await abrir(t, 'pol'); } },
      { fala: 'Primeiro, a regra de alçada: nenhuma negociação abaixo da Tabela Operacional. Condição especial, só com a Diretoria.',
        acao: async function (t) { await t.zoom('.t-head .rule', 1.55, 1000); await t.destacar('.t-head .rule', { ms: 3000, etiqueta: 'Regra de alçada' }); await t.afastar(); } },
      { fala: 'Na aba Planos, cada plano tem a Tabela Pública, que é a do site... e a Tabela Operacional, o mínimo pra negociar. No mensal e no anual.',
        acao: async function (t) {
          await t.rolar('#view .tb >> nth=0'); await t.zoom('#view .tb >> nth=0', 1.5, 1000);
          await t.destacar('#view .tb >> nth=0 >> td.pub >> nth=0', { ms: 1600, etiqueta: 'Tabela Pública' });
          await t.destacar('#view .tb >> nth=0 >> td.op >> nth=0', { ms: 1800, etiqueta: 'Tabela Operacional' }); await t.afastar();
        } },
      { fala: 'Em Adicionais, os produtos extras: o valor de cada um na Tabela Pública e na Operacional... e as observações.',
        acao: async function (t) { await t.rolar('#view .tabs', 'topo'); await t.clicar('#view .tabs .tab:has-text("Adicionais")', { depois: 1000 }); await t.zoom('#view .tabs', 1.3, 900); await t.esperar(1500); await t.afastar(); } },
      { fala: 'Em Perguntas frequentes, as dúvidas mais comuns sobre preço. Clica na pergunta pra ver a resposta.',
        acao: async function (t) {
          await t.clicar('#view .tabs .tab:has-text("Perguntas")', { depois: 900 });
          await t.clicar('#view .faq >> nth=0', { depois: 900 }); await t.zoom('#view .faq >> nth=0', 1.3, 900); await t.esperar(1800); await t.afastar();
        } },
      { fala: 'E em Objetivo das tabelas, pra que serve cada uma delas.',
        acao: async function (t) { await t.rolar('#view .tabs', 'topo'); await t.clicar('#view .tabs .tab:has-text("Objetivo")', { depois: 1200 }); await t.esperar(1000); } }
    ],
    fim: 'Na dúvida sobre preço, confere a Política antes de passar pro cliente. No próximo vídeo: Objeções de vendas.', proximo: 'Próximo vídeo: Objeções de vendas'
  },

  obj: {
    nome: 'Objeções de vendas', sub: 'O que o cliente diz e como responder, tirado de demonstrações reais.', topicos: ['Objeções', 'Fala pronta', 'Roteiro da demo', 'Checklist'],
    abre: '[warmly] O cliente disse que vai pensar? Que tá caro? Em Objeções de vendas, você vê como responder... com base em demonstrações reais.',
    cap: 'Em Objeções de vendas, o que o cliente diz e como responder.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Objeções de vendas. Tudo aqui saiu de demonstrações gravadas com lojistas de verdade.',
        acao: async function (t) { await abrir(t, 'obj'); await t.zoom('.pb-stats', 1.3, 1000); await t.esperar(1500); await t.afastar(); } },
      { fala: 'A regra de ouro: descubra quem decide nos primeiros cinco minutos... e nunca saia da call sem data e hora de retorno.',
        acao: async function (t) { await t.zoom('.t-head .rule', 1.55, 1000); await t.destacar('.t-head .rule', { ms: 3200, etiqueta: 'Regra de ouro' }); await t.afastar(); } },
      { fala: 'Na lista, cada objeção mostra em quantas demos ela apareceu. E dá pra filtrar: objeções de decisão... ou de contexto.',
        acao: async function (t) {
          await t.rolar('#view .chips', 'topo'); await t.zoom('#view .chips', 1.5, 900);
          await t.clicar('#view .chips .chip >> nth=1', { depois: 1000 }); await t.clicar('#view .chips .chip >> nth=0', { depois: 700 }); await t.afastar(800);
          await t.destacar('.faq.obj >> nth=0 >> .freq', { ms: 1600, etiqueta: 'Em quantas demos' });
        } },
      { fala: 'Clica na objeção pra abrir: o que o lojista disse, o que está por trás, como foi tratada... e como poderia ter sido melhor.',
        acao: async function (t) {
          await t.clicar('.faq.obj >> nth=0 >> .faq-q', { depois: 900 });
          await t.rolar('.faq.obj.open .obj-quote', 'topo'); await t.zoom('.faq.obj.open .obj-quote', 1.35, 900); await t.esperar(1200);
          await t.afastar(700); await t.zoom('.faq.obj.open .obj-cols', 1.2, 1000); await t.esperar(2400); await t.afastar();
        } },
      { fala: 'E no final, a fala pronta. Clica em Copiar fala... e adapta do seu jeito.',
        acao: async function (t) { await t.rolar('.faq.obj.open .obj-fala'); await t.zoom('.faq.obj.open .obj-fala', 1.35, 900); await t.clicar('.faq.obj.open .obj-copy', { depois: 1300 }); await t.afastar(); } },
      { fala: 'Nas outras abas: o roteiro da demo, os argumentos que mais pesam, a hora certa de pedir o fechamento, os erros a evitar... e o checklist da demonstração.',
        acao: async function (t) {
          await t.rolar('#view .tabs', 'topo');
          await t.clicar('#view .tabs .tab:has-text("Roteiro")', { depois: 1500 }); await t.clicar('#view .tabs .tab:has-text("Hora de pedir")', { depois: 1500 });
          await t.clicar('#view .tabs .tab:has-text("Checklist")', { depois: 1500 });
        } }
    ],
    fim: 'Objeção bem tratada vira fechamento. No próximo vídeo: Follow-up.', proximo: 'Próximo vídeo: Follow-up'
  },

  fu: {
    nome: 'Follow-up', sub: 'Sete contatos depois da proposta, com a mensagem pronta.', topicos: ['Trilha do produto', 'Dados do cliente', 'Dias de cada contato', 'Copiar mensagem'],
    abre: '[warmly] Mandou a proposta... e agora? No Follow-up, você tem a trilha completa: o que mandar, e quando mandar.',
    cap: 'No Follow-up, o que mandar depois da proposta, e quando.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Follow-up. São sete contatos em vinte e cinco dias, cada um com um objetivo, até ter um sim... ou um não claro.',
        acao: async function (t) { await abrir(t, 'fu'); await t.zoom('.pb-stats', 1.3, 1000); await t.esperar(2200); await t.afastar(); } },
      { fala: 'Primeiro, escolhe a trilha pelo produto da proposta: a padrão, CRM, Gestão e Nota Fiscal, IA ou Renave.',
        acao: async function (t) { await t.rolar('#view .tabs', 'topo'); await t.zoom('#view .tabs', 1.4, 900); await t.mover('#view .tabs .tab >> nth=2'); await t.clicar('#view .tabs .tab:has-text("CRM")', { depois: 900 }); await t.afastar(); } },
      { fala: 'Depois, preenche os dados do cliente uma vez só: o nome, a dor que ele contou na reunião... e a data da ligação combinada.',
        acao: async function (t) {
          await t.rolar('.fu-campos', 'topo'); await t.zoom('.fu-campos .fu-grid', 1.3, 1000);
          await t.digitar('[data-fu="nome"]', 'Carlos'); await t.clicar('.fu-dores .chip >> nth=0', { depois: 600 });
          await t.clicar('[data-fu="data"]', { depois: 200 }); await t.preencher('[data-fu="data"]', daquiA(3)); await t.esperar(500); await t.afastar();
        } },
      { fala: 'Os dias de cada contato já vêm prontos, contando do envio da proposta. Se precisar, ajusta... e o que cair no fim de semana passa pra segunda.',
        acao: async function (t) { await t.rolar('.fu-cad'); await t.zoom('.fu-cad', 1.3, 1000); await t.destacar('.fu-cad .fu-cad-g', { ms: 2600 }); await t.afastar(); } },
      { fala: 'Aqui, a linha do tempo com a data de cada contato.',
        acao: async function (t) { await t.rolar('#fuLinha'); await t.zoom('#fuLinha', 1.25, 1000); await t.esperar(1600); await t.afastar(); } },
      { fala: 'E em cada contato: o objetivo, o canal... e a mensagem já com o nome do cliente e a dor. É só clicar em Copiar mensagem e colar no WhatsApp.',
        acao: async function (t) {
          await t.rolar('#fu-p-0', 'topo'); await t.zoom('#fu-p-0 .fu-corpo', 1.25, 1000); await t.esperar(1500);
          await t.clicar('#fu-p-0 .fu-caixa .btn-copy', { depois: 1200 }); await t.afastar();
        } },
      { fala: 'Em alguns contatos, você escolhe um material pra mandar junto, de acordo com a dor do cliente.',
        acao: async function (t) { await t.rolar('#fu-p-1 .fu-matl'); await t.zoom('#fu-p-1 .fu-matl', 1.5, 900); await t.destacar('#fu-p-1 .fu-matl', { ms: 2200 }); await t.afastar(); } },
      { fala: 'E pra não esquecer nenhum: Copiar agenda leva todas as datas pra sua agenda do CRM. Na aba Boas práticas, as regras do bom follow-up.',
        acao: async function (t) {
          await t.rolar('.fu-acoes'); await t.destacar('.fu-acoes .btn-copy', { ms: 2000, etiqueta: 'Copiar agenda' });
          await t.rolar('#view .tabs', 'topo'); await t.clicar('#view .tabs .tab:has-text("Boas práticas")', { depois: 1200 });
        } }
    ],
    fim: 'Todo follow-up tem um motivo. No próximo vídeo: Follow-up SDR.', proximo: 'Próximo vídeo: Follow-up SDR'
  },

  fusdr: {
    nome: 'Follow-up SDR', sub: 'A mensagem certa pra cada situação do lead.', topicos: ['Situação do lead', 'Dados do cliente', 'Copiar e colar'],
    abre: '[warmly] SDR, esse é pra você! No Follow-up SDR tem a mensagem certa pra cada situação do lead, prontinha pro WhatsApp.',
    cap: 'No Follow-up SDR, a mensagem certa pra cada situação do lead.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Follow-up SDR, no grupo Vendas. É o follow-up de quem faz a pré-venda.',
        acao: async function (t) { await abrir(t, 'fusdr'); } },
      { fala: 'Primeiro, escolhe a aba pela situação do lead: recebeu a demonstração, não recebeu... ou está no limbo.',
        acao: async function (t) {
          await t.rolar('#view .tabs', 'topo'); await t.zoom('#view .tabs', 1.5, 900);
          await t.clicar('#view .tabs .tab >> nth=1', { depois: 900 }); await t.clicar('#view .tabs .tab >> nth=2', { depois: 900 });
          await t.clicar('#view .tabs .tab >> nth=0', { depois: 700 }); await t.afastar();
        } },
      { fala: 'Preenche o nome do cliente e o comercial que fez a demo. O seu nome já vem preenchido... e a saudação muda sozinha, pelo horário.',
        acao: async function (t) {
          await t.rolar('.fu-campos', 'topo'); await t.zoom('.fu-campos .fu-grid', 1.3, 1000);
          await t.digitar('[data-fs="nome"]', 'Carlos'); await t.digitar('[data-fs="comercial"]', 'Thyago');
          await t.destacar('[data-fs="sdr"]', { ms: 1200 }); await t.destacar('[data-fs="saud"]', { ms: 1300 }); await t.afastar();
        } },
      { fala: 'Repara no aviso: ele mostra se ainda falta preencher alguma coisa. Tudo certo? É só copiar.',
        acao: async function (t) { await t.zoom('#fsDica', 1.8, 900); await t.destacar('#fsDica', { ms: 2200 }); await t.afastar(); } },
      { fala: 'Começa pelo modelo um. Se não houver resposta, segue pra segunda tentativa... e, por último, a mensagem de encerramento.',
        acao: async function (t) {
          await t.rolar('#fsLinha'); await t.zoom('#fsLinha', 1.3, 900); await t.esperar(1200); await t.afastar(700);
          await t.rolar('#fs-p-0', 'topo'); await t.zoom('#fs-p-0 .fu-caixa', 1.25, 1000); await t.clicar('#fs-p-0 .fu-caixa .btn-copy', { depois: 1200 }); await t.afastar();
        } },
      { fala: 'E pra levar a sequência inteira de uma vez: Copiar toda a sequência.',
        acao: async function (t) { await t.rolar('.fu-acoes'); await t.zoom('.fu-acoes', 1.7, 900); await t.destacar('.fu-acoes .btn-copy', { ms: 1800 }); await t.afastar(); } }
    ],
    fim: 'Uma situação, uma aba, uma mensagem por vez. No próximo vídeo: Dor × Solução.', proximo: 'Próximo vídeo: Dor × Solução'
  },

  dor: {
    nome: 'Dor × Solução', sub: 'A dor que o cliente traz e o que o Revenda Mais entrega.', topicos: ['Filtre por módulo', 'Pergunte ao cliente', 'O que resolve'],
    abre: '[warmly] O cliente contou uma dor... e qual produto resolve? Em Dor × Solução, você vê lado a lado.',
    cap: 'Em Dor × Solução, a dor do cliente e o que resolve.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Dor × Solução, no fim do grupo Vendas.',
        acao: async function (t) { await abrir(t, 'dor'); } },
      { fala: 'Do lado esquerdo, a dor do cliente... e, do direito, o que o Revenda Mais entrega pra resolver.',
        acao: async function (t) {
          await t.rolar('.dor-mx-r >> nth=0'); await t.zoom('.dor-mx-r >> nth=0', 1.2, 1000);
          await t.destacar('.dor-mx-d >> nth=0', { ms: 1700, etiqueta: 'A dor' }); await t.destacar('.dor-mx-s >> nth=0', { ms: 1700, etiqueta: 'A solução' });
        } },
      { fala: 'Embaixo da dor, uma pergunta pronta pra fazer o cliente falar dela. E do lado, o produto, a solução e os benefícios.',
        acao: async function (t) { await t.destacar('.dor-mx-q >> nth=0', { ms: 2000, etiqueta: 'Pergunte ao cliente' }); await t.destacar('.dor-mx-ben >> nth=0', { ms: 2000 }); await t.afastar(); } },
      { fala: 'Usa os filtros aqui em cima pra ver só um módulo: CRM, IA SDR, Renave...',
        acao: async function (t) {
          await t.topo(800); await t.zoom('#view .chips', 1.35, 1000);
          await t.clicar('#view .chips .chip:has-text("CRM")', { depois: 1000 }); await t.clicar('#view .chips .chip:has-text("IA SDR")', { depois: 1000 }); await t.afastar(800);
          await t.rolar('.dor-mx-r >> nth=1', 'meio', 1300);
        } },
      { fala: 'Dica: usa junto com o Follow-up. A dor que o cliente contou vira o assunto da mensagem.',
        acao: async function (t) { await t.topo(800); await t.clicar('#view .chips .chip >> nth=0', { depois: 800 }); await t.destacar('.nav-x[data-v="fu"]', { ms: 2200, etiqueta: 'Follow-up' }); } }
    ],
    fim: 'Dor bem entendida, solução bem vendida. No próximo vídeo: Materiais e Direcionamentos.', proximo: 'Próximo vídeo: Materiais e Direcionamentos'
  },

  apoio: {
    nome: 'Materiais e Direcionamentos', sub: 'Os arquivos de apoio e os links pra cada solicitação.', topicos: ['Materiais', 'Formulários', 'Ferramentas', 'Copiar link'],
    abre: '[warmly] Precisa de um material pra mandar pro cliente? Ou do formulário certo pra uma solicitação? Tá tudo no grupo Apoio.',
    cap: 'No Apoio, os materiais e os direcionamentos.',
    cenas: [
      { fala: 'Nos Processos Comerciais, clica em Materiais. Aqui ficam os arquivos de apoio: playbooks, e-books, manuais e modelos.',
        acao: async function (t) { await abrir(t, 'lib'); await t.zoom('.lib-g >> nth=1', 1.2, 1000); await t.esperar(1600); await t.afastar(); } },
      { fala: 'Filtra pelo módulo aqui em cima... e clica em Abrir pra ver, ou em Baixar.',
        acao: async function (t) {
          await t.zoom('#view .chips', 1.6, 900); await t.clicar('#view .chips .chip >> nth=2', { depois: 900 }); await t.afastar(700);
          await t.destacar('#view .mat-open >> nth=0', { ms: 1600 }); await t.clicar('#view .chips .chip >> nth=0', { depois: 600 });
        } },
      { fala: 'Em Direcionamentos ficam os formulários, as ferramentas e os links pra cada solicitação.',
        acao: async function (t) { await menu(t, 'dir', 1100); await t.zoom('.dgrid >> nth=0', 1.15, 1000); await t.esperar(1500); await t.afastar(); } },
      { fala: 'Na dúvida, começa pelo formulário de Solicitações Comerciais: ele reúne tudo num lugar só.',
        acao: async function (t) { await t.destacar('.t-head .rule', { ms: 1800 }); await t.zoom('.dcard >> nth=0', 1.6, 1000); await t.destacar('.dcard >> nth=0', { ms: 1800 }); } },
      { fala: 'Clica em Abrir pra ir direto... ou em Copiar link, pra mandar pra alguém.',
        acao: async function (t) { await t.mover('.dcard >> nth=0 >> .mat-open'); await t.esperar(600); await t.clicar('.dcard >> nth=0 >> .dcopy', { depois: 1300 }); await t.afastar(); } }
    ],
    fim: 'Material certo, solicitação no lugar certo. No próximo vídeo: os Módulos.', proximo: 'Próximo vídeo: Módulos'
  },

  mod: {
    nome: 'Módulos', sub: 'Os processos de cada área, passo a passo.', topicos: ['Tópicos', 'Perguntas frequentes', 'Passo a passo', 'Fluxograma'],
    abre: '[warmly] Como funciona um cancelamento? E uma renovação? Os Módulos explicam o processo de cada área... passo a passo.',
    cap: 'Pra fechar, os Módulos: o processo de cada área, passo a passo.',
    cenas: [
      { fala: 'Nos Processos Comerciais, os módulos ficam no fim do menu: Processos, SDR, Renovações, Cancelamentos e outros.',
        acao: async function (t) { await tirarCard(t); await entrarNa(t, 'processos'); await t.esperar(300); await menuFim(t); await t.esperar(900); await t.destacar('#nav', { ms: 2600 }); } },
      { fala: 'Clica no módulo pra abrir os tópicos. Vamos abrir o SDR... e o tópico Leads de Marketing.',
        acao: async function (t) { await t.clicar('#nav .mod-head:has-text("SDR")', { depois: 900 }); await t.clicar('#nav .topic[data-tid="fluxo-sdr"]', { depois: 1200 }); } },
      { fala: 'No topo, a regra principal do processo. E nas abas: as perguntas frequentes, o passo a passo... e o fluxograma.',
        acao: async function (t) {
          await t.zoom('.t-head .rule', 1.5, 1000); await t.destacar('.t-head .rule', { ms: 2200 }); await t.afastar(700);
          await t.zoom('#view .tabs', 1.6, 900); await t.destacar('#view .tabs', { ms: 1800 }); await t.afastar();
        } },
      { fala: 'Clica na pergunta pra ver a resposta. Algumas têm um aviso de atenção em destaque.',
        acao: async function (t) {
          await t.rolar('#view .faq >> nth=6'); await t.clicar('#view .faq >> nth=6', { depois: 900 });
          await t.zoom('#view .faq >> nth=6', 1.3, 900); await t.esperar(2200); await t.afastar();
        } },
      { fala: 'Em Passo a passo, o processo explicado em etapas, com prints.',
        acao: async function (t) { await t.topo(700); await t.clicar('#view .tabs .tab:has-text("Passo a passo")', { depois: 1200 }); await t.rolar('#view .tabs', 'topo'); await t.esperar(1200); } },
      { fala: 'E no Fluxograma, o caminho completo do lead, do começo ao fim.',
        acao: async function (t) { await t.clicar('#view .tabs .tab:has-text("Fluxograma")', { depois: 1400 }); await t.esperar(1200); await t.topo(800); } }
    ],
    fim: 'Seguiu o processo, não tem erro. E lembra: na dúvida, busca nos Processos!', proximo: 'Bora vender!'
  }
};
const ORDEM = ['visao', 'dec', 'trein', 'sim', 'prod', 'pol', 'obj', 'fu', 'fusdr', 'dor', 'apoio', 'mod'];

// vídeo curto de uma parte
const curto = function (id, k) {
  const p = PARTES[k];
  return { id: id, titulo: SECAO + ' · ' + p.nome, inicio: '/', aquecer: ['processos'],
    cenas: [cenaAbertura(SECAO, p.nome, p.sub, p.topicos, p.abre)].concat(p.cenas, [cenaFim(p.fim, p.proximo, SECAO)]) };
};
// vídeo completo com todas as partes
const tudo = function (id) {
  return { id: id, titulo: SECAO + ' · Guia completo', inicio: '/', aquecer: ['processos'],
    cenas: completo({
      secao: SECAO, titulo: 'Guia completo', sub: 'Tudo o que tem nos Processos Comerciais, num vídeo só.', topicos: ['Busca', 'Diretoria', 'Treinamento', 'Vendas', 'Apoio', 'Módulos'],
      fala: '[warmly] Esse é o guia completo dos Processos Comerciais: a nossa central de respostas. Vou passar por cada parte do menu, na ordem... bora lá?',
      partes: ORDEM.map(function (k) { return { nome: PARTES[k].nome, sub: PARTES[k].sub, fala: PARTES[k].cap, cenas: PARTES[k].cenas }; }),
      fim: 'E esses são os Processos Comerciais! Na dúvida, busca primeiro aqui... e boas vendas!', proximo: 'Na dúvida, busca nos Processos. Bora vender!'
    }) };
};
module.exports = { PARTES, ORDEM, curto, tudo };
