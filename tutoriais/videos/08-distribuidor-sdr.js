const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
const amanha = function (h) { const d = new Date(Date.now() + 86400e3); return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) + 'T' + h; };
module.exports = {
  id: '08-distribuidor-sdr', titulo: 'Distribuidor de Leads · SDRs', inicio: '/',
  perfil: { nome: 'Giovanna', email: 'giovanna@revendamais.com.br', fone: '(41) 99999-3333' },
  cenas: [
    cenaAbertura('Distribuidor de Leads', 'Para SDRs', 'O lead certo, pro consultor certo, sem planilha.', ['Rede Web', 'Lead Marketing', 'Fila de reuniões', 'Pular a vez'],
      '[warmly] SDR, esse vídeo é pra você! Bora ver como distribuir os leads no Hub: rápido, sem planilha... e sem errar o consultor.'),
    { fala: 'Na entrada, clica em Distribuidor de Leads... e depois, aqui em cima, em Distribuir.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'distribuidor'); await t.clicar('.mainnav__link[data-route="distribuir"]', { depois: 1000 }); } },
    { fala: 'Primeiro, escolhe de onde veio o lead: Rede Web, Lead Marketing... ou Fila de reuniões.',
      acao: async function (t) { await t.zoom('#distTabs', 1.7, 1000); await t.destacar('#distTabs', { ms: 2600 }); await t.afastar(); } },
    { fala: 'Na Rede Web, digita a cidade do lead... e escolhe na lista. O sistema já mostra quem é o consultor responsável por aquela cidade.',
      acao: async function (t) {
        await t.clicar('#tab-rede', { depois: 400 }); await t.zoom('#panel-rede', 1.35, 1000);
        await t.digitar('#comboRede', 'Campinas', { delay: 120 }); await t.esperar(900);
        await t.clicar('#comboRede-list .combo__opt >> nth=0', { depois: 1000 }); await t.afastar();
      } },
    { fala: 'Olha aqui: Será atribuído a... o consultor certo, sem precisar consultar planilha nenhuma.',
      acao: async function (t) { await t.rolar('#assignBox'); await t.zoom('#assignBox', 1.6, 1000); await t.destacar('#assignBox', { ms: 2500 }); await t.afastar(); } },
    { fala: 'Agora, os dados do lead: o nome da loja, o ID do lead, a data, o canal de onde ele veio... e quem é a SDR.',
      acao: async function (t) {
        await t.rolar('#leadName', 'topo'); await t.zoom('#leadForm', 1.25, 1000);
        await t.digitar('#leadName', 'Leandro Martins - LM Veículos'); await t.digitar('#leadId', '16712345', { delay: 80 });
        await t.escolher('#leadCanal', 'Organic Search'); await t.escolher('#leadSdr', 'Giovanna');
      } },
    { fala: 'Se você já marcou a demonstração, coloca a data e a hora, o status... e o link da reunião.',
      acao: async function (t) {
        await t.clicar('#leadDemo', { depois: 300 }); await t.preencher('#leadDemo', amanha('10:00'));
        await t.escolher('#leadOrigemLead', 'Lead Marketing'); await t.escolher('#leadStatus', 'Demonstração agendada'); await t.digitar('#leadLink', 'https://teams.microsoft.com/meet/exemplo', { delay: 25 });
      } },
    { fala: 'Depois, telefone, e-mail... e uma observação com o resumo da conversa. Quanto mais completo, melhor pro consultor.',
      acao: async function (t) {
        await t.afastar(700); await t.rolar('#leadPhone');
        await t.digitar('#leadPhone', '19981234567', { delay: 60 }); await t.digitar('#leadEmail', 'contato@lmveiculos.com.br', { delay: 35 });
        await t.digitar('#leadNote', 'Loja com 40 carros, quer integrar estoque e portais. Decisor: Leandro.', { delay: 28 });
      } },
    { fala: 'Confere tudo e clica em Registrar distribuição. Pronto: o consultor recebe o aviso na hora!',
      acao: async function (t) { await t.rolar('#btnAssign'); await t.zoom('#btnAssign', 1.5, 900); await t.clicar('#btnAssign', { depois: 1800 }); await t.afastar(); } },
    { fala: 'Agora, a Fila de reuniões. Aqui não tem cidade: o próximo lead de Marketing ou Indicação vai pra quem tem menos no mês, e a tela diz o porquê. Quem está em azul está com leads a menos e recebe antes. Webmotors e pulo não contam. No fim do mês, todo mundo fica com o mesmo número.',
      acao: async function (t) { await t.topo(700); await t.clicar('#tab-fila', { depois: 900 }); await t.zoom('#panel-fila', 1.3, 1000); await t.destacar('#queueNext', { ms: 2200, etiqueta: 'Próximo' }); await t.destacar('#queueList', { ms: 2500 }); } },
    { fala: 'Se o próximo não puder atender, porque está em reunião ou de folga, clica em Pular próximo. Pulo não é lead e não conta: o lead vai pro seguinte, e quem teve a vez pulada não perde nada, volta a concorrer no próximo lead. Escreve o motivo... e fica tudo registrado no histórico.',
      acao: async function (t) {
        await t.clicar('#btnSkip', { depois: 900 }); await t.afastar(700);
        await t.digitar('#skipMotivo', 'Em reunião com cliente', { delay: 45 }); await t.clicar('#modalFoot .btn--accent', { depois: 1500 });
      } },
    { fala: 'Uma dica importante: se o lead já foi distribuído e você registrar o mesmo ID, o sistema pergunta se você quer atualizar o registro que já existe. Assim a fila não anda à toa... e o histórico fica certinho.',
      acao: async function (t) {
        await t.rolar('#leadName', 'topo');
        await t.digitar('#leadName', 'Leandro Martins - LM Veículos', { delay: 25 }); await t.digitar('#leadId', '16712345', { delay: 60 });
        await t.rolar('#btnAssign'); await t.clicar('#btnAssign', { depois: 1200 });
        await t.zoom('.modal__dialog', 1.3, 900); await t.esperar(2500); await t.afastar(600);
        await t.clicar('#modalFoot .btn--accent', { depois: 1200 });
      } },
    { fala: 'E depois da demonstração, não esquece: no Histórico, clica em Editar e marca se a reunião aconteceu. Isso alimenta os números de no-show do time.',
      acao: async function (t) {
        await t.topo(600); await t.clicar('.mainnav__link[data-route="historico"]', { depois: 1000 });
        await t.clicar('#histBody .hist-editar >> nth=0', { depois: 900 }); await t.zoom('#editRealizada', 1.5, 900);
        await t.escolher('#editRealizada', { index: 1 }); await t.afastar(600); await t.clicar('#modalFoot .btn--accent', { depois: 1200 });
      } },
    cenaFim('Lead registrado certinho é consultor preparado e cliente bem atendido. Valeu, time!', 'Bora distribuir!')
  ]
};
