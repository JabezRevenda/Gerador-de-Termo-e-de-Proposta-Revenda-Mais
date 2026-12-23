// As cadências do SDR: as mensagens prontas e as contas de dias e contatos. Usado no Processos (Follow-up SDR) e na ferramenta
// Leads (distribuidor.html, para marcar na ficha do lead as mensagens enviadas). Mudou aqui, vale nas duas.

/* mensagens iguais nas três cadências */
const FS_MSG_VALOR=`Oi, [Nome], tudo bem?

Separei uma leitura que tem a ver com o dia a dia da loja:

[Material]

É rapidinho. Depois me fala o que achou? 😊`;
const FS_MSG_CASO=`Oi, [Nome]!

Queria te mostrar a história de uma loja que usa o Revenda Mais:

[Material]

Acontece algo parecido aí na loja?`;
const FS_MSG_FIM=`Oi, [Nome]!

Como não consegui falar com você nos últimos dias, vou parar de te mandar mensagem, pra não ficar enchendo.

Se quiser retomar, é só me chamar aqui que a gente continua de onde parou. Abraço e boas vendas!`;
const FS_TR=[
 {id:'rec', n:'Recebeu demonstração', cad:'Biaresgate',
  d:'O lead <b>já viu o sistema</b> com um comercial e ficou sem retorno. Cadência <b>Biaresgate</b>: retome, tente de novo e, se precisar, entenda o motivo.',
  msgs:[
   {id:'m1', dia:0, t:'Abertura: modelo 1', obj:'Retomar o contato depois da demonstração.',
    dica:'Leia antes, na ficha do lead, o que o comercial registrou. Mande o modelo 1 ou o modelo 2, nunca os dois para o mesmo lead. Se a mensagem fala em condição especial, confirme antes qual é e até quando vale.', msg:`Olá [Nome], como vão as coisas na loja? Sou a [SDR] da Revenda Mais 👋🏻

Há um tempo vocês receberam a apresentação do nosso sistema gerencial para loja de veículos e também dos websites através de um dos nossos comerciais, gostaria de retomar esse contato e ver o que faltou para fecharmos essa bela parceria? 🔥

Estamos com algumas condições especiais esse mês 🔥`},
   {id:'m2', dia:0, opcao:true, t:'Abertura: modelo 2', obj:'Retomar o contato citando o comercial que apresentou o sistema.',
    dica:'Use no lugar do modelo 1 quando o lead conhece o comercial: citar o nome mostra que é a mesma conversa. Se a mensagem fala em condição especial, confirme antes qual é e até quando vale.', msg:`[Saudação] [Nome], tudo bem?

Eu sou a [SDR] da Revenda Mais, eu vi que você estava em contato com o [Comercial], ele te apresentou o sistema, mas ainda não teve retorno, gostaria de retomar esse contato e ver o que faltou para fecharmos essa bela parceria?

Estamos com algumas condições especiais esse mês 😊`},
   {id:'valor', dia:3, t:'Conteúdo de valor', obj:'Mostrar que você quer ajudar, não só vender.', mats:['whats','indicadores','planestoque','oquerenave'],
    dica:'Escolha o material pela situação do lead, na lista acima da mensagem. Neste contato não fale de preço nem cobre resposta: é só para ajudar.', msg:FS_MSG_VALOR},
   {id:'caso', dia:6, t:'Caso real', obj:'Mostrar que funciona numa loja parecida.', mats:['teca','dipivel','fj','jovens'],
    dica:'Escolha a história que mais se parece com a loja do lead, em porte e em dor. Não invente números.', msg:FS_MSG_CASO},
   {id:'t2', dia:10, t:'Segunda tentativa', obj:'Pedir um retorno.', canal:'WhatsApp. Sem resposta até o dia seguinte, ligue',
    dica:'Se a mensagem fala em condição especial, confirme antes qual é e até quando vale. No começo do mês, troque “final do mês” pelo prazo certo.', msg:`Olá, [saudação] [Nome], tudo bem?

Consegue nos dar um retorno? Estamos com condições especiais esse final do mês! Caso não tenha interesse vamos finalizar nosso contato 😊`},
   {id:'diag', dia:14, t:'Sem retorno para o comercial', obj:'Descobrir por que não avançou.',
    dica:'A resposta é o motivo de não avanço. Marque na ficha do lead, em Leads: Respondeu e o motivo.', msg:`Oi, tudo bem? 😊

Aqui é a [SDR] da Revenda Mais.

Estou entrando em contato para entender melhor sua decisão após a demonstração.

Foi mais questão de:
• Preço fora do orçamento?
• Entendimento sobre os benefícios do sistema?
• Algum outro motivo específico, por exemplo: irá deixar para o outro mês?

Fique à vontade para me detalhar o motivo exato do por quê não avançamos. 🙌🏽`},
  ]},
 {id:'nao', n:'Não recebeu demonstração', cad:'Biaresgate',
  d:'O lead <b>pediu contato mas não viu a demo</b> (imprevisto ou falta à reunião). Cadência <b>Biaresgate</b>: reagende e acompanhe até o encerramento.',
  msgs:[
   {id:'m1', dia:0, t:'Abertura: modelo 1', obj:'Remarcar a demonstração que não aconteceu.',
    dica:'Mande o modelo 1 ou o modelo 2, nunca os dois para o mesmo lead. Se a mensagem fala em condição especial, confirme antes qual é e até quando vale.', msg:`Olá, tudo bem? Sou a [SDR] da Revenda Mais 👋🏻!

Há um tempo você encaminhou uma solicitação de contato com interesse em conhecer nossas soluções, acredito que você possa ter tido algum imprevisto e não conseguiu comparecer na demonstração 🙁.

Mas fique tranquilo, estou aqui para agendarmos uma nova demonstração 😃 e aproveitando nesse mês temos condições especiais na contratação do nosso sistema 🔥

Só me responder com "SIM" que irei agendar sua demonstração.`},
   {id:'m2', dia:0, opcao:true, t:'Abertura: modelo 2', obj:'Agendar a primeira demonstração.',
    dica:'Use no lugar do modelo 1 quando o lead pediu contato e nem chegou a marcar. Se ele topar, já ofereça dois horários.', msg:`Olá, [Nome]! Tudo bem?

Sou a [SDR], da Revenda Mais. Você solicitou contato com interesse no nosso sistema de gestão para lojas de veículos. Podemos agendar uma reunião para te mostrar como ele funciona na prática e tirar suas dúvidas? 😊`},
   {id:'falta', dia:null, t:'Faltou demo', obj:'Saber se ele quer remarcar.',
    dica:'Mande no mesmo dia da falta e marque No-show na ficha do lead, em Leads.', msg:`Olá, tudo bem?

Verifiquei que não foi possível comparecer à reunião de demonstração agendada com nosso especialista. Gostaríamos de saber se deseja dar continuidade.

Nossos especialistas reservam um horário exclusivo para cada cliente, por isso precisamos que o agendamento seja feito conforme a sua disponibilidade. Caso tenha interesse, pode nos informar um dia e horário em que consiga participar?`},
   {id:'valor', dia:3, t:'Conteúdo de valor', obj:'Mostrar que você quer ajudar, não só vender.', mats:['whats','gestao','indicadores','oquerenave'],
    dica:'Escolha o material pela situação do lead, na lista acima da mensagem. Neste contato não fale de preço nem cobre resposta: é só para ajudar.', msg:FS_MSG_VALOR},
   {id:'caso', dia:6, t:'Caso real', obj:'Mostrar que funciona numa loja parecida.', mats:['teca','dipivel','fj','jovens'],
    dica:'Escolha a história que mais se parece com a loja do lead, em porte e em dor. Não invente números.', msg:FS_MSG_CASO},
   {id:'t2', dia:10, t:'Segunda tentativa', obj:'Pedir um retorno.', canal:'WhatsApp. Sem resposta até o dia seguinte, ligue',
    dica:'Se a mensagem fala em condição especial, confirme antes qual é e até quando vale.', msg:`Olá, [saudação] [Nome], tudo bem?

Consegue nos dar um retorno? Estamos com condições especiais esse mês!`},
   {id:'ult', dia:14, t:'Última tentativa', obj:'Fechar o ciclo e deixar a porta aberta.',
    dica:'Se não responder a esta, pare a cadência. Se disser que não quer, marque o motivo na ficha do lead, em Leads.', msg:`Oiii, [Nome]!

Poderia, por gentileza, nos dar um retorno sobre o processo ou nos informar se pretendem dar continuidade à contratação?

Caso não haja mais interesse, pedimos apenas que nos avisem para que possamos encerrar o contato. Assim, evitamos novas mensagens ou tentativas de ligação. 🙃`},
   {id:'ext', dia:null, t:'Externo prospecção', obj:'Agendar a visita do consultor externo.',
    dica:'Confirme a cidade da loja antes de oferecer a visita. Se a mensagem fala em condição especial, confirme antes qual é e até quando vale.', msg:`[Saudação], [Nome]!

Aqui é a [SDR], da Revenda Mais. Estou entrando em contato para dar continuidade ao atendimento iniciado com o [Comercial] e apresentar melhor nossas soluções.

Nosso especialista pode agendar e realizar uma visita? Tenho certeza de que podemos construir uma excelente parceria.

Aproveito para informar que estamos com condições especiais neste mês 😊`},
  ]},
 {id:'limbo', n:'Limbo', cad:'Bialimbo',
  d:'O lead <b>pediu contato e ainda não foi trabalhado</b>. Cadência <b>Bialimbo</b>: apresente a Revenda Mais e descubra a necessidade.',
  msgs:[
   {id:'m1', dia:0, t:'Abertura: modelo 1', obj:'Apresentar a Revenda Mais e descobrir a necessidade.',
    dica:'Mande o modelo 1 ou o modelo 2, nunca os dois para o mesmo lead. A resposta diz qual material mandar no próximo contato: anote com as palavras do lojista.', msg:`Olá [Nome], tudo bem? 👋

Aqui é a [SDR], da Revenda Mais. Recebi sua solicitação de contato para conhecer nossas soluções para lojas de veículos 😊

Há mais de 20 anos ajudamos lojistas em todo o Brasil a melhorar a gestão e aumentar as vendas.

Para eu te apresentar algo bem direcionado, pode me contar rapidamente o que você está buscando melhorar de processo na sua rotina diária? Assim nós conseguimos apresentar na prática como o sistema funciona 😊`},
   {id:'m2', dia:0, opcao:true, t:'Abertura: modelo 2', obj:'Agendar a reunião direto.',
    dica:'Use no lugar do modelo 1 quando o lead já disse o que procura. Se ele topar, já ofereça dois horários.', msg:`Olá [Nome], tudo bem contigo?

Sou a [SDR], da Revenda Mais. Você pediu contato com interesse em nossas soluções. 😊

Estamos há mais de 20 anos ajudando lojistas na gestão e organização, facilitando o dia a dia corrido da loja!

Podemos agendar uma reunião rápida pra te apresentar as soluções conforme sua necessidade atual?`},
   {id:'valor', dia:3, t:'Conteúdo de valor', obj:'Mostrar que você quer ajudar, não só vender.', mats:['whats','gestao','planleads','oquerenave'],
    dica:'Escolha o material pela situação do lead, na lista acima da mensagem. Neste contato não fale de preço nem cobre resposta: é só para ajudar.', msg:FS_MSG_VALOR},
   {id:'caso', dia:6, t:'Caso real', obj:'Mostrar que funciona numa loja parecida.', mats:['teca','dipivel','fj','jovens'],
    dica:'Escolha a história que mais se parece com a loja do lead, em porte e em dor. Não invente números.', msg:FS_MSG_CASO},
   {id:'t2', dia:10, t:'Segunda tentativa', obj:'Pedir um retorno.', canal:'WhatsApp. Sem resposta até o dia seguinte, ligue',
    dica:'Se a mensagem fala em condição especial, confirme antes qual é e até quando vale. No começo do mês, troque “final do mês” pelo prazo certo.', msg:`Olá, [saudação] [Nome], tudo bem?

Consegue nos dar um retorno? Estamos com condições especiais esse final do mês!`},
   {id:'fim', dia:14, t:'Encerramento', obj:'Fechar o ciclo e deixar a porta aberta.',
    dica:'Depois desta, não mande mais nada da cadência. Se ele responder, marque na ficha do lead, em Leads.', msg:FS_MSG_FIM},
  ]},
];
/* ---- contas da cadência: sem tela, para o testes/cadencia.test.js rodar este arquivo sozinho ---- */
const FS_DIA_MAX=180;
/* contatos na ordem dos dias; os avulsos (sem dia) ficam no fim */
function fsOrdem(ms){ return ms.map((m,i)=>({m,i,d:m.dia==null?Infinity:m.dia})).sort((a,b)=>a.d===b.d?a.i-b.i:a.d-b.d).map(x=>x.m); }
/* número de cada contato. O modelo 2 (opcao) no mesmo dia do contato de antes é outra opção dele, não mais um follow-up; o avulso não conta */
function fsNumeros(ms){ let n=0; return ms.map((m,i)=>{ const op=!!(m.opcao&&i&&m.dia!=null&&ms[i-1].dia===m.dia); if(!op&&m.dia!=null) n++; return {n:m.dia==null?0:n, op}; }); }
/* O que foi mudado numa cadência, sempre por cima da lista de baixo: { abas: { <cadência>: { dias, fora, mais } }, novas, fora, tags }.
   dias: contato → dia (null = avulso); fora: tirados; mais e novas: incluídos. Só passa o que tem o formato certo */
function fsCfgOk(x){ const o=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{}, l=v=>Array.isArray(v)?v:[], id=v=>/^[a-z0-9]{1,40}$/i.test(v||''), s=v=>typeof v==='string'?v:'';
  const dia=v=>Number.isInteger(v)&&v>=0&&v<=FS_DIA_MAX?v:null, c=o(x), abas={};
  Object.keys(o(c.abas)).filter(id).forEach(k=>{ const a=o(c.abas[k]), dias={}; Object.keys(o(a.dias)).filter(id).forEach(m=>{ dias[m]=dia(a.dias[m]); });
    abas[k]={dias, fora:l(a.fora).filter(id), mais:l(a.mais).filter(m=>m&&id(m.id)).map(m=>({id:m.id, dia:dia(m.dia), t:s(m.t), obj:s(m.obj), canal:s(m.canal), dica:s(m.dica), msg:s(m.msg), mat:id(m.mat)?m.mat:''}))}; });
  return {abas, novas:l(c.novas).filter(a=>a&&id(a.id)).map(a=>({id:a.id, n:s(a.n), cad:s(a.cad), d:s(a.d)})), fora:l(c.fora).filter(id),
    tags:l(c.tags).filter(t=>t&&id(t.id)&&s(t.k)).map(t=>({id:t.id, k:t.k, r:s(t.r)||t.k, ex:s(t.ex)}))}; }
/* quem: 'time' ou 'meu', para saber de quem é o que foi incluído */
function fsAplicar(base,C,quem){ return base.concat(C.novas.map(a=>({...a,msgs:[],novo:quem}))).filter(a=>!C.fora.includes(a.id)).map(a=>{ const c=C.abas[a.id]; if(!c) return {...a,msgs:fsOrdem(a.msgs)};
  const ms=a.msgs.concat(c.mais.map(m=>({...m,novo:quem}))).filter(m=>!c.fora.includes(m.id)).map(m=>Object.hasOwn(c.dias,m.id)?{...m,dia:c.dias[m.id]}:m);
  return {...a,msgs:fsOrdem(ms)}; }); }
/* A lista para a ficha do lead: as cadências do time com o que a pessoa mudou para ela, só com o que a ficha mostra.
   time e meu: o que está gravado em cfg:fs e cadsdr:<e-mail>; textos: os títulos mudados no modo edição ({'fs.<aba>.<id>.t': html}) */
function fsLista(time,meu,textos){
  const cfg=s=>{ let x={}; try{ x=JSON.parse(s||'{}'); }catch(e){} return fsCfgOk(x); };
  const plano=h=>String(h).replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
  return fsAplicar(fsAplicar(FS_TR,cfg(time),'time'),cfg(meu),'meu').map(a=>({id:a.id, n:a.n,
    msgs:a.msgs.map(m=>({id:m.id, dia:m.dia, t:plano((textos||{})['fs.'+a.id+'.'+m.id+'.t']||'')||m.t}))})); }
