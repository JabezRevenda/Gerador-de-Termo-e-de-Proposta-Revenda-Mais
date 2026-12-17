// Grava um tutorial: abre o hub local, roda as cenas com cursor/zoom/legenda e monta o mp4.
// Uso: node motor.js <arquivo-do-video.js> [--so-roteiro]
// Tempo de cada cena = áudio em audio/<id>/NN.mp3 (ElevenLabs), se existir; senão, estimativa da fala.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const AQUI = __dirname;
const BASE = process.env.BASE || 'http://localhost:4173';
const W = 1536, H = 864, DSF = 1.25;   // quadros de 1920x1080

// Siglas: a voz lê do jeito certo; a legenda mostra normal
const VOZ = [[/\bCRM\b/g, 'cê-érre-ême'], [/\bSDRs\b/g, 'ésse-dê-érres'], [/\bSDR\b/g, 'ésse-dê-érre'], [/\bPDF\b/g, 'pê-dê-éfe'],
  [/\bIA\b\.?/g, 'I.A.'], [/\bCNPJ\b/g, 'cê-ene-pê-jota'], [/\bCPF\b/g, 'cê-pê-éfe'], [/\bID\b/g, 'ai-dí'], [/\bSPIN\b/g, 'Spin']];
const paraVoz = function (t) { return VOZ.reduce(function (s, r) { return s.replace(r[0], r[1]); }, t); };
const semMarcas = function (t) { return t.replace(/\[[^\]]+\]\s*/g, '').replace(/\s*\.\.\.\s*/g, '... ').replace(/\s+/g, ' ').trim(); };

/** Segundos de fala estimados (português, ritmo calmo de tutorial). */
function estimar(fala) {
  const t = semMarcas(fala);
  const palavras = t.split(/\s+/).filter(Boolean).length;
  const pausas = (t.match(/[.!?]/g) || []).length * 0.35 + (t.match(/[,;:]/g) || []).length * 0.12 + (t.match(/\.\.\./g) || []).length * 0.4;
  return palavras / 2.6 + pausas + 0.3;
}
function duracaoAudio(f) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
}
/** Áudio já gravado da mesma fala em outro vídeo (o vídeo completo reaproveita a narração dos vídeos curtos). */
let FALAS = null;
function audioIgual(fala) {
  if (!FALAS) {
    FALAS = {};
    const pasta = path.join(AQUI, 'videos');
    fs.readdirSync(pasta).filter(function (f) { return /^\d\d-.*\.js$/.test(f); }).sort().forEach(function (f) {
      let v; try { v = require(path.join(pasta, f)); } catch (e) { return; }
      (v.cenas || []).forEach(function (c, i) {
        const a = path.join(AQUI, 'audio', v.id, String(i + 1).padStart(2, '0') + '.mp3');
        if (!FALAS[c.fala] && fs.existsSync(a)) FALAS[c.fala] = a;
      });
    });
  }
  return FALAS[fala] || null;
}
/** Palavras da legenda com o segundo em que cada uma é falada. */
function palavrasDa(c) {
  const json = c.audio && c.audio.replace(/\.mp3$/, '.json');
  if (json && fs.existsSync(json)) return JSON.parse(fs.readFileSync(json, 'utf8'));
  const ps = semMarcas(c.fala).split(/\s+/).filter(Boolean);
  const total = ps.reduce(function (s, p) { return s + p.length + 1; }, 0);
  let acc = 0;
  return ps.map(function (p) { const t = 0.15 + (c.dur - 0.4) * acc / total; acc += p.length + 1; return { p: p, t: t }; });
}
async function gravar(spec) {
  const pasta = path.join(AQUI, 'saida', spec.id);
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.mkdirSync(path.join(pasta, 'quadros'), { recursive: true });
  const audioDir = path.join(AQUI, 'audio', spec.id);

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', acceptDownloads: true });
  await ctx.addInitScript({ path: path.join(AQUI, 'camada.js') });
  // o Chrome da gravação nega notificações: mostra os botões de aviso como quem ainda não ligou (não como bloqueado)
  await ctx.addInitScript(function () { try { if (window.Notification) Object.defineProperty(Notification, 'permission', { get: function () { return 'default'; } }); } catch (e) {} });
  // Bibliotecas de PDF do Hub (cdnjs): usa a cópia de libs/, se houver, para gravar sem depender da rede
  await ctx.route('https://cdnjs.cloudflare.com/**', function (route) {
    const local = path.join(AQUI, 'libs', path.basename(new URL(route.request().url()).pathname));
    if (fs.existsSync(local)) return route.fulfill({ path: local, contentType: 'text/javascript; charset=utf-8' });
    return route.continue();
  });
  await ctx.addInitScript(function (perfil) {
    try {
      localStorage.setItem('rm_perfil', JSON.stringify(perfil));
      localStorage.setItem('rm-distribuidor-leads:sync', '1');
      if (!localStorage.getItem('rm_tema')) localStorage.setItem('rm_tema', 'claro');
    } catch (e) { /* ignora */ }
  }, spec.perfil || { nome: 'Ana Souza', email: 'ana.souza@revendamais.com.br', fone: '(41) 99999-1234' });
  // Entra como a pessoa do vídeo (usuária do servidor local): o cookie da sessão fica no contexto do navegador
  const login = { email: process.env.TUTORIAL_EMAIL || 'ana.souza@revendamais.com.br', senha: process.env.TUTORIAL_SENHA || 'Revenda2026' };
  const entrou = await ctx.request.post(BASE + '/api/sessao', { data: Object.assign({ acao: 'entrar' }, login) });
  if (!entrou.ok()) throw new Error('Não consegui entrar como ' + login.email + ' (' + entrou.status() + '). O hub local está no ar (npm run dev)?');
  const { usuario } = await entrou.json();
  await ctx.addInitScript(function (u) { try { localStorage.setItem('rm_usuario', JSON.stringify(u)); } catch (e) { /* ignora */ } }, usuario);
  if (spec.preparar) await spec.preparar(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', function (e) { console.error('[página]', e.message); });
  page.setDefaultTimeout(8000);

  // Captura: screencast do Chrome, quadro a quadro com o horário
  const cdp = await ctx.newCDPSession(page);
  const quadros = [];
  cdp.on('Page.screencastFrame', async function (f) {
    const n = quadros.length;
    const arq = path.join(pasta, 'quadros', String(n).padStart(6, '0') + '.jpg');
    fs.writeFileSync(arq, Buffer.from(f.data, 'base64'));
    quadros.push({ arq: arq, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(function () {});
  });

  // ---- ferramentas das cenas ----
  let frame = null;   // null = página de cima; senão o iframe da ferramenta (entrada)
  let cursor = { x: W * 0.62, y: H * 0.7 };
  const ev = function (fn, arg) { return page.evaluate(fn, arg); };
  const alvo = function (sel) { return (frame || page).locator(sel).first(); };
  const caixa = async function (sel) {
    const b = await alvo(sel).boundingBox();
    if (!b) throw new Error('Não achei na tela: ' + sel);
    return { x: b.x, y: b.y, w: b.width, h: b.height };
  };
  const t = {
    page: page,
    esperar: function (ms) { return page.waitForTimeout(ms); },
    ir: async function (url) {
      await page.goto(BASE + url); frame = null;
      await page.waitForLoadState('networkidle').catch(function () {});
      await page.waitForTimeout(700);
      await ev(function (c) { window.__tut.cursor(c.x, c.y); }, cursor);
    },
    dentro: async function (src) {
      if (!src) { frame = null; return; }
      for (let i = 0; i < 40; i++) {
        frame = page.frames().find(function (f) { return f.url().indexOf(src) >= 0; });
        if (frame) break;
        await page.waitForTimeout(150);
      }
      await frame.waitForLoadState('networkidle').catch(function () {});
      await page.waitForTimeout(600);
    },
    rolar: async function (sel, onde, ms) {
      await alvo(sel).evaluate(function (el, o) {
        const win = el.ownerDocument.defaultView;
        const r = el.getBoundingClientRect();
        const destino = Math.max(0, win.scrollY + r.top - (o.onde === 'topo' ? 90 : (win.innerHeight - r.height) / 2));
        const de = win.scrollY, t0 = performance.now();
        return new Promise(function (ok) {
          (function q(agora) {
            const k = Math.min(1, (agora - t0) / o.ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
            win.scrollTo(0, de + (destino - de) * e);
            if (k < 1) win.requestAnimationFrame(q); else ok();
          })(t0);
        });
      }, { onde: onde || 'meio', ms: ms || 1100 });
      await page.waitForTimeout(250);
    },
    topo: async function (ms) {
      await (frame || page).evaluate(function (ms) {
        const de = scrollY, t0 = performance.now();
        return new Promise(function (ok) {
          (function q(agora) { const k = Math.min(1, (agora - t0) / ms); scrollTo(0, de * (1 - (k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2))); if (k < 1) requestAnimationFrame(q); else ok(); })(t0);
        });
      }, ms || 900);
    },
    mover: async function (sel, ms) {
      const b = await caixa(sel);
      cursor = { x: b.x + Math.min(b.w / 2, 60 + b.w * 0.25), y: b.y + b.h / 2 };
      await ev(function (a) { return window.__tut.mover(a.x, a.y, a.ms); }, { x: cursor.x, y: cursor.y, ms: ms || 900 });
    },
    clicar: async function (sel, op) {
      await t.mover(sel, op && op.ms);
      await page.waitForTimeout(160);
      await ev(function () { window.__tut.onda(); });
      await alvo(sel).click({ force: !!(op && op.forcar) });
      await page.waitForTimeout((op && op.depois) || 600);
    },
    digitar: async function (sel, texto, op) {
      await t.clicar(sel, { depois: 200 });
      await alvo(sel).fill('');
      await alvo(sel).pressSequentially(texto, { delay: (op && op.delay) || 55 });
      await page.waitForTimeout(350);
    },
    escolher: async function (sel, valor) {
      await t.clicar(sel, { depois: 250 });
      await alvo(sel).selectOption(valor);
      await alvo(sel).evaluate(function (el) { el.blur(); });
      await page.waitForTimeout(450);
    },
    preencher: async function (sel, valor) {   // sem animação de digitação (campos longos)
      await alvo(sel).fill(valor);
      await alvo(sel).dispatchEvent('input');
      await alvo(sel).dispatchEvent('change');
    },
    destacar: async function (sel, op) {
      const b = await caixa(sel);
      await ev(function (r) { window.__tut.anel(r); }, b);
      if (op && op.etiqueta) await ev(function (x) { window.__tut.etiqueta(x); }, op.etiqueta);
      await page.waitForTimeout((op && op.ms) || 1600);
      if (!op || !op.manter) { await ev(function () { window.__tut.anel(null); window.__tut.etiqueta(null); }); await page.waitForTimeout(400); }
    },
    soltar: async function () { await ev(function () { window.__tut.anel(null); window.__tut.etiqueta(null); }); await page.waitForTimeout(350); },
    zoom: async function (sel, s, ms) {
      const b = await caixa(sel);
      await ev(function (a) { return window.__tut.zoom(a.b, a.s, a.ms); }, { b: b, s: s || 1.6, ms: ms || 1100 });
      await page.waitForTimeout(200);
    },
    afastar: async function (ms) { await ev(function (ms) { return window.__tut.zoom(null, 1, ms); }, ms || 1000); await page.waitForTimeout(200); },
    arrastar: async function (de, para) {
      await t.mover(de, 700);
      await ev(function () { window.__tut.onda(); });
      const b = await caixa(para);
      cursor = { x: b.x + b.w / 2, y: b.y + Math.min(b.h / 2, 120) };
      await ev(function (a) { return window.__tut.mover(a.x, a.y, 1100); }, cursor);
      await alvo(de).dragTo(alvo(para));
      await ev(function () { window.__tut.onda(); });
      await page.waitForTimeout(700);
    },
    js: function (fn, arg) { return (frame || page).evaluate(fn, arg); },
    card: function (html) { return ev(function (h) { window.__tut.card(h); }, html); }
  };

  // ---- roteiro: tempo de cada cena ----
  const cenas = spec.cenas.map(function (c, i) {
    const nn = String(i + 1).padStart(2, '0');
    let arqAudio = path.join(audioDir, nn + '.mp3');
    if (!fs.existsSync(arqAudio)) arqAudio = audioIgual(c.fala) || arqAudio;
    const temAudio = fs.existsSync(arqAudio);
    return Object.assign({}, c, { nn: nn, audio: temAudio ? arqAudio : null, dur: temAudio ? duracaoAudio(arqAudio) : estimar(c.fala) });
  });

  if (spec.inicio) await t.ir(spec.inicio);
  // na entrada, deixa as ferramentas do vídeo carregadas antes de gravar (sem tela cinza ao entrar)
  if (spec.inicio === '/') {
    for (const app of spec.aquecer || ['hub']) {
      await page.evaluate(function (a) { location.hash = '#' + a; }, app);
      await t.dentro('/' + app);
      await page.waitForTimeout(1200);
    }
    await page.evaluate(function () { location.hash = ''; });
    await t.dentro(null);
    await page.waitForTimeout(800);
  }
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: W * DSF, maxHeight: H * DSF, everyNthFrame: 1 });
  await page.waitForTimeout(300);
  const marcas = [];
  for (const c of cenas) {
    const ini = Date.now() / 1000;
    marcas.push({ nn: c.nn, ini: ini, audio: c.audio, dur: c.dur, fala: c.fala });
    console.log('cena', c.nn, c.dur.toFixed(1) + 's', semMarcas(c.fala).slice(0, 60));
    // legenda palavra por palavra: tempos da narração (audio/<id>/NN.json) ou estimados pelo texto
    await ev(function (p) { window.__tut && window.__tut.legendaPlano(p); }, palavrasDa(c)).catch(function () {});
    const fim = c.dur + (c.folga == null ? 0.5 : c.folga);
    if (c.acao) await c.acao(t).catch(function (e) { console.error('  ! cena ' + c.nn + ':', e.message); });
    const resta = fim - (Date.now() / 1000 - ini);
    if (resta > 0) await page.waitForTimeout(resta * 1000);
    await ev(function () { window.__tut && window.__tut.legenda(null); }).catch(function () {});
  }
  await page.waitForTimeout(400);
  const fimTudo = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await page.waitForTimeout(300);
  await browser.close();

  // ---- montagem: quadros com o tempo real de cada um → 30 fps ----
  // Cada quadro entra na sua posição absoluta (horário - início). Quadro que chega com horário
  // anterior ao do último fica de fora: se virasse 1 ms, empurrava o resto do vídeo e o áudio desencontrava.
  const t0 = quadros[0].t;
  const total = fimTudo - t0;
  let ant = 0;
  const pos = quadros.map(function (q) { ant = Math.max(ant, Math.round((q.t - t0) * 10000) / 10000); return ant; });
  const fimPos = Math.max(Math.round(total * 10000) / 10000, pos[pos.length - 1] + 0.001);
  const linhas = [];
  let usado = null;
  quadros.forEach(function (q, i) {
    const d = (i + 1 < quadros.length ? pos[i + 1] : fimPos) - pos[i];
    if (d < 0.00005) return;
    linhas.push("file '" + q.arq + "'\nduration " + d.toFixed(4));
    usado = q.arq;
  });
  const lista = linhas.join('\n') + "\nfile '" + usado + "'\n";
  fs.writeFileSync(path.join(pasta, 'lista.txt'), lista);
  // áudio: cada cena no seu início
  const comAudio = marcas.filter(function (m) { return m.audio; });
  const args = ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(pasta, 'lista.txt')];
  comAudio.forEach(function (m) { args.push('-i', m.audio); });
  let filtro = '[0:v]fps=30,scale=1920:1080:flags=lanczos,format=yuv420p[v]';
  if (comAudio.length) {
    filtro += ';' + comAudio.map(function (m, i) { return '[' + (i + 1) + ':a]adelay=' + Math.round((m.ini - t0) * 1000) + ':all=1[a' + i + ']'; }).join(';') +
      ';' + comAudio.map(function (m, i) { return '[a' + i + ']'; }).join('') + 'amix=inputs=' + comAudio.length + ':normalize=0,apad[a]';
  } else {
    args.push('-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo');
    filtro += ';[1:a]anull[a]';
  }
  const saida = path.join(AQUI, 'saida', spec.id + '.mp4');
  args.push('-filter_complex', filtro, '-map', '[v]', '-map', '[a]', '-t', total.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20',
    '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', saida);
  execFileSync('ffmpeg', ['-loglevel', 'error'].concat(args), { stdio: ['ignore', 'ignore', 'inherit'] });
  // legenda .srt
  const srt = marcas.map(function (m, i) {
    const a = m.ini - t0, b = a + m.dur;
    const f = function (s) { const d = new Date(Math.max(0, s) * 1000); return d.toISOString().substr(11, 12).replace('.', ','); };
    return (i + 1) + '\n' + f(a) + ' --> ' + f(b) + '\n' + semMarcas(m.fala) + '\n';
  }).join('\n');
  fs.writeFileSync(path.join(AQUI, 'saida', spec.id + '.srt'), srt);
  fs.rmSync(path.join(pasta, 'quadros'), { recursive: true, force: true });
  console.log('pronto:', saida, total.toFixed(1) + 's', quadros.length, 'quadros');
}

module.exports = { gravar, paraVoz, semMarcas, estimar };
if (require.main === module) gravar(require(path.resolve(process.argv[2]))).catch(function (e) { console.error(e); process.exit(1); });
