// Camada do tutorial, injetada só na página de cima: cursor, clique, destaque, legenda, zoom e vinhetas.
// Fica fora do <body> (filha do <html>), então o zoom (transform no body) não mexe nela.
(function () {
  if (window.top !== window || window.__tut) return;
  const css = `
  #tut-raiz{position:fixed;inset:0;pointer-events:none;z-index:2147483647;font-family:Poppins,system-ui,sans-serif}
  #tut-cursor{position:fixed;left:0;top:0;width:30px;height:30px;transform:translate(-3px,-2px);filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));transition:none}
  .tut-onda{position:fixed;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;border:3px solid #E8003D;background:rgba(232,0,61,.18);animation:tutOnda .7s ease-out forwards}
  @keyframes tutOnda{from{transform:scale(.6);opacity:1}to{transform:scale(3.6);opacity:0}}
  #tut-anel{position:fixed;border-radius:16px;box-shadow:0 0 0 4px #E8003D,0 0 0 9999px rgba(10,10,15,.42);opacity:0;transition:all .55s cubic-bezier(.22,.8,.24,1)}
  #tut-leg{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);max-width:74%;padding:12px 22px;border-radius:16px;background:rgba(12,12,16,.86);color:#fff;font-size:23px;line-height:1.38;font-weight:500;text-align:center;opacity:0;transition:opacity .25s}
  #tut-card{position:fixed;inset:0;display:flex;flex-direction:column;justify-content:center;padding:0 9%;background:radial-gradient(circle at 82% 18%,#ff2a5c 0,#E8003D 18%,rgba(232,0,61,.0) 46%),#0b0b10;color:#fff;opacity:0;transition:opacity .6s}
  #tut-card img{height:46px;width:auto;align-self:flex-start;margin-bottom:46px}
  #tut-card small{font-size:22px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#ff8aa6}
  #tut-card h1{font-size:76px;line-height:1.05;font-weight:800;margin:14px 0 18px;letter-spacing:-.02em}
  #tut-card p{font-size:28px;color:#d6d6de;max-width:900px;line-height:1.4;margin:0}
  #tut-card ol{margin:30px 0 0;padding:0;list-style:none;display:flex;gap:14px;flex-wrap:wrap}
  #tut-card li{font-size:21px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 18px}
  #tut-etq{position:fixed;left:28px;top:84px;padding:9px 16px;border-radius:12px;background:#E8003D;color:#fff;font-size:19px;font-weight:700;opacity:0;transform:translateY(-6px);transition:all .35s;box-shadow:0 8px 24px rgba(232,0,61,.35)}`;
  const raiz = document.createElement('div');
  raiz.id = 'tut-raiz';
  raiz.innerHTML = '<style>' + css + '</style><div id="tut-anel"></div><div id="tut-etq"></div><div id="tut-leg"></div><div id="tut-card"></div>' +
    '<svg id="tut-cursor" viewBox="0 0 24 24"><path d="M4 2.5l15 9.2-6.6 1.5 3.9 7.4-2.9 1.5-3.9-7.5L4.5 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const pronto = function () { document.documentElement.appendChild(raiz); };
  if (document.documentElement) pronto(); else document.addEventListener('DOMContentLoaded', pronto);
  const $ = function (id) { return raiz.querySelector('#' + id); };
  const ease = function (x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  let pos = { x: -40, y: -40 };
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
  const zoom = { s: 1, tx: 0, ty: 0 };
  function aplicarZoom() {
    const b = document.body;
    if (!b) return;
    b.style.transformOrigin = '0 0';
    b.style.transform = zoom.s === 1 && !zoom.tx && !zoom.ty ? '' : 'translate(' + zoom.tx + 'px,' + zoom.ty + 'px) scale(' + zoom.s + ')';
  }
  window.__tut = {
    cursor: function (x, y) { pos = { x: x, y: y }; $('tut-cursor').style.left = x + 'px'; $('tut-cursor').style.top = y + 'px'; },
    mover: function (x, y, ms) {
      const a = Object.assign({}, pos);
      // leve curva, como mão de gente
      const cx = (a.x + x) / 2 + (y - a.y) * .12, cy = (a.y + y) / 2 - (x - a.x) * .12;
      return animar(ms, function (k) {
        const u = 1 - k;
        window.__tut.cursor(u * u * a.x + 2 * u * k * cx + k * k * x, u * u * a.y + 2 * u * k * cy + k * k * y);
      });
    },
    onda: function () {
      const o = document.createElement('div');
      o.className = 'tut-onda'; o.style.left = pos.x + 'px'; o.style.top = pos.y + 'px';
      raiz.appendChild(o); setTimeout(function () { o.remove(); }, 800);
    },
    anel: function (r) {
      const a = $('tut-anel');
      if (!r) { a.style.opacity = 0; return; }
      const m = 8;
      Object.assign(a.style, { left: (r.x - m) + 'px', top: (r.y - m) + 'px', width: (r.w + 2 * m) + 'px', height: (r.h + 2 * m) + 'px', opacity: 1 });
    },
    etiqueta: function (txt) { const e = $('tut-etq'); if (!txt) { e.style.opacity = 0; return; } e.textContent = txt; e.style.opacity = 1; e.style.transform = 'none'; },
    legenda: function (txt) { const l = $('tut-leg'); if (!txt) { l.style.opacity = 0; return; } l.textContent = txt; l.style.opacity = 1; },
    card: function (html) { const c = $('tut-card'); $('tut-cursor').style.visibility = html === null ? 'visible' : 'hidden'; if (html === null) { c.style.opacity = 0; return; } c.innerHTML = html; c.style.opacity = 1; },
    // Zoom de câmera: leva o retângulo r (coordenadas da tela) para o centro, com escala s
    zoom: function (r, s, ms) {
      const W = innerWidth, H = innerHeight;
      const de = Object.assign({}, zoom);
      let para;
      if (!r || s === 1) para = { s: 1, tx: 0, ty: 0 };
      else {
        // ponto do body (sem zoom) que está no centro do retângulo
        const sy = scrollY, docH = Math.max(document.body.scrollHeight, H);
        const bx = (r.x + r.w / 2 - de.tx) / de.s, by = (r.y + r.h / 2 + sy - de.ty) / de.s;
        let tx = W / 2 - s * bx, ty = H / 2 + sy - s * by;
        tx = Math.min(0, Math.max(W - W * s, tx));   // não mostra fora da página
        ty = Math.min(sy, Math.max(sy + H - s * docH, ty));
        para = { s: s, tx: tx, ty: ty };
      }
      return animar(ms, function (k) {
        zoom.s = de.s + (para.s - de.s) * k; zoom.tx = de.tx + (para.tx - de.tx) * k; zoom.ty = de.ty + (para.ty - de.ty) * k;
        aplicarZoom();
      });
    },
    zoomAtual: function () { return Object.assign({}, zoom); }
  };
})();
