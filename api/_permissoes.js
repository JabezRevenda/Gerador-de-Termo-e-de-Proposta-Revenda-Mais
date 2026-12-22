// O que cada pessoa pode abrir e fazer. A lista de permissões fica aqui e vai para as páginas pela API
// (a tela de Usuários monta as caixas com ela). Cada usuário guarda as dele na coluna "permissoes".
//   itens: cada um liga ou desliga sozinho
//   nivel: escolhe um; cada nível já inclui os de baixo (Distribuir também edita e vê)
//   extras (num grupo de nível): caixas soltas, que ligam e desligam sem mudar o nível
// Permissão nova? Coloque aqui, confira no servidor com exigir(request, corpo, 'chave') e, na página, com RM.pode('chave').

export const GRUPOS = [
  { id: 'hub', nome: 'Hub Comercial', tipo: 'itens', itens: [
    { id: 'hub.renovacao', nome: 'Renovação', desc: 'Termo de Renovação e envio ao Financeiro' },
    { id: 'hub.crm', nome: 'CRM', desc: 'Ficha do lead com IA (reunião, ligação e Teams)' },
    { id: 'hub.propostas', nome: 'Propostas', desc: 'Proposta Comercial e Proposta de Renovação' },
    { id: 'hub.termoIa', nome: 'Termo de Adesão IA', desc: 'Gerador do termo de adesão da IA' },
    { id: 'hub.controle', nome: 'Controle do mês', desc: 'Renovações, metas e reuniões da pessoa' },
    { id: 'calculadora', nome: 'Calculadora', desc: 'Calculadora de planos para mostrar ao cliente' }
  ] },
  { id: 'processos', nome: 'Processos Comerciais', tipo: 'nivel', itens: [
    { id: 'processos', nome: 'Ver', desc: 'FAQ, trilha, simulados, tutoriais e materiais' },
    { id: 'processos.editar', nome: 'Ver e editar', desc: 'Muda textos, prints, materiais, trilha e resultados' }
  ] },
  { id: 'distribuidor', nome: 'Distribuidor de Leads', tipo: 'nivel', itens: [
    { id: 'distribuidor', nome: 'Ver', desc: 'Dashboard, CRM e Histórico, sem alterar nada' },
    { id: 'distribuidor.editar', nome: 'Atualizar leads', desc: 'Muda status, reunião, campanha e contato dos leads' },
    { id: 'distribuidor.distribuir', nome: 'Distribuir', desc: 'Registra distribuições, pula a fila, troca o consultor e exclui registros' },
    { id: 'distribuidor.gestao', nome: 'Gestão', desc: 'Bases, SDRs, rodízio, Conversão, Qualidade e Ajustes' }
  ], extras: [
    { id: 'distribuidor.proximo', nome: 'Ver o próximo da fila', desc: 'Mostra no alto das ferramentas quem é o próximo do rodízio e avisa a pessoa quando ela for a próxima', inclusoEm: 'distribuidor.distribuir' }
  ] },
  { id: 'admin', nome: 'Administração', tipo: 'itens', itens: [
    { id: 'gestao', nome: 'Painel de gestão', desc: 'Calculadora, metas e médias de todos os comerciais, com as planilhas de vendas e reuniões (só administrador e gestor)' },
    { id: 'acessos', nome: 'Registro de acessos', desc: 'Quem abriu cada ferramenta e o que alterou' },
    { id: 'custos', nome: 'Custos da IA', desc: 'Quanto a IA e a transcrição gastaram' },
    { id: 'usuarios', nome: 'Usuários e permissões', desc: 'Cria usuários, define o que cada um acessa e gera links de acesso' }
  ] }
];

export const TODAS = [].concat.apply([], GRUPOS.map(function (g) { return g.itens.concat(g.extras || []).map(function (i) { return i.id; }); }));
// Quem distribui usa a fila: já vê o próximo, mesmo sem a caixa marcada
export const VER_PROXIMO = ['distribuidor.proximo', 'distribuidor.distribuir'];
const HUB = ['hub.renovacao', 'hub.crm', 'hub.propostas', 'hub.termoIa', 'hub.controle'];

/** Papéis: atalhos que preenchem as permissões. O administrador tem tudo, sempre (inclusive o que vier depois). */
export const PAPEIS = [
  { id: 'admin', nome: 'Administrador', desc: 'Tudo, inclusive usuários e permissões', permissoes: TODAS },
  { id: 'gestor', nome: 'Gestor', desc: 'Todas as ferramentas e a gestão, sem mexer em usuários', permissoes: TODAS.filter(function (p) { return p !== 'usuarios'; }) },
  // Consultor interno (id 'consultor', o de sempre) tem o acesso básico ao Distribuidor; o externo, nunca (api/usuarios.js tira)
  { id: 'consultor', nome: 'Consultor interno', desc: 'Hub, Calculadora, Processos e o básico do Distribuidor (ver e atualizar os leads)', permissoes: HUB.concat(['calculadora', 'processos', 'distribuidor', 'distribuidor.editar']) },
  { id: 'externo', nome: 'Consultor externo', desc: 'Hub, Calculadora e Processos, sem o Distribuidor', permissoes: HUB.concat(['calculadora', 'processos']) },
  { id: 'sdr', nome: 'SDR', desc: 'Distribui leads, Processos e Calculadora', permissoes: ['calculadora', 'processos', 'distribuidor', 'distribuidor.editar', 'distribuidor.distribuir'] },
  { id: 'personalizado', nome: 'Personalizado', desc: 'Só o que for marcado', permissoes: [] }
];
/** O que o papel nunca tem, mesmo com a caixa marcada: o externo não usa o Distribuidor, e o Painel de gestão (metas e
 *  resultado de todo mundo) não é de consultor nem de SDR. O api/usuarios.js tira ao gravar. */
export function proibida(papel, p) {
  if (p.indexOf('distribuidor') === 0) return papel === 'externo';
  return p === 'gestao' && ['consultor', 'externo', 'sdr'].indexOf(papel) !== -1;
}
export const papelDe = function (id) { return PAPEIS.find(function (p) { return p.id === id; }) || null; };

/** Só chaves que existem; num grupo de nível, o nível escolhido traz os de baixo. */
export function normalizar(lista) {
  const tem = new Set((Array.isArray(lista) ? lista : []).filter(function (p) { return TODAS.indexOf(p) !== -1; }));
  GRUPOS.forEach(function (g) {
    if (g.tipo !== 'nivel') return;
    let topo = -1;
    g.itens.forEach(function (i, n) { if (tem.has(i.id)) topo = n; });
    g.itens.forEach(function (i, n) { if (n <= topo) tem.add(i.id); });
  });
  return TODAS.filter(function (p) { return tem.has(p); });
}

/** As permissões que valem para o usuário (o administrador tem todas). */
export function efetivas(u) {
  if (!u) return [];
  return u.papel === 'admin' ? TODAS.slice() : normalizar(u.permissoes);
}

/** Tem pelo menos uma das permissões? */
export function pode(u, ...quais) {
  const minhas = efetivas(u);
  return quais.some(function (p) { return minhas.indexOf(p) !== -1; });
}
export const PERMISSOES_HUB = HUB;

/* ---------- Comercial: interno, externo ou não é comercial (metas e Painel de gestão) ----------
 * Não é permissão e não depende do papel: administrador e gestor também vendem. Escolhe-se em Usuários e fica como uma
 * marca na coluna "permissoes" ('comercial.interno'), para não precisar mudar a tabela; o normalizar() não a enxerga. */
const MARCA = 'comercial.';
export const COMERCIAL = ['interno', 'externo', 'nao'];
/** O que foi escolhido em Usuários ('' = ninguém escolheu ainda). */
export function marcaComercial(u) {
  const m = ((u && Array.isArray(u.permissoes) && u.permissoes) || []).filter(function (p) { return String(p).indexOf(MARCA) === 0; }).pop();
  const v = m ? m.slice(MARCA.length) : '';
  return COMERCIAL.indexOf(v) === -1 ? '' : v;
}
/** 'interno', 'externo' ou '' (não é comercial). Sem escolha, vale o papel: consultor interno e externo já são. */
export function comercialDe(u) {
  const m = marcaComercial(u);
  return m === 'nao' ? '' : m || ({ consultor: 'interno', externo: 'externo' })[u && u.papel] || '';
}
/** As permissões com a marca trocada (v: 'interno', 'externo', 'nao'; '' tira a marca). */
export function comComercial(permissoes, v) {
  return (Array.isArray(permissoes) ? permissoes : []).filter(function (p) { return String(p).indexOf(MARCA) !== 0; }).concat(COMERCIAL.indexOf(v) === -1 ? [] : [MARCA + v]);
}

/* ---------- Público dos avisos (diretrizes da diretoria): sai do papel, não das permissões ----------
 * Consultor interno, consultor externo e SDR recebem o que é para todos e o que é para o grupo deles.
 * Administrador e gestor (a liderança) recebem tudo. Personalizado: só o que é para todos. */
export const PUBLICOS = [
  { id: 'todos', nome: 'Todos' },
  { id: 'interno', nome: 'Consultores internos' },
  { id: 'externo', nome: 'Consultores externos' },
  { id: 'sdr', nome: 'SDRs' }
];
export function publicoDe(u) {
  if (!u) return '';
  if (u.papel === 'admin' || u.papel === 'gestor') return 'lideranca';
  return ({ consultor: 'interno', externo: 'externo', sdr: 'sdr' })[u.papel] || '';
}
/** O aviso com esse público (id de PUBLICOS; vazio ou desconhecido = todos) chega para a pessoa? */
export function alcanca(u, para) {
  if (!para || para === 'todos' || !PUBLICOS.some(function (p) { return p.id === para; })) return true;
  const meu = publicoDe(u);
  return meu === 'lideranca' || meu === para;
}
