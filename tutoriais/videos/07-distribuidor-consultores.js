const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
module.exports = {
  id: '07-distribuidor-consultores', titulo: 'Distribuidor de Leads · Consultores', inicio: '/',
  perfil: { nome: 'Thyago', email: 'thyago@revendamais.com.br', fone: '(41) 99999-2222' },
  cenas: [
    cenaAbertura('Distribuidor de Leads', 'Para consultores', 'Sua vez na fila, seus leads e suas reuniões, em tempo real.', ['Dashboard', 'Avisos', 'Histórico', 'Status e no-show'],
      '[warmly] Consultor, esse aqui é pra você! Vou te mostrar como acompanhar a fila, os seus leads... e como manter o status em dia no Distribuidor.'),
    { fala: 'Na entrada, clica em Distribuidor de Leads. Ele abre direto no Dashboard.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'distribuidor'); await t.esperar(1000); } },
    { fala: 'Logo de cara, você vê quem é o próximo da fila de reuniões. E aqui em cima, esse nome aparece em qualquer tela.',
      acao: async function (t) { await t.zoom('.next-card', 1.45, 1100); await t.esperar(1800); await t.afastar(800); await t.zoom('.next-chip >> nth=0', 1.8, 1000); await t.destacar('.next-chip >> nth=0', { ms: 2000 }); await t.afastar(); } },
    { fala: 'E não precisa ficar de olho na tela: clicando no sininho, você ativa os avisos no navegador. Quando chegar um lead pra você, ou quando você for o próximo da fila... ele te avisa, mesmo com o Hub minimizado.',
      acao: async function (t) { await t.zoom('#avisoChip', 1.8, 1000); await t.mover('#avisoChip'); await t.destacar('#avisoChip', { ms: 4500, etiqueta: 'Ativar avisos' }); await t.afastar(); } },
    { fala: 'Nos números do topo: os leads distribuídos hoje, os leads do mês, por onde eles chegaram... e quantos consultores estão no rodízio.',
      acao: async function (t) { await t.zoom('.grid--kpi', 1.3, 1100); await t.esperar(4000); await t.afastar(); } },
    { fala: 'Ao lado do próximo da fila, quantos leads cada consultor já recebeu no mês.',
      acao: async function (t) { await t.zoom('#dashByConsultant', 1.4, 1000); await t.esperar(2500); await t.afastar(); } },
    { fala: 'Em Reuniões do mês: quantas foram agendadas, quantas aconteceram, os no-shows... e as que ainda faltam confirmar.',
      acao: async function (t) { await t.rolar('#dashReunKpis'); await t.zoom('#dashReunKpis', 1.35, 1000); await t.esperar(3000); await t.afastar(); } },
    { fala: 'E aqui, as demonstrações de hoje e de amanhã: com o horário, o lead e quem é o consultor.',
      acao: async function (t) { await t.rolar('#dashAgenda'); await t.zoom('#dashAgenda', 1.4, 1000); await t.esperar(2500); await t.afastar(); } },
    { fala: 'No Histórico, fica tudo o que foi distribuído. Dá pra buscar pelo ID ou pelo nome do lead... e filtrar por consultor, canal, status, data...',
      acao: async function (t) { await t.topo(700); await t.clicar('.mainnav__link[data-route="historico"]', { depois: 1000 }); await t.zoom('#histSearch', 1.3, 1000); await t.destacar('#histSearch', { ms: 1500 }); await t.afastar(); } },
    { fala: 'Escolhe o seu nome aqui... e pronto: só os seus leads.',
      acao: async function (t) { await t.escolher('#histConsult', 'Thyago'); await t.esperar(1500); } },
    { fala: 'Tem três jeitos de ver: em lista, em cards...',
      acao: async function (t) { await t.escolher('#histConsult', ''); await t.zoom('.hist-vistas', 1.7, 900); await t.clicar('.hist-vista[data-vista="cards"]', { depois: 600 }); await t.afastar(); await t.esperar(1500); } },
    { fala: 'e no Kanban, por status. No Kanban, quando o status do lead muda, você arrasta o card de uma coluna pra outra. E fica tudo registrado na linha do tempo do lead.',
      acao: async function (t) {
        await t.clicar('.hist-vista[data-vista="kanban"]', { depois: 1200 });
        const card = '#histKanban .kanban__col[data-status="Demonstração agendada"] .hist-card >> nth=0';
        const alvo = '#histKanban .kanban__col[data-status="Em negociação"]';
        await t.mover(card); await t.esperar(300);
        try { await t.arrastar(card, alvo); } catch (e) { console.error('arrastar', e.message); }
        await t.esperar(1500);
      } },
    { fala: 'Pra completar as informações de um lead, volta pra lista e clica em Editar. Depois da reunião, marca em Realizada se teve, ou não teve, a reunião. É assim que a gente mede o no-show do time.',
      acao: async function (t) {
        await t.clicar('.hist-vista[data-vista="lista"]', { depois: 800 });
        await t.clicar('#histBody .hist-editar >> nth=1', { depois: 900 });
        await t.zoom('#editRealizada', 1.5, 900); await t.escolher('#editRealizada', { index: 1 });
        await t.afastar(700);
      } },
    { fala: 'Atualiza o status também... e clica em Salvar.',
      acao: async function (t) { await t.digitar('#editStatus', 'Em negociação', { delay: 40 }); await t.clicar('#modalFoot .btn--accent', { depois: 1200 }); } },
    { fala: 'E se precisar, exporta tudo pro Excel.',
      acao: async function (t) { await t.zoom('#btnHistXlsx', 1.7, 900); await t.destacar('#btnHistXlsx', { ms: 1800 }); await t.afastar(); } },
    cenaFim('Status em dia é número certo pra todo mundo. Valeu, e boas vendas!', 'Próximo vídeo: Distribuidor para SDRs')
  ]
};
