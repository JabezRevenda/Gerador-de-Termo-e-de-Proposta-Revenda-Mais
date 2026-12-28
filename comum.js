// comum.js: o que toda página do Hub Comercial usa (ver PADRAO.md). Carregar com /comum.css.
//   RM.perfil  quem está usando: { nome, email, fone }, o mesmo em todas as ferramentas
//   RM.api     chama uma função do servidor: await RM.api('controle', { acao: 'ler', ... })
//   RM.tema    modo claro/escuro (segue o computador até a pessoa escolher); botão: <button data-rm-tema></button>
//   RM.menu    menu lateral (troca de ferramenta, tema e perfil), desenhado sozinho; a ferramenta avisa a tela: RM.menu.aqui('hub/crm')
//   RM.janela  janela do site no lugar de confirm/prompt/alert: await RM.janela.confirmar({ titulo, texto })
//   RM.avisos  avisos no navegador e no celular (Web Push): RM.avisos.estado(), await RM.avisos.ligar()
//   Diretriz nova da diretoria: abre sozinha numa janela ao abrir o sistema, até a pessoa marcar "Não quero ver novamente"
//   RM.brl, RM.esc, RM.norm, RM.slug, RM.fone   formatação
// Cada ferramenta aberta fica no registro de acessos (/acessos), com o perfil de quem abriu.
(function () {
  if (window.RM) return;

  // Qual ferramenta é esta página (o painel.css usa para aplicar as regras de cada uma)
  const FERRAMENTA = ({ '/': 'entrada', '/index': 'entrada', '/index.html': 'entrada' })[location.pathname] ||
    location.pathname.replace(/^\/|\.html$/g, '');
  document.documentElement.setAttribute('data-ferramenta', FERRAMENTA);

  /* ---------- Tema: aplicado já no <head>, antes de desenhar, para não piscar ---------- */
  const TEMA = 'rm_tema';
  const midia = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  let semTela = false;   // o hub escondido que a calculadora usa para o PDF fica sempre claro
  try { semTela = !!(window.frameElement && window.frameElement.getAttribute('aria-hidden') === 'true'); } catch (e) { /* outro site */ }
  const LOGO_ESCURO = '/logo-revenda-mais-escuro.png';
  const SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  const tema = {
    escolha() { try { return localStorage.getItem(TEMA) || 'sistema'; } catch (e) { return 'sistema'; } },
    atual() { const e = tema.escolha(); return semTela ? 'claro' : e === 'sistema' ? (midia && midia.matches ? 'escuro' : 'claro') : e; },
    aplicar() {
      const t = tema.atual();
      document.documentElement.setAttribute('data-tema', t);
      // Logo do topo: a versão com "revenda" em branco no escuro
      document.querySelectorAll('img.rm-logo').forEach(function (img) {
        if (!img.dataset.claro && img.getAttribute('src')) img.dataset.claro = img.getAttribute('src');
        const src = t === 'escuro' ? LOGO_ESCURO : img.dataset.claro;
        if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      });
      document.querySelectorAll('[data-rm-tema]').forEach(function (b) {
        b.classList.add('rm-tema');
        b.type = 'button';
        b.innerHTML = t === 'escuro' ? SOL : LUA;
        b.title = t === 'escuro' ? 'Usar o modo claro' : 'Usar o modo escuro';
        b.setAttribute('aria-label', b.title);
      });
    },
    alternar() {
      try { localStorage.setItem(TEMA, tema.atual() === 'escuro' ? 'claro' : 'escuro'); } catch (e) { /* vale só nesta visita */ }
      tema.aplicar();
    }
  };
  tema.aplicar();
  document.addEventListener('DOMContentLoaded', tema.aplicar);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-rm-tema]')) tema.alternar(); });
  if (midia && midia.addEventListener) midia.addEventListener('change', function () { if (tema.escolha() === 'sistema') tema.aplicar(); });
  window.addEventListener('storage', function (e) { if (e.key === TEMA) tema.aplicar(); });   // as outras ferramentas da entrada acompanham

  const CHAVE = 'rm_perfil';             // { nome, email, fone } de quem entrou: as ferramentas leem daqui
  const CHAVE_USUARIO = 'rm_usuario';    // cópia do usuário e das permissões, para desenhar já (o servidor confere a cada pedido)
  const ouvintes = [];
  const NA_TELA_DE_ENTRAR = FERRAMENTA === 'entrar';
  const NO_ARQUIVO = location.protocol === 'file:';

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim(); }
  function slug(s) { return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function brl(v) { return 'R$ ' + (Number(v) || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  function fone(txt) {
    let v = String(txt || '').replace(/\D/g, '').slice(0, 11);
    if (v.length > 10) v = v.replace(/^(\d{2})(\d{5})(\d{4}).*/, '($1) $2-$3');
    else if (v.length > 6) v = v.replace(/^(\d{2})(\d{4})(\d{0,4}).*/, '($1) $2-$3');
    else if (v.length > 2) v = v.replace(/^(\d{2})(\d*)/, '($1) $2');
    return v;
  }

  /* ---------- Sessão: quem entrou e o que pode (RM.sessao, RM.pode) ----------
   * O login é feito em /entrar (api/sessao.js) e fica num cookie que a página não lê. Ao abrir, cada ferramenta
   * pergunta ao servidor quem é ("eu"); até a resposta, vale a cópia guardada no navegador.
   * Permissão na página só esconde o que a pessoa não usa: quem barra de verdade é o servidor. */
  const HUB = ['hub.renovacao', 'hub.crm', 'hub.propostas', 'hub.termoIa', 'hub.controle'];
  const PRECISA = { hub: HUB, 'hub/renovacao': ['hub.renovacao'], 'hub/crm': ['hub.crm'], 'hub/propostas': ['hub.propostas'], 'hub/termoIa': ['hub.termoIa'], 'hub/controle': ['hub.controle'],
    processos: ['processos'], distribuidor: ['distribuidor'], calculadora: ['calculadora'], gestao: ['gestao'], custos: ['custos'], acessos: ['acessos'], usuarios: ['usuarios'] };
  function lerCopia() {
    try { const u = JSON.parse(localStorage.getItem(CHAVE_USUARIO) || 'null'); return u && u.email && Array.isArray(u.permissoes) ? u : null; } catch (e) { return null; }
  }
  let prontoOk;
  const sessao = {
    usuario: NA_TELA_DE_ENTRAR ? null : lerCopia(),
    pronto: new Promise(function (ok) { prontoOk = ok; }),
    /** Tem pelo menos uma das permissões? (o administrador tem todas) */
    pode() {
      const u = sessao.usuario, quais = [].slice.call(arguments);
      return !!u && (u.admin || quais.some(function (p) { return u.permissoes.indexOf(p) !== -1; }));
    },
    /** Tem a própria calculadora de metas: é comercial em Usuários e pode abrir o Controle. */
    temMetas() { return !!(sessao.usuario && sessao.usuario.comercial && sessao.pode('hub.controle')); },
    /** Pode abrir a ferramenta ou a tela (as chaves de PRECISA: 'hub', 'hub/crm', 'processos', 'gestao'…)? */
    podeAbrir(id) { const p = PRECISA[id]; return !p || sessao.pode.apply(null, p); },
    /** Guarda o usuário que veio do servidor e avisa quem depende dele (perfil, menu, permissões). */
    definir(u) {
      const antes = JSON.stringify(sessao.usuario || null);
      sessao.usuario = u || null;
      try {
        if (u) { localStorage.setItem(CHAVE_USUARIO, JSON.stringify(u)); localStorage.setItem(CHAVE, JSON.stringify({ nome: u.nome, email: u.email, fone: u.fone || '' })); }
        else { localStorage.removeItem(CHAVE_USUARIO); localStorage.removeItem(CHAVE); }
      } catch (e) { /* sem armazenamento: vale só nesta visita */ }
      if (JSON.stringify(sessao.usuario) !== antes) mudou();
    },
    aoMudar(fn) { ouvintesSessao.push(fn); },
    /** Pergunta ao servidor quem está logado. Sessão encerrada: vai para /entrar. */
    async conferir() {
      try {
        const r = await fetch('/api/sessao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"acao":"eu"}' });
        if (r.status === 401) { sessao.expirou(); return null; }
        const j = await r.json();
        if (r.ok && j.usuario) sessao.definir(j.usuario);
      } catch (e) { /* sem conexão: segue com a cópia */ }
      prontoOk(sessao.usuario);
      return sessao.usuario;
    },
    /** A sessão acabou (ou a pessoa foi desativada): volta para /entrar e, depois de entrar, para esta página. */
    expirou() {
      sessao.definir(null);
      let alvo = window;
      try { if (window.top.location.origin === location.origin) alvo = window.top; } catch (e) { /* outro site em volta */ }
      const volta = alvo.location.pathname + alvo.location.search + alvo.location.hash;
      alvo.location.href = '/entrar' + (volta && volta !== '/' ? '?volta=' + encodeURIComponent(volta) : '');
    },
    async sair() {
      try { await fetch('/api/sessao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"acao":"sair"}' }); } catch (e) { /* sai assim mesmo */ }
      sessao.definir(null);
      let alvo = window;
      try { if (window.top.location.origin === location.origin) alvo = window.top; } catch (e) { /* outro site em volta */ }
      alvo.location.href = '/entrar';
    },
    aplicar: aplicarPermissoes
  };
  const ouvintesSessao = [];
  if (sessao.usuario) prontoOk(sessao.usuario);

  function mudou() {
    aplicarPermissoes();
    const p = perfil.get();
    ouvintes.forEach(function (fn) { fn(p); });
    ouvintesSessao.forEach(function (fn) { fn(sessao.usuario); });
  }

  /** <html data-rm-pode="..."> (para o CSS) e esconde o que tem data-rm-precisa="perm1 perm2" sem nenhuma delas. */
  function aplicarPermissoes() {
    const u = sessao.usuario;
    document.documentElement.setAttribute('data-rm-pode', u ? u.permissoes.join(' ') : '');
    document.querySelectorAll('[data-rm-precisa]').forEach(function (el) {
      el.classList.toggle('rm-sem-permissao', !sessao.pode.apply(null, el.getAttribute('data-rm-precisa').split(/\s+/)));
    });
    guarda();
  }

  /** Ferramenta sem permissão: uma tela no lugar, com o caminho de volta. O servidor também recusa os dados. */
  function guarda() {
    if (semTela || NA_TELA_DE_ENTRAR || NO_ARQUIVO || !document.body) return;
    const barrado = !!sessao.usuario && !sessao.podeAbrir(FERRAMENTA);
    let caixa = document.getElementById('rmBloqueio');
    if (!barrado) { if (caixa) caixa.remove(); return; }
    if (caixa) return;
    caixa = document.createElement('div');
    caixa.id = 'rmBloqueio';
    caixa.className = 'rm-perfil rm-bloqueio';
    caixa.setAttribute('role', 'alertdialog');
    caixa.setAttribute('aria-modal', 'true');
    caixa.innerHTML = '<div class="rm-perfil-card"><div class="rm-perfil-olho">Sem acesso</div>' +
      '<h2 class="rm-perfil-titulo">Esta ferramenta não está<br/><span>liberada para você</span></h2>' +
      '<p class="rm-perfil-sub">Se precisar dela, peça ao administrador para liberar no seu usuário. Você entrou como <b>' + esc(sessao.usuario.email) + '</b>.</p>' +
      '<div class="rm-perfil-acoes"><button type="button" class="rm-perfil-salvar" data-ir="inicio">Ir para o início</button>' +
      '<button type="button" class="rm-perfil-cancelar" data-sair>Entrar com outro usuário</button></div></div>';
    caixa.querySelector('[data-ir]').addEventListener('click', function () { irPara('inicio'); });
    caixa.querySelector('[data-sair]').addEventListener('click', sessao.sair);
    document.body.appendChild(caixa);
  }

  /** Chama /api/<rota> com JSON. Devolve a resposta; em erro, lança Error com .status e a mensagem do servidor.
   *  Sessão encerrada (401): vai para /entrar. */
  async function api(rota, corpo) {
    const r = await fetch('/api/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo || {}) });
    const j = await r.json().catch(function () { return {}; });
    if (r.status === 401 && j.codigo === 'sem_sessao') sessao.expirou();
    if (!r.ok) { const e = new Error(j.erro || 'Erro ' + r.status); e.status = r.status; e.dados = j; throw e; }
    return j;
  }

  /* ---------- Perfil: o de quem entrou. Nome e telefone a pessoa muda; o e-mail é o login (só o administrador muda) ---------- */
  const perfil = {
    get() { const u = sessao.usuario; return u ? { nome: u.nome, email: u.email, fone: u.fone || '' } : null; },
    /** Muda nome e telefone no servidor. Devolve na hora o perfil como ficou (o servidor confirma depois). */
    salvar(p) {
      const limpo = { nome: String(p.nome || '').trim().replace(/\s+/g, ' ').slice(0, 60), fone: fone(p.fone) };
      api('sessao', { acao: 'perfil', nome: limpo.nome, fone: limpo.fone }).then(function (r) { sessao.definir(r.usuario); }).catch(function () { /* fica o de antes */ });
      return Object.assign({}, perfil.get(), limpo);
    },
    primeiroNome(p) { return String(((p || perfil.get()) || {}).nome || '').split(' ')[0]; },
    /** Avisa quando o perfil muda, nesta página ou em outra aba/quadro do hub. */
    aoMudar(fn) { ouvintes.push(fn); },
    /** O perfil de quem entrou (espera a conferência com o servidor, se ainda não houver cópia). */
    garantir() { return sessao.pronto.then(function () { return perfil.get(); }); },
    /** Abre a janela do perfil (nome, telefone, trocar a senha e sair). Resolve com o perfil, ou null se cancelar. */
    pedir() {
      return new Promise(function (resolve) {
        const u = sessao.usuario;
        if (!u) { sessao.expirou(); resolve(null); return; }
        const caixa = document.createElement('div');
        caixa.className = 'rm-perfil';
        caixa.setAttribute('role', 'dialog');
        caixa.setAttribute('aria-modal', 'true');
        caixa.setAttribute('aria-labelledby', 'rmPerfilTitulo');
        caixa.innerHTML =
          '<form class="rm-perfil-card" novalidate>' +
            '<div class="rm-perfil-olho">Seu perfil</div>' +
            '<h2 class="rm-perfil-titulo" id="rmPerfilTitulo">Editar<br/><span>perfil</span></h2>' +
            '<p class="rm-perfil-sub">Você entrou como <b>' + esc(u.email) + '</b>. O nome aparece nas propostas, na fila de leads e nos resultados, em todas as ferramentas.</p>' +
            '<div class="rm-perfil-campo"><label for="rmPfNome">Seu nome</label><input id="rmPfNome" maxlength="60" autocomplete="name" placeholder="Nome e sobrenome" value="' + esc(u.nome || '') + '"/></div>' +
            '<div class="rm-perfil-campo"><label for="rmPfFone">Telefone / WhatsApp</label><input id="rmPfFone" type="tel" maxlength="16" autocomplete="tel" placeholder="(00) 00000-0000" value="' + esc(u.fone || '') + '"/></div>' +
            '<details class="rm-perfil-senha"><summary>Trocar a senha</summary>' +
              '<div class="rm-perfil-campo"><label for="rmPfAtual">Senha atual</label><input id="rmPfAtual" type="password" autocomplete="current-password"/></div>' +
              '<div class="rm-perfil-campo"><label for="rmPfNova">Senha nova</label><input id="rmPfNova" type="password" autocomplete="new-password" placeholder="8 ou mais, com letras e números"/></div>' +
              '<div class="rm-perfil-campo"><label for="rmPfConf">Repita a senha nova</label><input id="rmPfConf" type="password" autocomplete="new-password"/></div>' +
              '<p class="rm-perfil-nota">Ao trocar, os outros computadores e celulares saem e pedem a senha nova.</p>' +
            '</details>' +
            '<p class="rm-perfil-erro" role="alert"></p>' +
            '<div class="rm-perfil-acoes"><button type="submit" class="rm-perfil-salvar">Salvar</button>' +
              '<div class="rm-perfil-linha"><button type="button" class="rm-perfil-cancelar" data-cancelar>Cancelar</button>' +
              '<button type="button" class="rm-perfil-cancelar rm-perfil-sair" data-sair>Sair do sistema</button></div></div>' +
          '</form>';
        const form = caixa.querySelector('form');
        const campo = function (id) { return caixa.querySelector('#' + id); };
        const erroEl = caixa.querySelector('.rm-perfil-erro');
        campo('rmPfFone').addEventListener('input', function (e) { e.target.value = fone(e.target.value); });
        const antes = document.activeElement;
        const fechar = function (valor) {
          caixa.remove();
          document.removeEventListener('keydown', tecla);
          if (antes && antes.focus) antes.focus();
          resolve(valor);
        };
        const tecla = function (e) { if (e.key === 'Escape') fechar(null); };
        document.addEventListener('keydown', tecla);
        caixa.querySelector('[data-cancelar]').addEventListener('click', function () { fechar(null); });
        caixa.querySelector('[data-sair]').addEventListener('click', function () { fechar(null); sessao.sair(); });
        const marcar = function (id, msg) {
          ['rmPfNome', 'rmPfAtual', 'rmPfNova', 'rmPfConf'].forEach(function (x) { campo(x).removeAttribute('aria-invalid'); });
          erroEl.textContent = msg || '';
          if (id) { if (id !== 'rmPfNome') caixa.querySelector('details').open = true; campo(id).setAttribute('aria-invalid', 'true'); campo(id).focus(); }
        };
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          const nome = campo('rmPfNome').value.trim(), atual = campo('rmPfAtual').value, nova = campo('rmPfNova').value, conf = campo('rmPfConf').value;
          if (!/[A-Za-zÀ-ÿ]{2}/.test(nome)) return marcar('rmPfNome', 'Preencha seu nome (com letras).');
          if (atual || nova || conf) {
            if (!atual) return marcar('rmPfAtual', 'Digite a senha atual.');
            if (nova.length < 8) return marcar('rmPfNova', 'A senha nova precisa ter pelo menos 8 caracteres.');
            if (nova !== conf) return marcar('rmPfConf', 'As duas senhas novas não são iguais.');
          }
          marcar('', '');
          const btn = form.querySelector('[type=submit]');
          btn.disabled = true; btn.textContent = 'Salvando…';
          try {
            let r = await api('sessao', { acao: 'perfil', nome: nome, fone: campo('rmPfFone').value });
            if (nova) r = await api('sessao', { acao: 'senha', atual: atual, nova: nova });
            sessao.definir(r.usuario);
            fechar(perfil.get());
          } catch (er) {
            btn.disabled = false; btn.textContent = 'Salvar';
            marcar(/atual/i.test(er.message) ? 'rmPfAtual' : /senha/i.test(er.message) ? 'rmPfNova' : '', er.message);
          }
        });
        document.body.appendChild(caixa);
        campo('rmPfNome').focus();
      });
    }
  };
  // Outra aba ou outro quadro do hub mudou o usuário (perfil, permissões, saiu)
  window.addEventListener('storage', function (e) {
    if (e.key !== CHAVE_USUARIO || NA_TELA_DE_ENTRAR) return;
    sessao.usuario = lerCopia();
    mudou();
  });

  // Janela do site (no lugar das caixas do navegador: confirm, prompt e alert). Mesmo desenho em todas as ferramentas.
  //   await RM.janela.confirmar({ titulo, texto, ok, perigo })  → true/false   (perigo: botão vermelho, foco no Cancelar)
  //   await RM.janela.texto({ titulo, rotulo, valor, ok })       → texto ou null
  //   await RM.janela.pedir({ titulo, texto, icone, campos: [{ k, rotulo, valor, tipo: 'texto'|'textarea'|'escolha' (opcoes: [[valor, título, detalhe]]), placeholder, ajuda, obrigatorio, opcional, max }], ok, validar })
  //         → { k: valor } ou null;  validar(v) devolve '' ou { erro, campo }
  //   await RM.janela.aviso({ titulo, texto })                    → só um botão
  //   texto aceita HTML: passe nomes e mensagens por RM.esc.
  const JANELA_IC = {
    mais: '<path d="M12 5v14M5 12h14"/>',
    lapis: '<path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
    lixo: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    alerta: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    volta: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
    copia: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    baixar: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    nuvem: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/><path d="M12 13v-3M12 16h.01"/>'
  };
  const janela = {
    atual: null,
    campo: function (c, i) {
      const id = 'rmDlgC' + i, v = c.valor == null ? '' : String(c.valor), ph = c.placeholder ? ' placeholder="' + esc(c.placeholder) + '"' : '';
      if (c.tipo === 'escolha') {
        return '<div class="rm-dlg-campo" data-k="' + c.k + '" role="radiogroup" aria-label="' + esc(c.rotulo || '') + '">' + (c.rotulo ? '<span class="rm-dlg-rot">' + esc(c.rotulo) + '</span>' : '') +
          c.opcoes.map(function (x) { return '<label class="rm-dlg-op"><input type="radio" name="' + c.k + '" value="' + esc(x[0]) + '"' + (x[0] === v ? ' checked' : '') + '/><span><b>' + esc(x[1]) + '</b>' + (x[2] ? '<small>' + esc(x[2]) + '</small>' : '') + '</span></label>'; }).join('') + '</div>';
      }
      const ctl = c.tipo === 'textarea'
        ? '<textarea id="' + id + '" name="' + c.k + '" rows="' + (c.linhas || 4) + '"' + ph + ' maxlength="' + (c.max || 4000) + '"' + (c.somenteLer ? ' readonly' : '') + '>' + esc(v) + '</textarea>'
        : '<input id="' + id + '" name="' + c.k + '" type="text" value="' + esc(v) + '"' + ph + ' maxlength="' + (c.max || 400) + '" autocomplete="off"/>';
      return '<div class="rm-dlg-campo" data-k="' + c.k + '">' +
        (c.rotulo ? '<label class="rm-dlg-rot" for="' + id + '">' + esc(c.rotulo) + (c.opcional ? ' <i>(opcional)</i>' : '') + '</label>' : '') +
        ctl + (c.ajuda ? '<small class="rm-dlg-aj">' + c.ajuda + '</small>' : '') + '</div>';
    },
    pedir: function (o) {
      if (janela.atual) janela.atual(null);
      return new Promise(function (resolve) {
        const campos = o.campos || [], volta = document.activeElement, fundo = document.createElement('div');
        fundo.className = 'rm-dlg-fundo';
        fundo.innerHTML = '<form class="rm-dlg' + (o.perigo ? ' perigo' : '') + '" role="dialog" aria-modal="true" aria-labelledby="rmDlgT"' + (o.texto ? ' aria-describedby="rmDlgX"' : '') + ' novalidate>' +
          '<div class="rm-dlg-cab">' +
            (o.icone ? '<span class="rm-dlg-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (JANELA_IC[o.icone] || '') + '</svg></span>' : '') +
            '<div class="rm-dlg-tit"><h2 id="rmDlgT">' + esc(o.titulo) + '</h2>' + (o.texto ? '<p class="rm-dlg-txt" id="rmDlgX">' + o.texto + '</p>' : '') + '</div>' +
            '<button type="button" class="rm-dlg-x" aria-label="Fechar" title="Fechar (Esc)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>' +
          '</div>' +
          (campos.length ? '<div class="rm-dlg-campos">' + campos.map(janela.campo).join('') + '</div>' : '') +
          '<p class="rm-dlg-erro" role="alert" hidden></p>' +
          '<div class="rm-dlg-bts">' +
            (o.so ? '' : '<button type="button" class="rm-dlg-bt rm-dlg-nao">' + esc(o.cancelar || 'Cancelar') + '</button>') +
            '<button type="submit" class="rm-dlg-bt rm-dlg-sim">' + esc(o.ok || 'OK') + '</button>' +
          '</div></form>';
        document.body.appendChild(fundo);
        const f = fundo.firstElementChild, erroEl = f.querySelector('.rm-dlg-erro');
        const valores = function () { const v = {}; campos.forEach(function (c) { v[c.k] = f.elements[c.k].value.trim(); }); return v; };
        const erro = function (msg, k) {
          erroEl.textContent = msg || ''; erroEl.hidden = !msg;
          f.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); });
          const el = k && f.elements[k];
          if (el && el.focus) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
          f.classList.remove('treme'); void f.offsetWidth; if (msg) f.classList.add('treme');
        };
        const tecla = function (e) {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fim(null); return; }
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.tagName === 'TEXTAREA') { e.preventDefault(); f.requestSubmit(); return; }
          if (e.key === 'Tab') {
            const it = Array.prototype.filter.call(f.querySelectorAll('input, textarea, button'), function (x) { return !x.disabled && x.offsetParent !== null; });
            if (!it.length) return;
            const a = it[0], z = it[it.length - 1];
            if (!f.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
            else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
            else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
          }
        };
        const fim = function (r) {
          if (janela.atual !== fim) return;
          janela.atual = null;
          document.removeEventListener('keydown', tecla, true);
          fundo.classList.add('saindo');
          setTimeout(function () { fundo.remove(); }, 180);
          if (volta && volta.focus && volta !== document.body && document.contains(volta)) { try { volta.focus({ preventScroll: true }); } catch (e) { /* sem foco de volta */ } }
          resolve(r);
        };
        janela.atual = fim;
        document.addEventListener('keydown', tecla, true);
        f.addEventListener('submit', function (e) {
          e.preventDefault();
          const v = valores();
          for (let i = 0; i < campos.length; i++) { const c = campos[i]; if (c.obrigatorio && !v[c.k]) return erro(c.vazio || 'Preencha o campo "' + c.rotulo + '".', c.k); }
          const e2 = o.validar && o.validar(v);
          if (e2) return erro(e2.erro || e2, e2.campo);
          fim(campos.length ? v : true);
        });
        f.querySelector('.rm-dlg-x').addEventListener('click', function () { fim(null); });
        const nao = f.querySelector('.rm-dlg-nao');
        if (nao) nao.addEventListener('click', function () { fim(null); });
        let baixou = null;
        fundo.addEventListener('mousedown', function (e) { baixou = e.target; });
        fundo.addEventListener('click', function (e) { if (e.target === fundo && baixou === fundo) fim(null); });
        f.addEventListener('input', function () { erro(''); });
        requestAnimationFrame(function () {
          const p = f.querySelector('.rm-dlg-campos input:checked') || f.querySelector('.rm-dlg-campos input, .rm-dlg-campos textarea');
          if (p) { p.focus(); if (p.value && p.select) p.select(); return; }
          ((o.perigo && nao) || f.querySelector('.rm-dlg-sim')).focus();
        });
      });
    },
    texto: function (o) {
      return janela.pedir(Object.assign({ icone: 'mais', ok: 'Criar' }, o, { campos: [{ k: 'v', rotulo: o.rotulo || '', valor: o.valor, placeholder: o.placeholder, ajuda: o.ajuda, obrigatorio: true, max: o.max || 80 }] }))
        .then(function (r) { return r ? r.v : null; });
    },
    confirmar: function (o) {
      const perigo = o.perigo !== false;
      return janela.pedir(Object.assign({ icone: perigo ? 'lixo' : 'alerta', ok: perigo ? 'Remover' : 'Continuar' }, o, { perigo: perigo }))
        .then(function (r) { return !!r; });
    },
    aviso: function (o) { return janela.pedir(Object.assign({ icone: 'alerta', ok: 'Entendi', so: true }, o)); }
  };

  window.RM = { perfil: perfil, sessao: sessao, pode: sessao.pode, api: api, tema: tema, janela: janela, esc: esc, norm: norm, slug: slug, brl: brl, fone: fone };

  // Registro de acesso: uma vez por ferramenta a cada vez que a pessoa abre (por aba). Quem é vem do login.
  const ferramenta = FERRAMENTA;
  function registrarAcesso() {
    const chave = 'rm_acesso_' + ferramenta;
    try { if (sessionStorage.getItem(chave)) return; sessionStorage.setItem(chave, '1'); } catch (e) { /* sem armazenamento: registra mesmo assim */ }
    api('acessos', { acao: 'registrar', ferramenta: ferramenta }).catch(function () { /* sem conexão: não registra */ });
  }
  /* ---------- Menu lateral: troca de ferramenta, igual em todas (PADRAO.md, Navegação) ----------
   * Quem desenha é a janela principal: a entrada, ou a ferramenta aberta direto pelo endereço. Dentro da entrada a
   * ferramenta só avisa em que tela está (RM.menu.aqui) e o próximo da fila (RM.menu.proximo).
   * <html data-rm-menu="lateral|gaveta">: a partir de 900 px ele fica ao lado; menor que isso, abre pelo botão da barra de cima. */
  const naEntrada = function () { try { return window.parent !== window && !!window.parent.document.getElementById('raiz'); } catch (e) { return false; } };
  const traco = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  const ICO_CONTA = '<path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 12h6M9 16h4"/>';
  // Agrupado pelo que a pessoa quer fazer. O id é o endereço na entrada (#hub/crm); quem vê cada item sai de PRECISA
  const MENU = [
    { itens: [
      { id: 'inicio', nome: 'Início', ico: '<path d="M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>' },
      { id: 'hub/controle', nome: 'Minha calculadora', ico: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="M12 18l4-5"/><path d="M8 21h8"/>' }
    ] },
    { nome: 'Vender', itens: [
      { id: 'hub/crm', nome: 'Ficha do CRM', ico: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 21l1.8-5.2A8 8 0 1 1 21 12z"/>' },
      { id: 'hub/propostas', nome: 'Propostas', ico: ICO_CONTA },
      { id: 'hub/renovacao', nome: 'Renovação', ico: '<path d="M4 4v5h5M20 20v-5h-5"/><path d="M19.4 9A8 8 0 0 0 5 7.5M4.6 15A8 8 0 0 0 19 16.5"/>' },
      { id: 'hub/termoIa', nome: 'Termo de Adesão IA', ico: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 16v4M17 18h4"/>' },
      { id: 'calculadora', nome: 'Calculadora de preços', fora: true, ico: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"/>' }
    ] },
    { nome: 'Dia a dia', itens: [
      { id: 'distribuidor', nome: 'Distribuidor de Leads', ico: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.8 3.5 5.7"/>' },
      { id: 'processos', nome: 'Processos Comerciais', ico: '<path d="M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13c-1.2-.75-2.8-1.25-4.5-1.25s-3.3.5-4.5 1.25"/>' }
    ] },
    { nome: 'Gestão', itens: [
      { id: 'gestao', nome: 'Painel de gestão', ico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>' },
      { id: 'usuarios', nome: 'Usuários e permissões', ico: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>' },
      { id: 'acessos', nome: 'Registro de acessos', ico: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
      { id: 'custos', nome: 'Custos da IA', ico: '<path d="M12 3v18M16.5 7.5C16 6 14.3 5.5 12 5.5c-2.5 0-4.5 1-4.5 3.2 0 4.6 9 2 9 6.6 0 2.2-2 3.2-4.5 3.2-2.4 0-4.2-.8-4.7-2.5"/>' }
    ] }
  ];
  const TEM_MENU = !semTela && !NO_ARQUIVO && /^(entrada|hub|processos|distribuidor|gestao|usuarios|acessos|custos)$/.test(FERRAMENTA) && (window.parent === window || naEntrada());
  const acima = TEM_MENU && naEntrada() && window.parent.RM && window.parent.RM.menu;   // o menu da entrada, para a ferramenta aberta dentro dela
  const DONO = TEM_MENU && !acima;                     // esta janela desenha o menu
  const DESATUALIZADA = DONO && window.parent !== window;   // entrada aberta desde antes do menu lateral: a ferramenta desenha o seu, e o clique recarrega tudo
  const html = document.documentElement;

  /* ---------- Movimento (os tempos e o desenho ficam em comum.css) ---------- */
  /** A tela nova entra. Chame ao trocar de tela; ao só atualizar os números, não: movimento sem motivo cansa. */
  window.RM.entrar = function (el) {
    if (!el) return;
    clearTimeout(el.rmEntra);
    el.removeAttribute('data-rm-espera'); el.removeAttribute('data-rm-entra');
    void el.offsetWidth;
    el.setAttribute('data-rm-entra', '');
    el.rmEntra = setTimeout(function () { el.removeAttribute('data-rm-entra'); }, 900);
  };
  /** O fundo do item atual desliza até o próximo. caixa: a fila de botões; qual: o seletor do atual ('.on'). Volta a função que acerta na hora. */
  window.RM.marca = function (caixa, qual) {
    const m = document.createElement('i');
    let antes = '';
    m.className = 'rm-marca'; m.setAttribute('aria-hidden', 'true');
    caixa.setAttribute('data-rm-marca', '');
    const acertar = function () {
      if (m.parentNode !== caixa) caixa.appendChild(m);   // a fila foi refeita
      const on = [].filter.call(caixa.querySelectorAll(qual), function (e) { return e.offsetWidth; })[0];
      if (!on) { m.style.opacity = 0; antes = ''; return; }
      let x = 0, y = 0;
      for (let e = on; e && e !== caixa; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      const novo = 'translate(' + x + 'px, ' + y + 'px)|' + on.offsetWidth + 'px|' + on.offsetHeight + 'px';
      if (novo === antes) return;
      const p = novo.split('|');
      if (!antes) m.style.transition = 'none';   // a primeira vez já nasce no lugar
      m.style.transform = p[0]; m.style.width = p[1]; m.style.height = p[2]; m.style.opacity = 1;
      if (!antes) { void m.offsetWidth; m.style.transition = ''; }
      antes = novo;
    };
    new MutationObserver(acertar).observe(caixa, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'aria-selected', 'aria-pressed', 'hidden'] });
    new ResizeObserver(acertar).observe(caixa);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(acertar);
    acertar();
    return acertar;
  };
  let marcaMenu = function () {};
  let atual = FERRAMENTA === 'entrada' ? (location.hash.slice(1) || 'inicio') : FERRAMENTA, proximo = '';

  const nomeDoItem = function (i) { return i.id === 'hub/controle' && !sessao.temMetas() ? 'Controle do mês' : i.nome; };
  const itemDoMenu = function (id) { let x = null; MENU.forEach(function (g) { g.itens.forEach(function (i) { if (i.id === id) x = i; }); }); return x; };
  const enderecoDe = function (id) {
    if (id === 'calculadora') return '/calculadora';   // é para mostrar ao cliente: abre em outra guia
    return (FERRAMENTA === 'entrada' ? '' : DESATUALIZADA ? '/?novo=1' : '/') + '#' + id;
  };

  const menu = {
    /** A ferramenta avisa em que tela está: marca no menu e guarda no endereço (voltar e recarregar caem nela). */
    aqui(id) {
      if (acima) { acima.aqui(id); return; }
      if (!DONO) return;
      if (FERRAMENTA === 'entrada') {
        const h = location.hash.slice(1);
        if (h.split('/')[0] !== id.split('/')[0]) return;   // aviso de uma ferramenta que não está na tela
        if (h !== id) history.replaceState(null, '', '#' + id);
      }
      menu.marcar(id);
    },
    /** Marca o item e refaz o que depende dele (largura do menu, nome na barra do celular, título da aba). */
    marcar(id) {
      atual = id;
      if (!DONO) return;
      document.querySelectorAll('.rm-menu [data-id]').forEach(function (a) {
        const on = a.dataset.id === atual;
        a.classList.toggle('on', on);
        if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      const item = itemDoMenu(atual), t = document.querySelector('.rm-barra-t');
      if (t) t.innerHTML = item && item.id !== 'inicio' ? '<b>' + esc(nomeDoItem(item)) + '</b>' : '<img class="rm-logo" src="/logo-revenda-mais.png" alt="Revenda Mais"/>';
      if (FERRAMENTA === 'entrada') document.title = (item && item.id !== 'inicio' ? nomeDoItem(item) : 'Hub Comercial') + ' · Revenda Mais';
      tema.aplicar();
      menuLargura();
    },
    /** Próximo da fila, embaixo do Distribuidor de Leads. */
    proximo(nome) {
      if (acima) { acima.proximo(nome); return; }
      proximo = nome || '';
      const p = document.querySelector('.rm-menu [data-proximo]');
      if (p) { p.textContent = proximo ? 'Próximo: ' + proximo : ''; p.hidden = !proximo; }
      marcaMenu();
    }
  };
  window.RM.menu = menu;

  if (TEM_MENU) {
    // Dentro da entrada, quem manda é a largura da janela toda, não a do quadro
    const w = acima ? window.parent : window, lado = w.matchMedia('(min-width: 900px)');
    const modo = function () { menuGaveta(false); html.setAttribute('data-rm-menu', lado.matches ? 'lateral' : 'gaveta'); menuLargura(); };
    if (DONO) html.setAttribute('data-rm-dono', '');
    lado.addEventListener('change', modo);
    w.matchMedia('(min-width: 1240px)').addEventListener('change', menuLargura);
    modo();
  }
  // Recolhido (só os ícones) ou aberto: a escolha fica por tamanho de tela e vale em todas as ferramentas (o menu nunca muda sozinho ao trocar)
  function menuChave() { return 'rm_menu_' + (matchMedia('(min-width: 1240px)').matches ? 'largo' : 'estreito'); }
  function menuRecolhido() {
    let v = null;
    try { v = localStorage.getItem(menuChave()); } catch (e) { /* sem armazenamento: o padrão */ }
    return v ? v === 'recolhido' : !matchMedia('(min-width: 1240px)').matches;
  }
  function menuLargura() {
    if (!DONO) return;
    const r = html.getAttribute('data-rm-menu') === 'lateral' && menuRecolhido();
    html.toggleAttribute('data-rm-recolhido', r);
    const b = document.querySelector('.rm-menu-recolher');
    if (b) { b.title = r ? 'Abrir o menu' : 'Recolher o menu'; b.setAttribute('aria-label', b.title); b.setAttribute('aria-expanded', String(!r)); }
    document.querySelectorAll('.rm-menu [data-id], .rm-menu [data-rm-perfil]').forEach(function (a) { if (r) a.title = a.dataset.nome; else a.removeAttribute('title'); });
    marcaMenu();
  }
  function menuGaveta(sim) {
    const m = document.querySelector('.rm-menu');
    if (!DONO || !m) return;
    const era = html.hasAttribute('data-rm-gaveta');
    html.toggleAttribute('data-rm-gaveta', sim);
    // Aberta, o resto da página não recebe foco; fechada, é a gaveta que não recebe
    [].forEach.call(document.body.children, function (el) { if (!el.matches('.rm-menu, .rm-menu-veu, script')) el.inert = sim; });
    const b = document.querySelector('.rm-barra-bt');
    b.setAttribute('aria-expanded', String(sim));
    if (sim) (m.querySelector('.on') || m.querySelector('a')).focus();
    else if (era) b.focus();
  }
  function menuItens() {
    const c = document.querySelector('.rm-menu-itens');
    if (!c) return;
    c.innerHTML = MENU.map(function (g) {
      const l = g.itens.filter(function (i) { return sessao.podeAbrir(i.id); });
      if (!l.length) return '';
      return '<div class="rm-menu-gr"' + (g.nome ? ' role="group" aria-label="' + g.nome + '"><b>' + g.nome + '</b>' : '>') + l.map(function (i) {
        const nome = nomeDoItem(i);
        return '<a class="rm-menu-it" data-id="' + i.id + '" data-nome="' + esc(nome) + '" href="' + enderecoDe(i.id) + '"' + (i.fora ? ' target="_blank" rel="noopener"' : DESATUALIZADA ? ' target="_top"' : '') + '>' + traco(i.ico) +
          '<span>' + esc(nome) + (i.id === 'distribuidor' ? '<small data-proximo hidden></small>' : '') + '</span>' + (i.fora ? '<i title="Abre em outra guia">' + traco('<path d="M8 16L17 7M9 7h8v8"/>') + '</i>' : '') + '</a>';
      }).join('') + '</div>';
    }).join('');
    const p = document.querySelector('.rm-menu [data-rm-perfil]');
    p.dataset.nome = 'Seu perfil';
    p.querySelector('span').textContent = perfil.primeiroNome() || 'Entrar';
    menu.proximo(proximo);
    menu.marcar(atual);
  }
  function montarMenu() {
    if (!DONO || document.querySelector('.rm-menu')) return;
    const logo = '<img class="rm-logo" src="/logo-revenda-mais.png" alt="Revenda Mais, ir para o início"/>';
    const m = document.createElement('nav');
    m.className = 'rm-menu';
    m.setAttribute('aria-label', 'Ferramentas');
    m.innerHTML = '<div class="rm-menu-cab"><a class="rm-menu-logo" data-ir href="' + enderecoDe('inicio') + '"' + (DESATUALIZADA ? ' target="_top"' : '') + '>' + logo + '</a>' +
        '<button type="button" class="rm-menu-bt rm-menu-recolher">' + traco('<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>') + '</button>' +
        '<button type="button" class="rm-menu-bt rm-menu-fechar" aria-label="Fechar o menu">' + traco('<path d="M18 6L6 18M6 6l12 12"/>') + '</button></div>' +
      '<div class="rm-menu-itens"></div>' +
      '<div class="rm-menu-pe"><button type="button" class="rm-menu-it" data-rm-perfil>' + traco('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>') + '<span></span></button><button data-rm-tema></button></div>';
    const barra = document.createElement('div');
    barra.className = 'rm-barra';
    barra.innerHTML = '<button type="button" class="rm-menu-bt rm-barra-bt" aria-expanded="false" aria-label="Abrir o menu">' + traco('<path d="M4 7h16M4 12h16M4 17h16"/>') + '</button><div class="rm-barra-t"></div>';
    const veu = document.createElement('div');
    veu.className = 'rm-menu-veu';
    document.body.prepend(barra, m, veu);
    barra.querySelector('button').addEventListener('click', function () { menuGaveta(true); });
    veu.addEventListener('click', function () { menuGaveta(false); });
    m.querySelector('.rm-menu-fechar').addEventListener('click', function () { menuGaveta(false); });
    m.querySelector('.rm-menu-recolher').addEventListener('click', function () {
      try { localStorage.setItem(menuChave(), menuRecolhido() ? 'aberto' : 'recolhido'); } catch (e) { /* sem armazenamento: fica como está */ }
      menuLargura();
    });
    m.querySelector('[data-rm-perfil]').addEventListener('click', function () { menuGaveta(false); perfil.pedir(); });
    m.addEventListener('click', function (e) {
      const a = e.target.closest('a[href]');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      menuGaveta(false);
      // O Hub aberto direto (/hub) troca de tela sem sair da página: não perde o que está preenchido
      const p = (a.dataset.id || '').split('/');
      if (p[1] && p[0] === FERRAMENTA && typeof window.abrirAba === 'function') { e.preventDefault(); window.abrirAba(p[1]); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && html.hasAttribute('data-rm-gaveta')) menuGaveta(false); });
    menuItens();
    sessao.aoMudar(menuItens);
    sessao.aoMudar(fila);
    fila();
    setInterval(fila, 60000);
    document.addEventListener('visibilitychange', fila);
    window.addEventListener('focus', fila);
    marcaMenu = window.RM.marca(document.querySelector('.rm-menu-itens'), '.rm-menu-it.on');
  }
  function fila() {
    if (document.hidden || !sessao.pode('distribuidor.proximo', 'distribuidor.distribuir')) return;   // ver o próximo é permissão à parte (quem distribui já vê)
    api('distribuidor', { acao: 'proximo' }).then(function (r) { menu.proximo(r.proximo || ''); }).catch(function () { /* sem conexão: fica o último */ });
  }
  /** Vai para uma ferramenta ou tela ('inicio', 'hub/crm', 'gestao'), de qualquer janela. */
  function irPara(id) {
    if (FERRAMENTA === 'entrada') location.hash = id;
    else (naEntrada() ? window.parent : window).location.href = '/#' + id;
  }
  window.RM.irPara = irPara;
  const montarTudo = function () {
    montarMenu(); aplicarPermissoes(); tema.aplicar();
    document.querySelectorAll('.rm-abas').forEach(function (n) { window.RM.marca(n, '.on, .is-atual, [aria-current="page"]'); });
    document.querySelectorAll('.tabs[role="tablist"]').forEach(function (n) { window.RM.marca(n, '[aria-selected="true"]'); });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarTudo); else montarTudo();
  // Dentro da entrada: já dá para mostrar (ela segura a tela anterior até aqui)
  if (acima) document.addEventListener('DOMContentLoaded', function () { const w = window.parent; setTimeout(function () { w.dispatchEvent(new w.CustomEvent('rm-pronta', { detail: FERRAMENTA })); }, 30); });

  // Dentro da entrada, um link para outra ferramenta (/usuarios, /#hub/termo) troca de ferramenta, em vez de abrir uma dentro da outra
  document.addEventListener('click', function (e) {
    const a = acima && e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || e.button || e.ctrlKey || e.metaKey || e.shiftKey || a.origin !== location.origin) return;
    const pag = a.pathname.slice(1), id = pag ? pag : a.hash.slice(1) || 'inicio';
    if (id === FERRAMENTA || (pag && (!PRECISA[pag] || pag === 'calculadora'))) return;
    e.preventDefault();
    irPara(id);
  });

  // O hub escondido que a calculadora usa para gerar o PDF (aria-hidden) não conta como acesso
  let escondido = false;
  try { escondido = !!(window.frameElement && window.frameElement.getAttribute('aria-hidden') === 'true'); } catch (e) { /* outro site */ }
  if (/^(entrada|hub|processos|distribuidor|calculadora|custos|acessos|usuarios)$/.test(ferramenta) && !NO_ARQUIVO && !escondido) {
    sessao.pronto.then(function (u) { if (u && sessao.podeAbrir(ferramenta)) registrarAcesso(); });
  }

  /* ---------- Avisos no navegador e no celular (Web Push: api/avisos.js, api/_push.js e sw.js) ----------
   * RM.avisos.estado(): 'ligado', 'pedir' (ainda não perguntou), 'bloqueado' (a pessoa negou no navegador),
   *   'iphone' (no iPhone só chega pelo ícone do site na Tela de Início) ou 'sem' (navegador não recebe).
   * RM.avisos.ligar(): pede a permissão (chamar num clique) e inscreve este aparelho. Resolve true se ligou. */
  const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const avisos = {
    suportado: function () { return 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && !NO_ARQUIVO; },
    estado: function () {
      if (!avisos.suportado()) return iOS && !navigator.standalone ? 'iphone' : 'sem';
      return Notification.permission === 'granted' ? 'ligado' : Notification.permission === 'denied' ? 'bloqueado' : 'pedir';
    },
    /** Guarda no servidor a inscrição deste navegador (refeita a cada abertura: o navegador às vezes troca). */
    inscrever: function (novo) {
      if (avisos.estado() !== 'ligado') return Promise.resolve(false);
      return navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready; }).then(async function (reg) {
        let sub = await reg.pushManager.getSubscription();
        const nova = !sub;
        if (!sub) {
          const chave = (await api('avisos', { acao: 'chave' })).chave;
          const b = atob(chave.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - chave.length % 4) % 4));
          sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(b, function (c) { return c.charCodeAt(0); }) });
        }
        await api('avisos', { acao: 'inscrever', sub: sub.toJSON(), novo: nova || !!novo });
        return true;
      }).catch(function (e) { console.warn('Avisos indisponíveis neste navegador:', e); return false; });
    },
    ligar: async function () {
      const e = avisos.estado();
      if (e === 'iphone') {
        await janela.aviso({ titulo: 'Avisos no iPhone', icone: 'sino', ok: 'Entendi',
          texto: 'No iPhone, os avisos chegam pelo ícone do sistema na Tela de Início. No Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. Abra o sistema por esse ícone e ative os avisos.' });
        return false;
      }
      if (e === 'sem') { await janela.aviso({ titulo: 'Este navegador não recebe avisos', icone: 'sino', texto: 'Use o Chrome, o Edge, o Firefox ou o Safari atualizados para receber os avisos no navegador e no celular.' }); return false; }
      if (e === 'bloqueado') {
        await janela.aviso({ titulo: 'Os avisos estão bloqueados', icone: 'sino',
          texto: 'O navegador bloqueou os avisos deste site. Libere em <b>Configurações do site</b> (o cadeado ao lado do endereço), em <b>Notificações</b>, e tente de novo. No celular: Configurações do Chrome, Configurações do site, Notificações.' });
        return false;
      }
      if (e === 'pedir' && (await Notification.requestPermission()) !== 'granted') return false;
      return avisos.inscrever(true);
    }
  };
  window.RM.avisos = avisos;

  /* ---------- Diretriz nova da diretoria: abre numa janela ao abrir o sistema, até a pessoa marcar "Não quero ver novamente" ----------
   * Só na janela principal (a entrada, ou a ferramenta aberta sozinha): as ferramentas dentro da entrada não repetem.
   * Nem na Calculadora (é mostrada ao cliente). "Fechar" vale até a próxima abertura (outra aba, outro dia);
   * "Não quero ver novamente" fica no servidor (api/processos.js), para a pessoa, em todos os aparelhos. */
  const principal = (function () { try { return window.top === window; } catch (e) { return false; } })();
  const DEC_SESSAO = 'rm_diretrizes_abertas';   // ids já mostrados nesta abertura (aba)
  let decAberta = false, decUltima = 0;
  const ICO_MEGAFONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
  const ICO_SINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>';
  JANELA_IC.sino = '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>';
  const lerSessao = function () { try { return JSON.parse(sessionStorage.getItem(DEC_SESSAO) || '[]') || []; } catch (e) { return []; } };

  /** O texto da diretriz vem do editor do Processos: só a estrutura (parágrafos, negrito, listas, links e imagens do Processos). */
  function limparHtml(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html || '');
    const OK = { P: 'p', BR: 'br', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', UL: 'ul', OL: 'ol', LI: 'li', A: 'a', H1: 'h4', H2: 'h4', H3: 'h4', H4: 'h4',
      BLOCKQUOTE: 'blockquote', HR: 'hr', TABLE: 'table', THEAD: 'thead', TBODY: 'tbody', TR: 'tr', TH: 'th', TD: 'td', DIV: 'div', SPAN: 'span', IMG: 'img' };
    const FORA = /^(SCRIPT|STYLE|META|LINK|TITLE|HEAD|IFRAME|OBJECT|EMBED|SVG|MATH|NOSCRIPT|TEMPLATE|FORM|INPUT|BUTTON|SELECT|TEXTAREA|VIDEO|AUDIO|CANVAS)$/;
    const passa = function (de, para) {
      de.childNodes.forEach(function (n) {
        if (n.nodeType === 3) { para.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1 || FORA.test(n.tagName)) return;
        const tag = OK[n.tagName];
        if (!tag) { passa(n, para); return; }
        const e = document.createElement(tag);
        if (tag === 'a') {
          const h = (n.getAttribute('href') || '').trim();
          if (!/^(https?:|mailto:|tel:)/i.test(h)) { passa(n, para); return; }
          e.setAttribute('href', h); e.setAttribute('target', '_blank'); e.setAttribute('rel', 'noopener');
        }
        if (tag === 'img') {
          const s = n.getAttribute('src') || '';
          if (!/^(\/api\/processos\?arquivo=|data:image\/(png|jpe?g|gif|webp);)/.test(s)) return;
          e.setAttribute('src', s); e.setAttribute('alt', ''); e.setAttribute('loading', 'lazy');
        }
        para.appendChild(e);
        passa(n, e);
      });
    };
    const out = document.createElement('div');
    passa(t.content, out);
    return out.innerHTML;
  }
  const DEC_PARA = { interno: 'Consultores internos', externo: 'Consultores externos', sdr: 'SDRs' };   // público da diretriz (api/_permissoes.js)
  const dataBr = function (iso) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };

  /** Pergunta ao servidor o que a pessoa ainda não marcou. forcar: mostra mesmo o que já abriu nesta aba (clique no aviso). */
  function novidades(forcar) {
    if (!principal || NA_TELA_DE_ENTRAR || NO_ARQUIVO || FERRAMENTA === 'calculadora' || decAberta || !sessao.usuario) return;
    decUltima = Date.now();
    api('processos', { acao: 'novidades' }).then(function (r) {
      const itens = (r && r.itens) || [], ja = lerSessao();
      if (!itens.length || decAberta) return;
      if (!forcar && itens.every(function (x) { return ja.indexOf(x.id) !== -1; })) return;
      try { sessionStorage.setItem(DEC_SESSAO, JSON.stringify(ja.concat(itens.map(function (x) { return x.id; })).slice(-100))); } catch (e) { /* sem armazenamento */ }
      mostrarNovidades(itens);
    }).catch(function () { /* sem conexão: tenta na próxima abertura */ });
  }

  function mostrarNovidades(itens) {
    decAberta = true;
    const volta = document.activeElement, fundo = document.createElement('div');
    const um = itens.length === 1, TIT = { 'Comunicado': 'Novo comunicado da diretoria', 'Decisão da diretoria': 'Nova decisão da diretoria', 'Nova diretriz': 'Nova diretriz da diretoria' };
    const titulo = um ? (TIT[itens[0].tipo] || 'Novidade da diretoria') : itens.length + ' novidades da diretoria';
    const verDec = sessao.podeAbrir('processos');
    const est = avisos.estado(), pedirAviso = est === 'pedir' || est === 'iphone' || est === 'bloqueado';
    fundo.className = 'rm-dlg-fundo rm-dec-fundo';
    fundo.innerHTML = '<section class="rm-dlg rm-dec" role="dialog" aria-modal="true" aria-labelledby="rmDecT" aria-describedby="rmDecX" tabindex="-1">' +
      '<div class="rm-dlg-cab"><span class="rm-dlg-ic">' + ICO_MEGAFONE + '</span>' +
        '<div class="rm-dlg-tit"><h2 id="rmDecT">' + esc(titulo) + '</h2><p class="rm-dlg-txt" id="rmDecX">' + (um ? 'Leia' : 'Leia todas') + ' antes de negociar. ' +
          (um ? 'Ela volta' : 'Elas voltam') + ' a aparecer sempre que você abrir o sistema, até você marcar <b>Não quero ver novamente</b>.</p></div>' +
        '<button type="button" class="rm-dlg-x" aria-label="Fechar" title="Fechar (aparece de novo na próxima vez que você abrir o sistema)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>' +
      '<div class="rm-dec-lista">' + itens.map(function (x) {
        return '<article class="rm-dec-it"><div class="rm-dec-meta">' + (dataBr(x.data) ? '<span>' + dataBr(x.data) + '</span>' : '') +
          '<span class="rm-dec-tag">' + esc(x.tipo) + '</span><span class="rm-dec-tag rm-dec-area">' + esc(x.area) + '</span>' +
          (DEC_PARA[x.para] ? '<span class="rm-dec-tag rm-dec-para">Só para ' + DEC_PARA[x.para] + '</span>' : '') + '</div>' +
          '<h3>' + esc(x.titulo) + '</h3>' +
          (x.resumo && x.resumo.length ? '<div class="rm-dec-resumo"><b>Em resumo</b><ul>' + x.resumo.map(function (y) { return '<li>' + esc(y) + '</li>'; }).join('') + '</ul></div>' : '') +
          '<div class="rm-dec-x">' + limparHtml(x.texto) + '</div>' +
          (x.por ? '<p class="rm-dec-por">Publicada por ' + esc(x.por) + '</p>' : '') + '</article>';
      }).join('') + '</div>' +
      (pedirAviso ? '<div class="rm-dec-push"><span class="rm-dec-push-ic">' + ICO_SINO + '</span><div><b>Receba as próximas no celular e no navegador</b>' +
        '<span>' + (est === 'bloqueado' ? 'Os avisos deste site estão bloqueados neste navegador.' : est === 'iphone' ? 'No iPhone, pelo ícone do sistema na Tela de Início.' : 'Chega um aviso assim que a diretoria publicar, mesmo com o sistema fechado.') + '</span></div>' +
        '<button type="button" class="rm-dec-push-bt">' + (est === 'bloqueado' ? 'Como liberar' : est === 'iphone' ? 'Como ativar' : 'Ativar avisos') + '</button></div>' : '') +
      '<p class="rm-dlg-erro" role="alert" hidden></p>' +
      '<div class="rm-dlg-bts">' + (verDec ? '<button type="button" class="rm-dec-ver">Ver em Decisões e diretrizes</button>' : '') +
        '<button type="button" class="rm-dlg-bt rm-dlg-nao">Fechar</button><button type="button" class="rm-dlg-bt rm-dlg-sim">Não quero ver novamente</button></div>' +
      '</section>';
    document.body.appendChild(fundo);
    const caixa = fundo.firstElementChild, erroEl = caixa.querySelector('.rm-dlg-erro'), sim = caixa.querySelector('.rm-dlg-sim');
    const fechar = function () {
      if (!decAberta) return;
      decAberta = false;
      document.removeEventListener('keydown', tecla, true);
      fundo.classList.add('saindo');
      setTimeout(function () { fundo.remove(); }, 180);
      if (volta && volta.focus && volta !== document.body && document.contains(volta)) { try { volta.focus({ preventScroll: true }); } catch (e) { /* sem foco de volta */ } }
    };
    const tecla = function (e) {
      if (janela.atual) return;   // uma janela do site por cima (como ativar os avisos): ela responde
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key === 'Tab') {
        const it = Array.prototype.filter.call(caixa.querySelectorAll('button, a[href]'), function (x) { return !x.disabled && x.offsetParent !== null; });
        if (!it.length) return;
        const a = it[0], z = it[it.length - 1];
        if (!caixa.contains(document.activeElement) || document.activeElement === caixa) { e.preventDefault(); (e.shiftKey ? z : a).focus(); }
        else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    };
    document.addEventListener('keydown', tecla, true);
    caixa.querySelector('.rm-dlg-x').addEventListener('click', fechar);
    caixa.querySelector('.rm-dlg-nao').addEventListener('click', fechar);
    let baixou = null;
    fundo.addEventListener('mousedown', function (e) { baixou = e.target; });
    fundo.addEventListener('click', function (e) { if (e.target === fundo && baixou === fundo) fechar(); });
    sim.addEventListener('click', function () {
      sim.disabled = true; sim.textContent = 'Salvando…'; erroEl.hidden = true;
      api('processos', { acao: 'nao-ver', ids: itens.map(function (x) { return x.id; }) }).then(fechar).catch(function (e) {
        sim.disabled = false; sim.textContent = 'Não quero ver novamente';
        erroEl.textContent = 'Não consegui salvar agora (' + e.message + '). Tente de novo.'; erroEl.hidden = false;
      });
    });
    const ver = caixa.querySelector('.rm-dec-ver');
    if (ver) ver.addEventListener('click', function () {
      fechar();
      if (FERRAMENTA === 'entrada') location.hash = 'processos/dec';
      else if (FERRAMENTA === 'processos' && typeof window.abrirAba === 'function') window.abrirAba('dec');
      else location.href = '/#processos/dec';
    });
    const push = caixa.querySelector('.rm-dec-push-bt');
    if (push) push.addEventListener('click', function () {
      avisos.ligar().then(function (ok) {
        if (!ok) return;
        const box = caixa.querySelector('.rm-dec-push');
        box.classList.add('ligado');
        box.innerHTML = '<span class="rm-dec-push-ic">' + ICO_SINO + '</span><div><b>Avisos ligados neste aparelho</b><span>A próxima diretriz chega aqui, mesmo com o sistema fechado.</span></div>';
      });
    });
    requestAnimationFrame(function () { try { caixa.focus({ preventScroll: true }); } catch (e) { caixa.focus(); } });
  }
  window.RM.novidades = novidades;

  if (principal && !NA_TELA_DE_ENTRAR && !NO_ARQUIVO) {
    // Clique no aviso com o sistema já aberto (sw.js): mostra a diretriz de novo
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.rm === 'diretriz') novidades(true); });
    // Ao abrir; e de volta à aba depois de um tempo (sistema aberto o dia todo), pergunta de novo
    sessao.pronto.then(function (u) {
      if (!u) return;
      setTimeout(function () { novidades(false); }, 700);
      try { if (!sessionStorage.getItem('rm_avisos_inscrito')) { sessionStorage.setItem('rm_avisos_inscrito', '1'); avisos.inscrever(false); } } catch (e) { /* sem armazenamento */ }
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - decUltima > 15 * 60000) novidades(false); });
  }

  // Ao abrir: confere com o servidor quem está logado (fora da tela de entrar e da versão baixada em arquivo)
  if (!NA_TELA_DE_ENTRAR && !NO_ARQUIVO) sessao.conferir();
  else prontoOk(null);
})();
