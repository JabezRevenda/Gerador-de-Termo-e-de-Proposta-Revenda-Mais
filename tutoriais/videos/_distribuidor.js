// Cenas do Distribuidor de Leads, uma parte por tela do menu. Os vídeos curtos (30 a 35) usam uma parte cada;
// o vídeo completo (41) junta todas, na mesma ordem, com um capítulo entre elas. Grave depois do semente.js.
const { cenaAbertura, tirarCard, cenaFim, completo, entrarNa } = require('./_base');

const SECAO = 'Distribuidor de Leads';
const amanha = function (h) { const d = new Date(Date.now() + 86400e3); return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) + 'T' + h; };
const rota = function (r) { return '.mainnav__link[data-route="' + r + '"]'; };
// primeira cena de cada parte: tira o cartão, entra no Distribuidor (se ainda não estiver) e abre a tela
const abrir = async function (t, r) {
  await tirarCard(t); await entrarNa(t, 'distribuidor'); await t.esperar(300);
  if (r) await t.clicar(rota(r), { depois: 1100 });
};
const gestao = async function (t, r) { await t.clicar('#navMais', { depois: 600 }); await t.clicar(rota(r), { depois: 1100 }); };
const fecharJanela = async function (t) { await t.clicar('#modal .modal__head [data-close]', { depois: 600 }); };
const janelaAberta = function (t) { return t.js(function () { const m = document.getElementById('modal'); return !!m && !m.hidden; }); };

const PARTES = {
  dash: {
    nome: 'Dashboard', sub: 'A fila, a agenda do dia e os números do mês, numa tela só.', topicos: ['Próximo da fila', 'Agenda do dia', 'Reuniões do mês', 'Avisos'],
    abre: '[warmly] Bora conhecer o Distribuidor de Leads! A primeira tela é o Dashboard: quem é o próximo da fila, a agenda do dia... e os números do mês.',
    cap: 'Primeiro, o Dashboard: a fila, a agenda e os números do mês.',
    cenas: [
      { fala: 'Na entrada, clica em Distribuidor de Leads. Ele abre direto no Dashboard. E aqui em cima, o menu: Distribuir, CRM, Histórico, Indicadores... e Gestão.',
        acao: async function (t) { await abrir(t); await t.zoom('#mainNav', 1.6, 1100); await t.destacar('#mainNav', { ms: 3200 }); await t.afastar(); } },
      { fala: 'Nos números do topo: os leads distribuídos hoje, os do mês, por onde eles chegaram... e quantos consultores estão no rodízio.',
        acao: async function (t) { await t.zoom('.grid--kpi >> nth=0', 1.3, 1100); await t.esperar(3600); await t.afastar(); } },
      { fala: 'Aqui, o próximo da fila, com o porquê: quem tem menos leads de Marketing e Indicação no mês recebe antes. Embaixo, quem foi o último. Quem é SDR clica em Atribuir lead e já cai na fila.',
        acao: async function (t) {
          await t.zoom('.next-card', 1.5, 1000); await t.destacar('#dashNextPorque', { ms: 2600, etiqueta: 'O porquê' });
          await t.esperar(900); await t.mover('.next-card .btn--accent'); await t.destacar('.next-card .btn--accent', { ms: 1800 }); await t.afastar();
        } },
      { fala: 'Do lado, a agenda do dia: as demonstrações de hoje e de amanhã, com o horário, o lead e o consultor. Clica em Entrar pra abrir a reunião.',
        acao: async function (t) {
          await t.zoom('#dashAgenda', 1.3, 1000); await t.esperar(1200);
          await t.clicar('#agendaDias button >> nth=1', { depois: 1100 }); await t.clicar('#agendaDias button >> nth=0', { depois: 700 });
          await t.destacar('#dashAgenda >> text=Entrar >> nth=0', { ms: 1600 }); await t.afastar();
        } },
      { fala: 'Em Últimos leads distribuídos, os mais recentes: com o canal, o consultor, a SDR... e o status.',
        acao: async function (t) { await t.rolar('#dashRecent'); await t.zoom('#dashRecent', 1.25, 1000); await t.esperar(2400); await t.afastar(); } },
      { fala: 'Em Reuniões do mês: as agendadas, as que aconteceram, os no-shows... e as que ainda faltam confirmar. Clica num número pra ver esses leads no Histórico.',
        acao: async function (t) { await t.rolar('#dashReunKpis'); await t.zoom('#dashReunKpis', 1.25, 1000); await t.mover('#dashReunKpis a >> nth=2'); await t.esperar(2400); await t.afastar(); } },
      { fala: 'E, mais embaixo, o funil do mês, do lead até o ganho... e os números de cada pessoa.',
        acao: async function (t) { await t.rolar('#dashFunil'); await t.zoom('#dashFunil', 1.3, 1000); await t.esperar(2200); await t.afastar(); await t.topo(900); } },
      { fala: 'Por último, o sininho: ativa os avisos no navegador. Chegou lead pra você, ou você é o próximo da fila? Ele avisa, mesmo com o Hub minimizado.',
        acao: async function (t) { await t.zoom('#avisoChip', 1.8, 1000); await t.mover('#avisoChip'); await t.destacar('#avisoChip', { ms: 3000, etiqueta: 'Ativar avisos' }); await t.afastar(); } }
    ],
    fim: 'Esse é o Dashboard! No próximo vídeo, a gente distribui um lead.', proximo: 'Próximo vídeo: Distribuir'
  },

  dist: {
    nome: 'Distribuir', sub: 'O lead certo, pro consultor certo, sem planilha.', topicos: ['Rede Web', 'Lead Marketing', 'Fila de reuniões', 'Pular a vez'],
    abre: '[warmly] SDR, esse vídeo é pra você! Bora distribuir um lead: rápido, sem planilha... e sem errar o consultor.',
    cap: 'Agora, o Distribuir: como mandar cada lead pro consultor certo.',
    cenas: [
      { fala: 'No Distribuidor, clica em Distribuir. Primeiro, escolhe de onde veio o lead: Rede Web, Lead Marketing... ou Fila de reuniões.',
        acao: async function (t) { await abrir(t, 'distribuir'); await t.zoom('#distTabs', 1.7, 1000); await t.destacar('#distTabs', { ms: 2600 }); await t.afastar(); } },
      { fala: 'Na Rede Web, digita a cidade do lead... e escolhe na lista. O sistema já mostra a rede e o consultor responsável.',
        acao: async function (t) {
          await t.clicar('#tab-rede', { depois: 400 }); await t.zoom('#panel-rede', 1.35, 1000);
          await t.digitar('#comboRede', 'Campinas', { delay: 120 }); await t.esperar(700);
          await t.clicar('#comboRede-list .combo__opt >> nth=0', { depois: 900 }); await t.afastar(800); await t.destacar('#resultRede', { ms: 1800 });
        } },
      { fala: 'Olha aqui: Será atribuído a... o consultor certo, sem consultar planilha nenhuma.',
        acao: async function (t) { await t.rolar('#assignBox'); await t.zoom('#assignBox', 1.6, 1000); await t.destacar('#assignBox', { ms: 2400 }); await t.afastar(); } },
      { fala: 'Agora, os dados do lead: o nome da loja, o CNPJ, o ID do lead... e a data, que já vem com o dia de hoje.',
        acao: async function (t) {
          await t.rolar('#leadName', 'topo'); await t.zoom('#leadName', 1.35, 1000);
          await t.digitar('#leadName', 'Leandro Martins - LM Veículos'); await t.digitar('#leadCnpj', '11222333000181', { delay: 45 });
          await t.digitar('#leadId', '16712345', { delay: 60 }); await t.destacar('#leadDate', { ms: 1200 });
        } },
      { fala: 'A origem já vem certa pela aba. Escolhe o canal e a SDR... e, se já marcou a demonstração, a data, a hora e o status.',
        acao: async function (t) {
          await t.destacar('#leadOrigemLead', { ms: 1200 });
          await t.escolher('#leadCanal', 'Webmotors'); await t.escolher('#leadSdr', 'Giovanna');
          await t.clicar('#leadDemo', { depois: 300 }); await t.preencher('#leadDemo', amanha('10:00')); await t.esperar(400);
          await t.escolher('#leadStatus', 'Demonstração agendada');
        } },
      { fala: 'Depois, o link da reunião, o telefone, o e-mail... e uma observação com o resumo da conversa. Quanto mais completo, melhor pro consultor: ele chega na reunião sabendo tudo.',
        acao: async function (t) {
          await t.afastar(700); await t.rolar('#leadLink');
          await t.digitar('#leadLink', 'https://teams.microsoft.com/meet/exemplo', { delay: 15 }); await t.digitar('#leadPhone', '19981234567', { delay: 55 });
          await t.digitar('#leadEmail', 'contato@lmveiculos.com.br', { delay: 24 });
          await t.rolar('#leadNote'); await t.digitar('#leadNote', 'Loja com 40 carros, quer integrar estoque. Decisor: Leandro.', { delay: 20 });
        } },
      { fala: 'Confere tudo e clica em Registrar distribuição. Pronto: o consultor recebe o aviso na hora!',
        acao: async function (t) {
          await t.rolar('#btnAssign'); await t.zoom('#btnAssign', 1.5, 900); await t.clicar('#btnAssign', { depois: 1500 });
          if (await janelaAberta(t)) await t.clicar('#modalFoot .btn--accent', { depois: 1200 });
          await t.afastar();
        } },
      { fala: 'No Lead Marketing é igual, mas a busca é por cidade ou por bairro: pras capitais e regiões divididas por bairro.',
        acao: async function (t) { await t.topo(800); await t.clicar('#tab-mkt', { depois: 900 }); await t.zoom('#panel-mkt', 1.35, 1000); await t.mover('#comboMkt'); await t.esperar(1600); await t.afastar(); } },
      { fala: 'Na Fila de reuniões, o próximo lead de Marketing ou Indicação vai pra quem tem menos no mês, e a tela diz o porquê. Depois dele, quem tem menos segue, na ordem dos próximos. Em azul, quem está com leads a menos. Webmotors e pulo não contam. No fim do mês, todo mundo fica com o mesmo número.',
        acao: async function (t) {
          await t.clicar('#tab-fila', { depois: 900 }); await t.zoom('.queue-summary', 1.4, 1000);
          await t.destacar('#queueNextNote', { ms: 2200, etiqueta: 'O porquê' }); await t.afastar(700);
          await t.zoom('#queueProximos', 1.5, 1000); await t.destacar('#queueProximos', { ms: 2200, etiqueta: 'Ordem dos próximos' }); await t.afastar(700);
          await t.zoom('#queueList', 1.25, 1000); await t.destacar('#queueList', { ms: 2400, etiqueta: 'Azul: leads a menos' }); await t.afastar(700);
          await t.rolar('.queue-note'); await t.destacar('.queue-note', { ms: 2800, etiqueta: 'Como a fila decide' });
        } },
      { fala: 'O próximo não pode atender, porque está em reunião ou de folga? Clica em Pular próximo. Pulo não é lead e não conta: o lead vai pro seguinte, e quem foi pulado não perde nada, volta a concorrer no próximo lead. Escreve o motivo... e fica tudo registrado no histórico.',
        acao: async function (t) {
          await t.clicar('#btnSkip', { depois: 900 }); await t.zoom('#modal .modal__dialog', 1.2, 900);
          await t.destacar('#modal .skip-explica', { ms: 2600, etiqueta: 'Não conta' });
          await t.digitar('#skipMotivo', 'Em reunião com cliente', { delay: 45 }); await t.afastar(600);
          await t.clicar('#modalFoot .btn--accent', { depois: 1500 });
        } },
      { fala: 'E aqui embaixo, quantos leads de Marketing e Indicação cada vendedor recebeu: hoje, nos últimos sete dias... ou no mês.',
        acao: async function (t) {
          await t.rolar('#leadsVendLista'); await t.zoom('#leadsVendLista', 1.25, 1000);
          await t.clicar('#leadsVendPeriodo button[data-p="mes"]', { depois: 1200 }); await t.afastar(); await t.topo(800);
        } }
    ],
    fim: 'Lead registrado certinho é consultor preparado e cliente bem atendido. No próximo vídeo: o CRM.', proximo: 'Próximo vídeo: CRM'
  },

  crm: {
    nome: 'CRM', sub: 'Os leads em colunas, por status: do aguardando ao ganho.', topicos: ['Kanban', 'Mover o status', 'Ficha do lead', 'Filtros e lista'],
    abre: '[warmly] Agora, o CRM do Distribuidor: todos os leads em colunas, por status. Dá pra ver o funil inteiro de uma vez só.',
    cap: 'No CRM, os leads em colunas, por status.',
    cenas: [
      { fala: 'No Distribuidor, clica em CRM. Cada coluna é um status: aguardando, demonstração agendada, em negociação, ganho... e perdido.',
        acao: async function (t) { await abrir(t, 'crm'); await t.zoom('#crmQuadro', 1.1, 1100); await t.esperar(2200); await t.afastar(); } },
      { fala: 'Em cada cartão: o lead, o ID, a SDR, o canal, o responsável... e a data.',
        acao: async function (t) { await t.zoom('.crm-card >> nth=0', 1.9, 1000); await t.destacar('.crm-card >> nth=0', { ms: 2400 }); await t.afastar(); } },
      { fala: 'O status mudou? Arrasta o cartão pra outra coluna. Fica tudo registrado na linha do tempo do lead.',
        acao: async function (t) {
          try { await t.arrastar('.crm-col >> nth=1 >> .crm-card >> nth=0', '.crm-col >> nth=3 >> .crm-col__lista'); } catch (e) { console.error('arrastar', e.message); }
          if (await janelaAberta(t)) { await t.esperar(900); await t.clicar('#modalFoot .btn--accent', { depois: 900 }); }
          await t.esperar(900);
        } },
      { fala: 'Clica no cartão pra abrir a ficha completa: os dados do lead, o status... e o histórico de tudo o que aconteceu com ele.',
        acao: async function (t) { await t.clicar('.crm-col >> nth=3 >> .crm-card >> nth=0', { depois: 1100 }); await t.zoom('#modal .modal__dialog', 1.15, 1000); await t.esperar(2600); await t.afastar(600); await fecharJanela(t); } },
      { fala: 'Lá em cima, você busca pelo lead, ID ou telefone, e filtra por consultor, SDR ou canal. E esses botões separam os em aberto, os ganhos e os perdidos.',
        acao: async function (t) {
          await t.zoom('#crmBusca', 1.5, 900); await t.digitar('#crmBusca', 'Prado', { delay: 110 }); await t.esperar(1200);
          await t.preencher('#crmBusca', ''); await t.afastar(700);
          await t.zoom('#crmChips', 1.6, 900); await t.clicar('#crmChips button >> nth=2', { depois: 500 }); await t.afastar(600);
          // com o filtro, os ganhos ficam na última coluna, fora da tela: rola o quadro até ela e volta
          await t.js(function () { const q = document.getElementById('crmQuadro'); q.scrollTo({ left: q.scrollWidth, behavior: 'smooth' }); }); await t.esperar(1800);
          await t.js(function () { document.getElementById('crmQuadro').scrollTo({ left: 0, behavior: 'smooth' }); }); await t.esperar(700);
          await t.clicar('#crmChips button >> nth=0', { depois: 700 });
        } },
      { fala: 'E se preferir ver tudo em lista, com uma linha por lead, clica em Lista.',
        acao: async function (t) { await t.clicar('.crm-vista[data-vista="lista"]', { depois: 1600 }); await t.esperar(800); await t.clicar('.crm-vista[data-vista="kanban"]', { depois: 800 }); } }
    ],
    fim: 'Status em dia é número certo pra todo mundo. No próximo vídeo: o Histórico.', proximo: 'Próximo vídeo: Histórico'
  },

  hist: {
    nome: 'Histórico', sub: 'Tudo o que foi distribuído, com filtros e relatórios prontos.', topicos: ['Busca e filtros', 'Relatórios prontos', 'Reuniões e no-show', 'Editar e exportar'],
    abre: '[warmly] No Histórico fica tudo o que foi distribuído. É aqui que você completa as informações do lead... e tira os relatórios.',
    cap: 'No Histórico, tudo o que foi distribuído.',
    cenas: [
      { fala: 'No Distribuidor, clica em Histórico. Aqui em cima, a busca: pelo ID, pelo nome do lead, pelo telefone...',
        acao: async function (t) { await abrir(t, 'historico'); await t.zoom('#histSearch', 1.4, 1000); await t.destacar('#histSearch', { ms: 1600 }); await t.afastar(); } },
      { fala: 'E os filtros: período, tipo de consultor, consultor, origem, canal, SDR, status... E dá pra marcar várias opções em cada um.',
        acao: async function (t) {
          await t.zoom('#histFiltros', 1.35, 1000); await t.clicar('#histF-consultor', { depois: 700 });
          await t.clicar('#histP-consultor .rel-opcao >> nth=1', { depois: 600 }); await t.clicar('#histP-consultor .rel-opcao >> nth=2', { depois: 900 });
          await t.clicar('#histP-consultor .rel-link', { depois: 500 }); await t.page.keyboard.press('Escape'); await t.esperar(400); await t.afastar();
        } },
      { fala: 'Tá com pressa? Os Relatórios prontos aplicam os filtros com um clique: ganhos, perdidos, no-show, a confirmar...',
        acao: async function (t) {
          await t.zoom('#histProntos', 1.4, 1000); await t.clicar('#histProntos [data-id="ganhos"]', { depois: 1300 }); await t.afastar(700);
          await t.esperar(800); await t.clicar('#histProntos [data-id="ganhos"]', { depois: 700 });
        } },
      { fala: 'Em Reuniões e no-show, o resumo do período: as agendadas, as que tiveram reunião, os no-shows... e o comparecimento.',
        acao: async function (t) { await t.rolar('#histReunioes'); await t.zoom('#histReunioes', 1.25, 1000); await t.esperar(2600); await t.afastar(); } },
      { fala: 'Pra completar as informações de um lead, clica em Editar. Depois da reunião, marca em Realizada se teve, ou não teve, a reunião. É assim que a gente mede o no-show do time.',
        acao: async function (t) {
          // um lead com a demonstração de hoje cedo (semente.js): reunião no futuro não pode ser marcada como realizada
          const ed = '#histBody .hist-editar[aria-label^="Editar Ricardo Nunes"]';
          await t.rolar(ed); await t.clicar(ed, { depois: 1000 });
          await t.zoom('#editRealizada', 1.5, 900); await t.escolher('#editRealizada', 'Sim'); await t.afastar(700);
        } },
      { fala: 'Atualiza o status também... e clica em Salvar.',
        acao: async function (t) { await t.escolher('#editStatus', 'Em negociação'); await t.clicar('#modalFoot .btn--accent', { depois: 1300 }); } },
      { fala: 'E pra tirar um relatório: Exportar relatório. Você confere a prévia... e baixa a planilha.',
        acao: async function (t) {
          await t.topo(800); await t.clicar('#btnHistExport', { depois: 1100 }); await t.zoom('#modal .modal__dialog', 1.1, 1000);
          await t.esperar(2400); await t.afastar(600); await fecharJanela(t);
        } }
    ],
    fim: 'Histórico em dia é relatório certo. No próximo vídeo: os Indicadores.', proximo: 'Próximo vídeo: Indicadores'
  },

  ind: {
    nome: 'Indicadores', sub: 'Os números do time: distribuição, reuniões e conversão.', topicos: ['Período e filtros', 'Distribuição', 'Reuniões', 'Por consultor'],
    abre: '[warmly] Gestor, esse é pra você! Nos Indicadores, você acompanha a distribuição, as reuniões... e a conversão do time.',
    cap: 'Nos Indicadores, os números do time pra gestão.',
    cenas: [
      { fala: 'No Distribuidor, clica em Indicadores: são os números do time. Primeiro, escolhe o período: hoje, sete dias, este mês... ou as datas que quiser.',
        acao: async function (t) {
          await abrir(t, 'indicadores'); await t.zoom('#indPeriodos', 1.6, 1000);
          await t.clicar('#indPeriodos button >> nth=1', { depois: 800 }); await t.clicar('#indPeriodos button >> nth=2', { depois: 600 }); await t.afastar();
        } },
      { fala: 'E filtra por consultores internos ou externos, pela origem do lead... ou pela SDR.',
        acao: async function (t) { await t.destacar('#indGrupo', { ms: 1300 }); await t.destacar('#indOrigem', { ms: 1300 }); await t.destacar('#indSdr', { ms: 1300 }); } },
      { fala: 'Em Distribuição: os leads distribuídos, quanto foi pra internos e pra externos, os ganhos, os perdidos... e os pulos da fila. Cada número vem comparado com o mês anterior.',
        acao: async function (t) { await t.rolar('#indKpisDist', 'topo'); await t.zoom('#indKpisDist', 1.2, 1000); await t.esperar(3400); await t.afastar(); } },
      { fala: 'Clica em qualquer número... e ele abre esses leads no Histórico, já filtrados.',
        acao: async function (t) { await t.clicar('#indKpisDist a >> nth=3', { depois: 1800 }); await t.esperar(800); await t.clicar(rota('indicadores'), { depois: 1100 }); } },
      { fala: 'Em Reuniões dos consultores internos: agendadas, as que tiveram reunião, no-show, negociação direta... e o tempo médio até a demonstração.',
        acao: async function (t) { await t.rolar('#indKpisReun', 'topo'); await t.zoom('#indKpisReun', 1.2, 1000); await t.esperar(3000); await t.afastar(); } },
      { fala: 'Depois, o funil, do lead até o ganho... a origem dos leads... e como eles estão hoje no CRM.',
        acao: async function (t) { await t.rolar('#indFunil', 'topo'); await t.esperar(1600); await t.rolar('#indStatus'); await t.zoom('#indStatus', 1.3, 900); await t.esperar(1400); await t.afastar(); } },
      { fala: 'E no fim: os leads distribuídos por dia... e a tabela por consultor. Clica no título da coluna pra ordenar.',
        acao: async function (t) { await t.rolar('#indSerie'); await t.esperar(1500); await t.rolar('#indConsultores'); await t.zoom('#indConsultores', 1.2, 1000); await t.esperar(1800); await t.afastar(); await t.topo(900); } }
    ],
    fim: 'Número na mão, decisão certa. No próximo vídeo: a Gestão do Distribuidor.', proximo: 'Próximo vídeo: Gestão'
  },

  gest: {
    nome: 'Gestão', sub: 'Bases, conversão, qualidade e ajustes do Distribuidor.', topicos: ['Bases', 'Conversão', 'Qualidade', 'Ajustes'],
    abre: '[warmly] E pra quem cuida do Distribuidor: o menu Gestão. É aqui que ficam as bases, a conversão, a qualidade dos dados... e os ajustes.',
    cap: 'Pra fechar, a Gestão: as bases e os ajustes do Distribuidor.',
    cenas: [
      { fala: 'No Distribuidor, clica em Gestão... e depois em Bases. Aqui ficam as cidades da Rede Web, as áreas do Lead Marketing, os consultores do rodízio, as SDRs... e os canais e status.',
        acao: async function (t) { await abrir(t); await gestao(t, 'bases'); await t.zoom('#baseTabs', 1.6, 1000); await t.destacar('#baseTabs', { ms: 3200 }); await t.afastar(); } },
      { fala: 'Pesquisa, filtra por estado ou por responsável... e clica em Novo pra incluir. Pra mudar um registro, é só clicar no lápis.',
        acao: async function (t) {
          await t.zoom('#baseSearch', 1.4, 900); await t.digitar('#baseSearch', 'Curitiba', { delay: 100 }); await t.esperar(900);
          await t.afastar(700); await t.destacar('#btnBaseAdd', { ms: 1500, etiqueta: 'Novo' });
          await t.destacar('#baseBody tr >> nth=0', { ms: 1400 }); await t.preencher('#baseSearch', '');
        } },
      { fala: 'Em Consultores do rodízio, a ordem da fila: quem entra, quem sai... e os consultores externos.',
        acao: async function (t) { await t.clicar('#btab-consultores', { depois: 1000 }); await t.zoom('#bpanel', 1.15, 1000); await t.esperar(2200); await t.afastar(); } },
      { fala: 'Em Conversão, você importa a planilha de leads e conversão... e vê quanto cada consultor e cada canal converteu.',
        acao: async function (t) { await gestao(t, 'conversao'); await t.zoom('#cvEmpty', 1.35, 1000); await t.esperar(2200); await t.afastar(); } },
      { fala: 'Em Qualidade, o sistema procura erros nas bases que podem mandar um lead pro consultor errado: cidade duplicada, nome escrito diferente... É só clicar em Editar e corrigir.',
        acao: async function (t) { await gestao(t, 'qualidade'); await t.zoom('#qualityArea .card >> nth=0', 1.3, 1000); await t.esperar(3200); await t.afastar(); } },
      { fala: 'E em Ajustes, o backup completo: as bases, o rodízio e o histórico num arquivo só.',
        acao: async function (t) { await gestao(t, 'ajustes'); await t.zoom('#btnBackup', 1.7, 1000); await t.destacar('#btnBackup', { ms: 2000 }); await t.afastar(); } }
    ],
    fim: 'Base certa, lead no consultor certo. Valeu, time!', proximo: 'Bora distribuir!'
  }
};
const ORDEM = ['dash', 'dist', 'crm', 'hist', 'ind', 'gest'];

const curto = function (id, k) {
  const p = PARTES[k];
  return { id: id, titulo: SECAO + ' · ' + p.nome, inicio: '/', aquecer: ['distribuidor'],
    cenas: [cenaAbertura(SECAO, p.nome, p.sub, p.topicos, p.abre)].concat(p.cenas, [cenaFim(p.fim, p.proximo, SECAO)]) };
};
const tudo = function (id) {
  return { id: id, titulo: SECAO + ' · Guia completo', inicio: '/', aquecer: ['distribuidor'],
    cenas: completo({
      secao: SECAO, titulo: 'Guia completo', sub: 'Do lead que chega até os números do time, num vídeo só.', topicos: ORDEM.map(function (k) { return PARTES[k].nome; }),
      fala: '[warmly] Esse é o guia completo do Distribuidor de Leads: do lead que chega... até os números do time. Vou passar por cada tela, na ordem. Bora?',
      partes: ORDEM.map(function (k) { return { nome: PARTES[k].nome, sub: PARTES[k].sub, fala: PARTES[k].cap, cenas: PARTES[k].cenas }; }),
      fim: 'E esse é o Distribuidor de Leads! Lead registrado certinho, status em dia... e número certo pra todo mundo. Boas vendas!', proximo: 'Bora distribuir!'
    }) };
};
module.exports = { PARTES, ORDEM, curto, tudo };
