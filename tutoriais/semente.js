// Dados de demonstração (fictícios) no hub local: fila e histórico do Distribuidor, Controle da Ana.
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:4173';
// Entra como a Ana Souza (usuária do servidor local, testes/servidor.mjs) e usa o cookie da sessão nas chamadas
const LOGIN = { email: process.env.TUTORIAL_EMAIL || 'ana.souza@revendamais.com.br', senha: process.env.TUTORIAL_SENHA || 'Revenda2026' };
let cookie = '';
const api = async function (f, corpo) {
  const r = await fetch(BASE + '/api/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: cookie }, body: JSON.stringify(corpo) });
  return r.json();
};
(async function () {
  const entrou = await fetch(BASE + '/api/sessao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ acao: 'entrar' }, LOGIN)) });
  if (!entrou.ok) throw new Error('Não consegui entrar como ' + LOGIN.email + ': ' + (await entrou.json()).erro);
  cookie = (entrou.headers.get('set-cookie') || '').split(';')[0];
  const base = JSON.parse(fs.readFileSync(__dirname + '/estado_demo.json', 'utf8'));
  // datas do histórico relativas a agora (o painel mostra "hoje")
  const max = Math.max.apply(null, base.historico.map(function (x) { return Date.parse(x.data); }));
  const desloc = Date.now() - 40 * 60 * 1000 - max;
  // hora de Brasília (UTC-3, sem horário de verão), a mesma do navegador que grava (motor.js), qualquer que seja o fuso da máquina
  const loc = function (ms) { return new Date(ms - 3 * 3600e3).toISOString(); };
  const agoraBr = loc(Date.now()).slice(0, 16);
  const horas = ['09:30', '10:30', '11:00', '14:00', '15:30', '16:30', '17:00'];
  base.historico.forEach(function (x, i) {
    const t = Date.parse(x.data) + desloc;
    x.data = new Date(t).toISOString();
    if (x.dataLead) x.dataLead = loc(t).slice(0, 10);
    if (x.demonstracao) {
      const dia = x.realizada ? loc(t).slice(0, 10) : loc(Date.now() + (i % 2) * 86400e3).slice(0, 10);
      x.demonstracao = dia + 'T' + horas[i % horas.length];
      // o vídeo do Histórico marca a reunião do Ricardo Nunes (o primeiro) como realizada, e reunião no futuro não pode:
      // gravando antes das 9h30, ela fica para 45 minutos atrás
      if (i === 0 && x.demonstracao > agoraBr) x.demonstracao = loc(Date.now() - 45 * 60e3).slice(0, 16);
    }
  });
  const atual = await api('distribuidor', { acao: 'ler' });
  const r = await api('distribuidor', { acao: 'salvar', estado: base, etag: atual.etag || undefined });
  console.log('distribuidor', r);

  const email = 'ana.souza@revendamais.com.br', nome = 'Ana Souza';
  const c = await api('controle', { acao: 'ler', email: email, nome: nome });
  const k = loc(Date.now()).slice(0, 7);
  const meses = {};
  meses[k] = {
    lojas: [
      { id: '10482', loja: 'Auto Center Exemplo', link: 'Proposta aceita', termo: 'Assinado', obs: 'Anual', cor: 'verde' },
      { id: '11907', loja: 'Prado Car Multimarcas', link: 'Proposta enviada', termo: 'Aguardando', obs: 'Trimestral', cor: '' },
      { id: '12350', loja: 'Nunes Motos', link: 'Enviado mensagem', termo: '', obs: 'Mensal', cor: 'amarelo' }
    ],
    calc: {}
  };
  // A calculadora do Controle vem do Painel de gestão: a Ana (gestora) entra no time com as metas dela
  const g = await api('controle', { acao: 'metas-gravar', novos: [{ ref: 'ana', email: email, grupo: 'interno' }],
    meses: { [k]: { 'novo:ana': { meta: { novas: 8, ia: 4, renov: 10, reun: 30 }, real: { novas: 5, ia: 2, renov: 7, reun: 22 } } } } });
  console.log('metas', g.erro || 'ok');
  const fb = {
    tipo_texto: 'transcricao', ritmo: 'equilibrado',
    resumo: 'Boa reunião: entendeu a dor do estoque e mostrou o financeiro. Faltou fechar o próximo passo com data.',
    spin: { situacao: 'Loja com 35 carros, controle em planilha.', problema: 'Perde tempo cadastrando nos portais.', implicacao: 'Anúncio atrasa e o carro demora a girar.', necessidade: 'Integrar estoque e portais num lugar só.' },
    gap: { estado_atual: 'Planilha e cadastro manual.', estado_futuro: 'Estoque integrado e financeiro organizado.', impacto: 'Menos tempo parado e mais vendas no mês.' },
    pontos_fortes: ['Explorou bem a dor do estoque', 'Mostrou o integrador na prática'],
    pontos_melhoria: ['Confirmar quem decide', 'Fechar a data do retorno'],
    perguntas_que_faltaram: ['Quem mais participa da decisão?'], dica_proxima_reuniao: 'Abra retomando a dor do estoque e já leve a proposta.'
  };
  const agora = Date.now();
  const reunioes = [
    { id: 'r1', data: new Date(agora - 26 * 3600e3).toISOString(), cliente: 'Prado Car Multimarcas', contato: 'Juliana Prado', tipo: 'reuniao', feedback: fb,
      ficha: 'Dor Principal\nPerde tempo cadastrando carro por carro nos portais.\n\nProcesso Atual\nPlanilha de estoque e cadastro manual.\n\nDecisor\nJuliana Prado (sócia)' },
    { id: 'r2', data: new Date(agora - 50 * 3600e3).toISOString(), cliente: 'Nunes Motos', contato: 'Ricardo Nunes', tipo: 'ligacao', feedback: Object.assign({}, fb, { ritmo: 'raso' }),
      ficha: 'Dor Principal\nNão sabe a margem de cada venda.\n\nDecisor\nRicardo Nunes (dono)' }
  ];
  const s = await api('controle', { acao: 'salvar', email: email, nome: nome, etag: c.etag, dados: { meses: meses, reunioes: reunioes } });
  console.log('controle', s);
})();
