// comum.js: o que toda página do Hub Comercial usa (ver PADRAO.md). Carregar com /comum.css.
//   RM.perfil  quem está usando: { nome, email, fone }, o mesmo em todas as ferramentas
//   RM.api     chama uma função do servidor: await RM.api('controle', { acao: 'ler', ... })
//   RM.brl, RM.esc, RM.norm, RM.slug, RM.fone   formatação
// Cada ferramenta aberta fica no registro de acessos (/acessos), com o perfil de quem abriu.
(function () {
  if (window.RM) return;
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
              (atual ? '<button type="button" class="rm-perfil-cancelar">Cancelar</button>' : '') + '</div>' +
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

  window.RM = { perfil: perfil, api: api, esc: esc, norm: norm, slug: slug, brl: brl, fone: fone };

  // Registro de acesso: uma vez por ferramenta a cada vez que a pessoa abre (por aba), já com o perfil.
  // Sem perfil ainda (primeiro acesso), registra assim que a pessoa se identificar.
  const ferramenta = ({ '/': 'entrada', '/index': 'entrada', '/index.html': 'entrada' })[location.pathname] ||
    location.pathname.replace(/^\/|\.html$/g, '');
  function registrarAcesso() {
    const chave = 'rm_acesso_' + ferramenta;
    try { if (sessionStorage.getItem(chave)) return; sessionStorage.setItem(chave, '1'); } catch (e) { /* sem armazenamento: registra mesmo assim */ }
    api('acessos', { acao: 'registrar', ferramenta: ferramenta }).catch(function () { /* sem conexão: não registra */ });
  }
  // O hub escondido que a calculadora usa para gerar o PDF (aria-hidden) não conta como acesso
  let escondido = false;
  try { escondido = !!(window.frameElement && window.frameElement.getAttribute('aria-hidden') === 'true'); } catch (e) { /* outro site */ }
  if (/^(entrada|hub|processos|distribuidor|calculadora|custos|acessos)$/.test(ferramenta) && location.protocol !== 'file:' && !escondido) {
    if (perfil.get()) registrarAcesso();
    else perfil.aoMudar(function (p) { if (p) registrarAcesso(); });
  }
})();
