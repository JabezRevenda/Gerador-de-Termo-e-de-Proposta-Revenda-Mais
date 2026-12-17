// Hub Comercial: o guia completo. Junta as cenas dos vídeos 01 a 06 (sem a abertura e o fim de cada um), com um capítulo
// entre eles. A narração das cenas repetidas vem dos vídeos curtos (motor.js reaproveita o áudio da mesma fala).
const { completo } = require('./_base');
const meio = function (v) { return v.cenas.slice(1, -1); };
const renov = require('./01-renovacao'), crm = require('./02-crm'), prop = require('./03-propostas'),
  termo = require('./04-termo-ia'), ctl = require('./05-controle'), calc = require('./06-calculadora');
// no vídeo completo já estamos dentro do Hub: a primeira cena do CRM não fala da entrada
const crmCenas = meio(crm);
crmCenas[0] = Object.assign({}, crmCenas[0], { fala: 'No Hub, clica em CRM, aqui em cima.' });
module.exports = {
  id: '40-hub-completo', titulo: 'Hub Comercial · Guia completo', inicio: '/',
  preparar: crm.preparar,
  cenas: completo({
    secao: 'Hub Comercial', titulo: 'Guia completo', sub: 'Renovação, CRM, propostas, termos, Controle e Calculadora, num vídeo só.',
    topicos: ['Renovação', 'CRM com IA', 'Propostas', 'Termo de Adesão IA', 'Controle', 'Calculadora'],
    fala: '[warmly] Esse é o guia completo do Hub Comercial: tudo o que você usa pra renovar, vender e acompanhar o seu mês. Vou passar por cada aba, na ordem... bora?',
    partes: [
      { nome: 'Renovação', sub: 'Do termo de renovação até o e-mail pro financeiro.', fala: 'Primeiro, a Renovação: do termo até o e-mail pro financeiro.', cenas: meio(renov) },
      { nome: 'CRM com IA', sub: 'Da reunião à ficha do lead, com feedback e a proposta já preenchida.', fala: 'Agora, o CRM com IA: da reunião à ficha do lead.', cenas: crmCenas },
      { nome: 'Propostas', sub: 'Proposta comercial e proposta de renovação, prontas em minutos.', fala: 'Depois, as Propostas: a comercial e a de renovação.', cenas: meio(prop) },
      { nome: 'Termo de Adesão IA', sub: 'O contrato do agente de pré-vendas com IA, em poucos cliques.', fala: 'Agora, o Termo de Adesão da IA.', cenas: meio(termo) },
      { nome: 'Controle', sub: 'Renovações, metas, reuniões e documentos num lugar só.', fala: 'Depois, o Controle: o seu painel do mês.', cenas: meio(ctl) },
      { nome: calc.PARTE.nome, sub: calc.PARTE.sub, fala: calc.PARTE.cap, cenas: calc.PARTE.cenas }
    ],
    fim: 'E esse é o Hub Comercial! Tudo o que você gera fica guardado no seu Controle. Qualquer dúvida, chama o time... e boas vendas!', proximo: 'Qualquer dúvida, chama o time. Bora vender!'
  })
};
