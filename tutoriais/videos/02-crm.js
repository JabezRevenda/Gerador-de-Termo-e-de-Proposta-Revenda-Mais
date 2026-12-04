const fs = require('fs');
const path = require('path');
const { cenaAbertura, tirarCard, cenaFim, entrarNa } = require('./_base');
const RES = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'crm_resultado.json'), 'utf8'));
const TRANSCRICAO = fs.readFileSync(path.join(__dirname, '..', 'transcricao_demo.txt'), 'utf8');
module.exports = {
  id: '02-crm', titulo: 'Hub Comercial · CRM com IA', inicio: '/',
  // A IA de verdade não roda no hub local: a resposta de exemplo (fictícia) chega depois de alguns segundos
  preparar: async function (ctx) {
    await ctx.route('**/api/analisar-reuniao', async function (route) {
      await new Promise(function (ok) { setTimeout(ok, 3500); });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ resultado: RES, provedor: 'demo' }) });
    });
  },
  cenas: [
    cenaAbertura('Hub Comercial', 'CRM com IA', 'Da reunião para a ficha do lead, com proposta e feedback.', ['Cole a transcrição', 'A IA monta a ficha', 'Feedback da reunião'],
      '[excited] Agora, a parte que mais economiza tempo: o CRM com IA! Você conta como foi a reunião... e o Hub monta a ficha do lead, já preenche a proposta e ainda te dá um feedback.'),
    { fala: 'Na entrada, clica em Hub Comercial... e depois, aqui em cima, em CRM.',
      acao: async function (t) { await tirarCard(t); await entrarNa(t, 'hub'); await t.clicar('#tabGrupoCrm', { depois: 900 }); } },
    { fala: 'Primeiro, escolhe se foi uma reunião ou uma ligação. Isso muda o tipo de análise que a IA faz.',
      acao: async function (t) {
        await t.zoom('.modo', 1.9, 1100);
        await t.clicar('.modo [data-modo="ligacao"]', { depois: 900 }); await t.clicar('.modo [data-modo="reuniao"]', { depois: 700 });
        await t.afastar();
      } },
    { fala: 'Aqui, você cola a transcrição da reunião. Pode ser a do Teams, a do Meet... ou, se preferir, conta com as suas palavras como foi.',
      acao: async function (t) {
        await t.zoom('#iaTexto', 1.45, 1000);
        await t.clicar('#iaTexto', { depois: 300 });
        await t.preencher('#iaTexto', TRANSCRICAO);
        await t.esperar(1500);
      } },
    { fala: 'Se quiser, também dá pra anexar o arquivo da transcrição, ou até a gravação da ligação, no botão de mais. E no microfone, você fala em vez de digitar.',
      acao: async function (t) {
        await t.mover('button[onclick*="iaArquivo"]'); await t.destacar('button[onclick*="iaArquivo"]', { ms: 2600, etiqueta: 'Anexar arquivo' });
        await t.mover('#iaFalarBtn'); await t.destacar('#iaFalarBtn', { ms: 2600, etiqueta: 'Falar' });
      } },
    { fala: 'Aí, é só clicar na setinha... e esperar uns segundinhos enquanto a IA lê tudo.',
      acao: async function (t) { await t.clicar('#iaBtn', { depois: 600 }); await t.afastar(); await t.esperar(3500); } },
    { fala: 'Pronto! Olha a ficha do lead montada: dor principal, processo atual, impacto, decisor... tudo organizado do jeito que vai pro CRM.',
      acao: async function (t) { await t.rolar('#cardCrm', 'topo'); await t.zoom('#crm_ficha', 1.35, 1200); await t.esperar(3000); await t.afastar(); } },
    { fala: 'Se precisar ajustar alguma coisa, edita direto no texto. Depois, clica em Copiar ficha para o CRM... e cola lá no CRM.',
      acao: async function (t) { await t.rolar('button[onclick="crmCopiar()"]'); await t.zoom('button[onclick="crmCopiar()"]', 1.5, 1000); await t.clicar('button[onclick="crmCopiar()"]', { depois: 1200 }); await t.afastar(); } },
    { fala: 'Logo abaixo, vem o feedback da reunião: uma nota de zero a dez... e uma análise com SPIN Selling e Gap Selling.',
      acao: async function (t) { await t.rolar('#cardFeedback', 'topo'); await t.zoom('#cardFeedback .fb-topo', 1.5, 1100); await t.esperar(2500); await t.afastar(800); await t.rolar('#cardFeedback .fb-grade'); } },
    { fala: 'E o melhor: ele mostra o que funcionou, onde dá pra melhorar... e até as perguntas que faltaram fazer. É um treino a cada reunião.',
      acao: async function (t) { await t.rolar('#cardFeedback .fb-dica'); await t.zoom('#cardFeedback .fb-dica', 1.3, 1000); await t.esperar(2500); await t.afastar(); } },
    { fala: 'E tem mais: a proposta comercial já vem preenchida com o que foi conversado. É só clicar em Abrir a proposta, revisar... e gerar.',
      acao: async function (t) { await t.rolar('button[onclick="trocarAba(\'proposta\')"]'); await t.clicar('button[onclick="trocarAba(\'proposta\')"]', { depois: 1000 }); await t.topo(600); await t.rolar('#p_cliente'); await t.zoom('#p_cliente', 1.4, 1000); await t.esperar(1500); await t.afastar(); } },
    cenaFim('Tudo isso fica guardado no seu Controle, na parte de Reuniões. No próximo vídeo: propostas!', 'Próximo vídeo: Propostas')
  ]
};
