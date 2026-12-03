// comum.js: o que toda página do Hub Comercial usa (ver PADRAO.md). Carregar com /comum.css.
//   RM.perfil  quem está usando: { nome, email, fone }, o mesmo em todas as ferramentas
//   RM.api     chama uma função do servidor: await RM.api('controle', { acao: 'ler', ... })
//   RM.tema    modo claro/escuro (segue o computador até a pessoa escolher); botão: <button data-rm-tema></button>
//   Canto de cima igual em todas as ferramentas (próximo da fila, tema e perfil): <div data-rm-topo></div>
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

  const CHAVE = 'rm_perfil';
  const ouvintes = [];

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
  const emailOk = function (e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e); };

  /** Chama /api/<rota> com JSON. Devolve a resposta; em erro, lança Error com .status e a mensagem do servidor. */
  async function api(rota, corpo) {
    const p = perfil.get();   // quem está pedindo: o servidor usa no registro de acessos
    const r = await fetch('/api/' + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({}, corpo, { _quem: p ? { nome: p.nome, email: p.email } : null })) });
    const j = await r.json().catch(function () { return {}; });
    if (!r.ok) { const e = new Error(j.erro || 'Erro ' + r.status); e.status = r.status; e.dados = j; throw e; }
    return j;
  }

  const perfil = {
    get() {
      try { const p = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return p && p.nome && p.email ? p : null; } catch (e) { return null; }
    },
    salvar(p) {
      const limpo = { nome: String(p.nome || '').trim().replace(/\s+/g, ' ').slice(0, 60), email: String(p.email || '').trim().toLowerCase(), fone: fone(p.fone) };
      try { localStorage.setItem(CHAVE, JSON.stringify(limpo)); } catch (e) { /* sem armazenamento: vale só nesta visita */ }
      ouvintes.forEach(function (fn) { fn(limpo); });
      return limpo;
    },
    primeiroNome(p) { return String(((p || perfil.get()) || {}).nome || '').split(' ')[0]; },
    /** Avisa quando o perfil muda, nesta página ou em outra aba/quadro do hub. */
    aoMudar(fn) { ouvintes.push(fn); },
    /** O perfil salvo ou, se não houver, pede agora. */
    garantir() { return Promise.resolve(perfil.get() || perfil.pedir()); },
    /** Abre a janela do perfil. Resolve com o perfil salvo, ou null se cancelar. */
    pedir() {
      return new Promise(function (resolve) {
        const atual = perfil.get();
        const p = atual || {};
        const caixa = document.createElement('div');
        caixa.className = 'rm-perfil';
        caixa.setAttribute('role', 'dialog');
        caixa.setAttribute('aria-modal', 'true');
        caixa.setAttribute('aria-labelledby', 'rmPerfilTitulo');
        caixa.innerHTML =
          '<form class="rm-perfil-card" novalidate>' +
            '<div class="rm-perfil-olho">' + (atual ? 'Seu perfil' : 'Primeiro acesso') + '</div>' +
            '<h2 class="rm-perfil-titulo" id="rmPerfilTitulo">' + (atual ? 'Editar<br/><span>perfil</span>' : 'Quem está<br/><span>usando?</span>') + '</h2>' +
            '<p class="rm-perfil-sub">O mesmo em todas as ferramentas do Hub Comercial: aparece nas propostas, na fila de leads e nos resultados. Fica salvo neste navegador.</p>' +
            '<div class="rm-perfil-campo"><label for="rmPfNome">Seu nome</label><input id="rmPfNome" maxlength="60" autocomplete="name" placeholder="Nome e sobrenome" value="' + esc(p.nome || '') + '"/></div>' +
            '<div class="rm-perfil-campo"><label for="rmPfEmail">E-mail</label><input id="rmPfEmail" type="email" maxlength="120" autocomplete="email" placeholder="nome@revendamais.com.br" value="' + esc(p.email || '') + '"/></div>' +
            '<div class="rm-perfil-campo"><label for="rmPfFone">Telefone / WhatsApp</label><input id="rmPfFone" type="tel" maxlength="16" autocomplete="tel" placeholder="(00) 00000-0000" value="' + esc(p.fone || '') + '"/></div>' +
            '<p class="rm-perfil-erro" role="alert"></p>' +
            '<div class="rm-perfil-acoes"><button type="submit" class="rm-perfil-salvar">' + (atual ? 'Salvar' : 'Começar') + '</button>' +
              (atual ? '<button type="button" class="rm-perfil-cancelar">Cancelar</button>' : '') +
              // No hub: o link que abre o hub já com este perfil em outro computador
              (atual && typeof window.copiarLinkPerfil === 'function' ? '<button type="button" class="rm-perfil-cancelar rm-perfil-link">Copiar meu link</button>' : '') + '</div>' +
          '</form>';
        const form = caixa.querySelector('form');
        const campo = function (id) { return caixa.querySelector('#' + id); };
        campo('rmPfFone').addEventListener('input', function (e) { e.target.value = fone(e.target.value); });
        const antes = document.activeElement;
        const fechar = function (valor) {
          caixa.remove();
          document.removeEventListener('keydown', tecla);
          if (antes && antes.focus) antes.focus();
          resolve(valor);
        };
        const tecla = function (e) { if (e.key === 'Escape' && atual) fechar(null); };
        document.addEventListener('keydown', tecla);
        const cancelar = caixa.querySelector('.rm-perfil-cancelar');
        if (cancelar) cancelar.addEventListener('click', function () { fechar(null); });
        const link = caixa.querySelector('.rm-perfil-link');
        if (link) link.addEventListener('click', function () { window.copiarLinkPerfil(); link.textContent = 'Link copiado'; });
        form.addEventListener('submit', function (e) {
          e.preventDefault();
          const nome = campo('rmPfNome').value.trim(), email = campo('rmPfEmail').value.trim();
          const erro = !/[A-Za-zÀ-ÿ]{2}/.test(nome) ? ['rmPfNome', 'Preencha seu nome (com letras).'] : !emailOk(email) ? ['rmPfEmail', 'Preencha um e-mail válido.'] : null;
          ['rmPfNome', 'rmPfEmail'].forEach(function (id) { campo(id).removeAttribute('aria-invalid'); });
          caixa.querySelector('.rm-perfil-erro').textContent = erro ? erro[1] : '';
          if (erro) { campo(erro[0]).setAttribute('aria-invalid', 'true'); campo(erro[0]).focus(); return; }
          fechar(perfil.salvar({ nome: nome, email: email, fone: campo('rmPfFone').value }));
        });
        document.body.appendChild(caixa);
        campo('rmPfNome').focus();
      });
    }
  };
  // Outra aba ou outro quadro do hub mudou o perfil
  window.addEventListener('storage', function (e) { if (e.key === CHAVE) { const p = perfil.get(); ouvintes.forEach(function (fn) { fn(p); }); } });

  window.RM = { perfil: perfil, api: api, tema: tema, esc: esc, norm: norm, slug: slug, brl: brl, fone: fone };

  // Registro de acesso: uma vez por ferramenta a cada vez que a pessoa abre (por aba), já com o perfil.
  // Sem perfil ainda (primeiro acesso), registra assim que a pessoa se identificar.
  const ferramenta = FERRAMENTA;
  function registrarAcesso() {
    const chave = 'rm_acesso_' + ferramenta;
    try { if (sessionStorage.getItem(chave)) return; sessionStorage.setItem(chave, '1'); } catch (e) { /* sem armazenamento: registra mesmo assim */ }
    api('acessos', { acao: 'registrar', ferramenta: ferramenta }).catch(function () { /* sem conexão: não registra */ });
  }
  /* ---------- Canto de cima, igual em todas as ferramentas: próximo da fila, tema e perfil ---------- */
  const ICO_FILA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.1.7 3.5 2.8 3.5 5.7"/></svg>';
  const ICO_PESSOA = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>';
  const naEntrada = function () { try { return window.parent !== window && !!window.parent.document.getElementById('raiz'); } catch (e) { return false; } };
  // Dentro da entrada, só a ferramenta que está na tela pergunta ao servidor
  const aVista = function () {
    if (document.hidden) return false;
    try { const f = window.frameElement; return !f || (f.classList.contains('on') && f.offsetParent !== null); } catch (e) { return true; }
  };
  function montarTopo() {
    const caixas = document.querySelectorAll('[data-rm-topo]:not(.rm-topo)');
    if (!caixas.length) return;
    caixas.forEach(function (c) {
      c.classList.add('rm-topo');
      c.innerHTML = '<span data-rm-apps></span><a class="rm-chip" data-rm-fila href="/distribuidor#/distribuir?aba=fila" title="Próximo consultor do rodízio">' + ICO_FILA +
          '<span class="rm-chip-rot">Próximo:</span><b data-rm-proximo>—</b></a>' +
        '<button data-rm-tema></button>' +
        '<button type="button" class="rm-chip" data-rm-perfil title="Seu perfil, o mesmo em todas as ferramentas">' + ICO_PESSOA + '<b data-rm-nome></b></button>';
      c.querySelector('[data-rm-fila]').addEventListener('click', function (e) {
        if (!naEntrada()) return;
        e.preventDefault();
        window.parent.location.hash = 'distribuidor';
      });
      c.querySelector('[data-rm-perfil]').addEventListener('click', function () { perfil.pedir(); });
    });
    montarApps();
    tema.aplicar();
    topoNome();
    if (topoUltimo) document.querySelectorAll('[data-rm-proximo]').forEach(function (b) { b.textContent = topoUltimo; });
    if (topoLigado) return;
    topoLigado = true;
    perfil.aoMudar(topoNome);
    topoFila();
    setInterval(topoFila, 60000);
    document.addEventListener('visibilitychange', topoFila);
    window.addEventListener('focus', topoFila);
  }
  let topoLigado = false, topoUltimo = '';

  /* ---------- Trocar de ferramenta: botão de grade (<span data-rm-apps></span>), igual em todas ---------- */
  const ICO_GRADE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="5" r="1.7"/><circle cx="12" cy="5" r="1.7"/><circle cx="19" cy="5" r="1.7"/><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/><circle cx="5" cy="19" r="1.7"/><circle cx="12" cy="19" r="1.7"/><circle cx="19" cy="19" r="1.7"/></svg>';
  const APPS = [
    { id: 'hub', nome: 'Hub Comercial', ico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/></svg>' },
    { id: 'processos', nome: 'Processos Comerciais', ico: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.25v13m0-13C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5s3.3.5 4.5 1.25v13c-1.2-.75-2.8-1.25-4.5-1.25s-3.3.5-4.5 1.25"/></svg>' },
    { id: 'distribuidor', nome: 'Distribuidor de Leads', ico: ICO_FILA },
    { id: 'calculadora', nome: 'Calculadora', fora: true, ico: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01"/></svg>' }
  ];
  const ICO_CASA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10"/></svg>';
  function irPara(id) {
    if (id === 'calculadora') { window.open('/calculadora', '_blank', 'noopener'); return; }   // é para mostrar ao cliente: abre em outra guia
    // Dentro da entrada, troca a ferramenta na própria entrada; fora dela, abre a entrada já na ferramenta
    if (naEntrada()) { window.parent.location.hash = id; return; }
    if (FERRAMENTA === 'entrada') { location.hash = id; return; }
    location.href = '/#' + id;
  }
  function montarApps() {
    document.querySelectorAll('[data-rm-apps]:not(.rm-apps)').forEach(function (c) {
      c.classList.add('rm-apps');
      const atual = FERRAMENTA === 'entrada' ? (location.hash.slice(1) || 'inicio') : FERRAMENTA;
      c.innerHTML = '<button type="button" class="rm-chip rm-apps-btn" aria-haspopup="true" aria-expanded="false" title="Trocar de ferramenta" aria-label="Trocar de ferramenta">' + ICO_GRADE + '</button>' +
        '<div class="rm-apps-menu" role="menu" hidden><div class="rm-apps-rot">Ir para</div><div class="rm-apps-grade">' +
        APPS.map(function (a) {
          return '<button type="button" role="menuitem" class="rm-apps-it' + (a.id === atual ? ' on' : '') + '" data-ir="' + a.id + '"' + (a.id === atual ? ' aria-current="page"' : '') + '><span class="rm-apps-ic">' + a.ico + '</span>' + a.nome + '</button>';
        }).join('') + '</div>' +
        '<button type="button" role="menuitem" class="rm-apps-inicio" data-ir="inicio"><span class="rm-apps-ic">' + ICO_CASA + '</span><span><b>Início</b><small>A tela de entrada</small></span></button></div>';
      const btn = c.querySelector('.rm-apps-btn'), menu = c.querySelector('.rm-apps-menu');
      const abrir = function (sim) { menu.hidden = !sim; btn.setAttribute('aria-expanded', String(sim)); btn.classList.toggle('on', sim); };
      btn.addEventListener('click', function (e) { e.stopPropagation(); abrir(menu.hidden); });
      menu.addEventListener('click', function (e) {
        const it = e.target.closest('[data-ir]');
        if (!it) return;
        abrir(false);
        if (it.dataset.ir !== atual || it.dataset.ir === 'inicio') irPara(it.dataset.ir);
      });
      document.addEventListener('click', function (e) { if (!c.contains(e.target)) abrir(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { abrir(false); btn.focus(); } });
    });
  }
  window.RM.apps = montarApps;
  function topoNome() { document.querySelectorAll('[data-rm-nome]').forEach(function (b) { b.textContent = perfil.primeiroNome() || 'Entrar'; }); }
  function topoFila() {
    if (!aVista()) return;
    api('distribuidor', { acao: 'proximo' }).then(function (r) {
      topoUltimo = r.proximo || '—';
      document.querySelectorAll('[data-rm-proximo]').forEach(function (b) { b.textContent = topoUltimo; });
    }).catch(function () { /* sem conexão: fica o último */ });
  }
  window.RM.topo = montarTopo;
  const montarTudo = function () { montarTopo(); montarApps(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarTudo); else montarTudo();

  // Dentro da entrada (sem a faixa de ferramentas), clicar no logo volta para o início
  document.addEventListener('click', function (e) {
    if (window.parent === window || !e.target.closest || !e.target.closest('.rm-logo, .brand, .logo-card')) return;
    try {
      if (!window.parent.document.getElementById('raiz')) return;
      e.preventDefault(); e.stopPropagation();
      window.parent.location.hash = 'inicio';
    } catch (er) { /* outro site */ }
  }, true);

  // O hub escondido que a calculadora usa para gerar o PDF (aria-hidden) não conta como acesso
  let escondido = false;
  try { escondido = !!(window.frameElement && window.frameElement.getAttribute('aria-hidden') === 'true'); } catch (e) { /* outro site */ }
  if (/^(entrada|hub|processos|distribuidor|calculadora|custos|acessos)$/.test(ferramenta) && location.protocol !== 'file:' && !escondido) {
    if (perfil.get()) registrarAcesso();
    else perfil.aoMudar(function (p) { if (p) registrarAcesso(); });
  }
})();
