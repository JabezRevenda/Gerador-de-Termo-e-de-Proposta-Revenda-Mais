// Camada do tutorial, injetada só na página de cima. Visual de gravação de tela "de estúdio":
// a tela vira uma janela arredondada sobre um fundo em degradê; a câmera dá zoom e acompanha o cursor;
// cursor grande; legenda palavra por palavra. Fica fora do <body> (filha do <html>), então a câmera
// (transform no body) não mexe nela.
(function () {
  if (window.top !== window || window.__tut) return;
  const REPOUSO = 0.88;   // tamanho da janela quando a câmera está aberta
  const css = `
  #tut-raiz{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:'Inter Tight',Inter,Poppins,system-ui,sans-serif}
  #tut-fundo{position:fixed;inset:0;background:
    radial-gradient(60% 70% at 12% 8%,rgba(232,0,61,.55) 0,rgba(232,0,61,0) 60%),
    radial-gradient(55% 65% at 92% 96%,rgba(98,54,255,.42) 0,rgba(98,54,255,0) 62%),
    radial-gradient(40% 50% at 80% 10%,rgba(255,120,80,.18) 0,rgba(255,120,80,0) 70%),
    linear-gradient(140deg,#17111f 0%,#0c0b14 55%,#120d22 100%)}
  #tut-sombra{position:fixed;border-radius:18px;box-shadow:0 34px 90px rgba(0,0,0,.55),0 8px 24px rgba(0,0,0,.35),0 0 0 1px rgba(255,255,255,.08)}
  #tut-cursor{position:fixed;left:0;top:0;width:30px;height:30px;transform-origin:3px 2px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))}
  .tut-onda{position:fixed;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:3px solid rgba(232,0,61,.9);background:rgba(232,0,61,.16);animation:tutOnda .65s cubic-bezier(.2,.7,.3,1) forwards}
  @keyframes tutOnda{from{transform:scale(.5);opacity:1}to{transform:scale(3.4);opacity:0}}
  #tut-anel{position:fixed;border-radius:16px;box-shadow:0 0 0 3px #E8003D,0 0 0 9999px rgba(10,10,15,.38);opacity:0;transition:all .55s cubic-bezier(.22,.8,.24,1)}
  #tut-leg{position:fixed;left:50%;bottom:40px;transform:translateX(-50%) translateY(8px);max-width:70%;padding:10px 20px 11px;border-radius:14px;background:rgba(8,8,10,.92);color:#fff;font-size:27px;line-height:1.3;font-weight:600;letter-spacing:-.005em;text-align:center;white-space:nowrap;opacity:0;transition:opacity .18s,transform .18s;box-shadow:0 10px 30px rgba(0,0,0,.35)}
  #tut-leg.on{opacity:1;transform:translateX(-50%)}
  #tut-card{position:fixed;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 9%;background:radial-gradient(circle at 82% 18%,#ff2a5c 0,#E8003D 18%,rgba(232,0,61,.0) 46%),#0b0b10;color:#fff;opacity:0;transition:opacity .6s}
  #tut-card img{height:46px;width:auto;align-self:flex-start;margin-bottom:46px}
  #tut-card small{font-size:22px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#ff8aa6}
  #tut-card h1{font-size:76px;line-height:1.05;font-weight:800;margin:14px 0 18px;letter-spacing:-.02em}
  #tut-card p{font-size:28px;color:#d6d6de;max-width:900px;line-height:1.4;margin:0}
  #tut-card ol{margin:30px 0 0;padding:0;list-style:none;display:flex;gap:14px;flex-wrap:wrap}
  #tut-card li{font-size:21px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 18px}
  #tut-etq{position:fixed;left:50%;top:26px;padding:9px 18px;border-radius:999px;background:#E8003D;color:#fff;font-size:20px;font-weight:700;opacity:0;transform:translate(-50%,-8px);transition:all .35s;box-shadow:0 8px 24px rgba(232,0,61,.35)}`;
  const raiz = document.createElement('div');
  raiz.id = 'tut-raiz';
  raiz.innerHTML = '<style>' + css + '</style><div id="tut-fundo"><div id="tut-sombra"></div></div><div id="tut-anel"></div><div id="tut-etq"></div><div id="tut-leg"></div><div id="tut-card"></div>' +
    '<svg id="tut-cursor" viewBox="0 0 24 24"><path d="M4 2.5l15 9.2-6.6 1.5 3.9 7.4-2.9 1.5-3.9-7.5L4.5 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const $ = function (id) { return raiz.querySelector('#' + id); };
  const ease = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const animar = function (ms, passo) {
    return new Promise(function (ok) {
      const t0 = performance.now();
      (function q(agora) {
        const k = Math.min(1, (agora - t0) / ms);
        passo(ease(k));
        if (k < 1) requestAnimationFrame(q); else ok();
      })(t0);
    });
  };

  // ---- câmera: um ponto v da tela "virtual" (a página sem câmera) aparece em o + c·v ----
  const W = function () { return innerWidth; }, H = function () { return innerHeight; };
  const repouso = function (c) { c = c || REPOUSO; return { c: c, ox: W() * (1 - c) / 2, oy: H() * (1 - c) / 2 }; };
  let cam = repouso();
  let cur = { x: -40, y: -40 };   // cursor em coordenadas virtuais
  let apertado = 1;
  const naTela = function (v) { return { x: cam.ox + cam.c * v.x, y: cam.oy + cam.c * v.y }; };
  const virtual = function (x, y) { return { x: (x - cam.ox) / cam.c, y: (y - cam.oy) / cam.c }; };
  function desenhar() {
    const b = document.body;
    if (b) {
      b.style.transformOrigin = '0 0';
      b.style.transform = 'translate(' + cam.ox + 'px,' + (cam.oy + scrollY * (1 - cam.c)) + 'px) scale(' + cam.c + ')';
    }
    const w = W() * cam.c, h = H() * cam.c, r = Math.max(6, 18 * Math.min(1, cam.c));
    const fundo = $('tut-fundo');
    // fundo com um buraco arredondado no lugar da janela (some quando a janela passa da tela)
    if (cam.ox <= 0.5 && cam.oy <= 0.5 && cam.ox + w >= W() - 0.5 && cam.oy + h >= H() - 0.5) fundo.style.visibility = 'hidden';
    else {
      fundo.style.visibility = 'visible';
      const x = cam.ox, y = cam.oy;
      fundo.style.clipPath = 'path(evenodd,"M-10 -10H' + (W() + 10) + 'V' + (H() + 10) + 'H-10Z M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w) + ' ' + (y + r) +
        'V' + (y + h - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + w - r) + ' ' + (y + h) + 'H' + (x + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + h - r) + 'V' + (y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x + r) + ' ' + y + 'Z")';
      Object.assign($('tut-sombra').style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', borderRadius: r + 'px' });
    }
    const p = naTela(cur), el = $('tut-cursor');
    const tam = 30 * Math.max(1, Math.min(1.9, cam.c * 1.05));
    el.style.width = el.style.height = tam + 'px';
    el.style.transform = 'translate(' + (p.x - tam * 0.1) + 'px,' + (p.y - tam * 0.07) + 'px) scale(' + apertado + ')';
  }
  const pronto = function () { document.documentElement.appendChild(raiz); desenhar(); };
  if (document.documentElement) pronto(); else document.addEventListener('DOMContentLoaded', pronto);
  document.addEventListener('DOMContentLoaded', desenhar);
  addEventListener('scroll', desenhar, { passive: true });

  // limita a câmera para a janela cobrir a tela inteira quando c ≥ 1
  function limitar(c, ox, oy) {
    if (c < 1) return repouso(c);
    return { c: c, ox: Math.min(0, Math.max(W() - W() * c, ox)), oy: Math.min(0, Math.max(H() - H() * c, oy)) };
  }
  function irCamera(para, ms, extra) {
    const de = Object.assign({}, cam);
    return animar(ms, function (k) {
      cam = { c: de.c + (para.c - de.c) * k, ox: de.ox + (para.ox - de.ox) * k, oy: de.oy + (para.oy - de.oy) * k };
      if (extra) extra(k);
      desenhar();
    });
  }
  // com zoom, se o ponto (virtual) ficaria fora da área confortável, desliza a câmera até ele
  function seguir(v) {
    if (cam.c < 1.02) return null;
    const p = naTela(v), mx = W() * 0.16, mt = H() * 0.16, mb = H() * 0.24;
    let dx = 0, dy = 0;
    if (p.x < mx) dx = mx - p.x + W() * 0.08; else if (p.x > W() - mx) dx = W() - mx - p.x - W() * 0.08;
    if (p.y < mt) dy = mt - p.y + H() * 0.06; else if (p.y > H() - mb) dy = H() - mb - p.y - H() * 0.06;
    if (!dx && !dy) return null;
    return limitar(cam.c, cam.ox + dx, cam.oy + dy);
  }

  let legTimer = [];
  window.__tut = {
    cursor: function (x, y) { cur = virtual(x, y); desenhar(); },
    mover: function (x, y, ms) {
      const a = Object.assign({}, cur), b = virtual(x, y);
      const cx = (a.x + b.x) / 2 + (b.y - a.y) * .12, cy = (a.y + b.y) / 2 - (b.x - a.x) * .12;   // curva de mão
      const passo = function (k) { const u = 1 - k; cur = { x: u * u * a.x + 2 * u * k * cx + k * k * b.x, y: u * u * a.y + 2 * u * k * cy + k * k * b.y }; };
      const para = seguir(b);
      if (para) return irCamera(para, Math.max(ms, 900), passo);
      return animar(ms, function (k) { passo(k); desenhar(); });
    },
    onda: function () {
      const p = naTela(cur), o = document.createElement('div');
      o.className = 'tut-onda'; o.style.left = p.x + 'px'; o.style.top = p.y + 'px';
      raiz.appendChild(o); setTimeout(function () { o.remove(); }, 800);
      animar(110, function (k) { apertado = 1 - 0.18 * k; desenhar(); }).then(function () { return animar(160, function (k) { apertado = 0.82 + 0.18 * k; desenhar(); }); });
    },
    anel: function (r) {
      const a = $('tut-anel');
      if (!r) { a.style.opacity = 0; return; }
      const m = 8;
      Object.assign(a.style, { left: (r.x - m) + 'px', top: (r.y - m) + 'px', width: (r.w + 2 * m) + 'px', height: (r.h + 2 * m) + 'px', opacity: 1 });
    },
    etiqueta: function (txt) { const e = $('tut-etq'); if (!txt) { e.style.opacity = 0; e.style.transform = 'translate(-50%,-8px)'; return; } e.textContent = txt; e.style.opacity = 1; e.style.transform = 'translate(-50%,0)'; },
    legenda: function (txt) {
      const l = $('tut-leg');
      if (!txt) { legTimer.forEach(clearTimeout); legTimer = []; l.classList.remove('on'); return; }
      l.textContent = txt; l.classList.add('on');
    },
    // legenda palavra por palavra: [{p, t}] com t em segundos a partir de agora
    legendaPlano: function (pal) {
      window.__tut.legenda(null);
      const l = $('tut-leg');
      const blocos = [];
      let b = [];
      pal.forEach(function (w, i) {
        b.push(w);
        const chars = b.reduce(function (s, x) { return s + x.p.length + 1; }, 0);
        const prox = pal[i + 1];
        if (!prox || /[.!?:]$/.test(w.p) || (/[,;…]$|\.\.\.$/.test(w.p) && b.length >= 3) || chars + (prox ? prox.p.length : 0) > 40) { blocos.push(b); b = []; }
      });
      blocos.forEach(function (bl, i) {
        bl.forEach(function (w, j) {
          legTimer.push(setTimeout(function () {
            l.textContent = bl.slice(0, j + 1).map(function (x) { return x.p; }).join(' ');
            l.classList.add('on');
          }, w.t * 1000));
        });
        const ult = bl[bl.length - 1];
        const prox = blocos[i + 1];
        const fim = prox ? Math.min(prox[0].t, ult.t + 2.2) : ult.t + 1.4;
        if (!prox || prox[0].t - ult.t > 2.2) legTimer.push(setTimeout(function () { l.classList.remove('on'); }, fim * 1000));
      });
    },
    card: function (html) {
      const c = $('tut-card');
      $('tut-cursor').style.visibility = html === null ? 'visible' : 'hidden';
      if (html === null) {
        c.style.opacity = 0;
        cam = repouso(0.72); desenhar();
        return irCamera(repouso(), 1300);
      }
      c.innerHTML = html; c.style.opacity = 1;
    },
    // zoom de câmera: leva o retângulo r (coordenadas da tela) para o centro, com escala s (1 = tela cheia)
    zoom: function (r, s, ms) {
      let para;
      if (!r || s <= 1) para = repouso();
      else {
        const v = virtual(r.x + r.w / 2, r.y + r.h / 2);
        para = limitar(s, W() / 2 - s * v.x, H() / 2 - s * v.y);
      }
      return irCamera(para, ms);
    },
    zoomAtual: function () { return Object.assign({}, cam); }
  };
})();
