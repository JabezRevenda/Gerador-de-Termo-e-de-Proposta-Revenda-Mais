// Divide a narração inteira de um vídeo (um MP3, um parágrafo por cena) em audio/<id>/NN.mp3,
// com o tempo de cada palavra da legenda em audio/<id>/NN.json.
// Uso: node dividir.js <narração.mp3> <videos/0X-....js> <palavras.json> [início em s] [--ver]
// palavras.json: transcrição com o tempo de cada palavra ({words:[{text,start,end}]}, como a do
// ElevenLabs Scribe). "início" é onde a narração começa nesse arquivo, quando ele tem vários vídeos.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { semMarcas } = require('./motor');

const args = process.argv.slice(2);
const ver = args.indexOf('--ver') >= 0;
const [mp3, arqVideo, arqPalavras, ini] = args.filter(function (a) { return a !== '--ver'; });
const spec = require(path.resolve(arqVideo));
const desloc = Number(ini || 0);
const durMp3 = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString());
const todas = (JSON.parse(fs.readFileSync(arqPalavras, 'utf8')).words || []).filter(function (w) { return w.type !== 'spacing'; });
const trans = todas.filter(function (w) { return w.start >= desloc - 0.05 && w.start < desloc + durMp3; })
  .map(function (w) { return { s: w.start - desloc, e: w.end - desloc, n: norm(w.text) }; });

function norm(x) { return x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

// palavras do roteiro (como aparecem na legenda), com a cena de cada uma
const rot = [];
spec.cenas.forEach(function (c, i) {
  semMarcas(c.fala).split(/\s+/).filter(Boolean).forEach(function (p) { rot.push({ p: p, n: norm(p), cena: i }); });
});

// alinhamento (maior subsequência comum) entre roteiro e transcrição
const A = rot.length, B = trans.length;
const L = [];
for (let i = 0; i <= A; i++) L.push(new Uint16Array(B + 1));
for (let i = A - 1; i >= 0; i--) for (let j = B - 1; j >= 0; j--)
  L[i][j] = rot[i].n && rot[i].n === trans[j].n ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
for (let i = 0, j = 0; i < A && j < B;) {
  if (rot[i].n && rot[i].n === trans[j].n) { rot[i].j = j; trans[j].cena = rot[i].cena; i++; j++; }
  else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
}
const casadas = rot.filter(function (r) { return r.j != null; }).length;
console.log(spec.id + ': ' + casadas + '/' + A + ' palavras do roteiro achadas na narração');

// palavra da transcrição sem par: fica com a cena vizinha, cortando no maior silêncio do trecho
for (let j = 0; j < B;) {
  if (trans[j].cena != null) { j++; continue; }
  let k = j; while (k < B && trans[k].cena == null) k++;
  const antes = j > 0 ? trans[j - 1].cena : trans[k].cena, depois = k < B ? trans[k].cena : antes;
  let corte = j, maior = -1;
  for (let x = j; x <= k; x++) {
    const gap = (x < B ? trans[x].s : 1e9) - (x > 0 ? trans[x - 1].e : -1e9);
    if (antes !== depois && gap > maior && x > 0 && x < B) { maior = gap; corte = x; }
  }
  for (let x = j; x < k; x++) trans[x].cena = antes === depois || x < corte ? antes : depois;
  j = k;
}

// limites de cada cena: no meio do silêncio entre a última palavra de uma e a primeira da outra
const N = spec.cenas.length;
const cenas = [];
for (let i = 0; i < N; i++) {
  const ws = trans.filter(function (w) { return w.cena === i; });
  if (!ws.length) throw new Error('Cena ' + (i + 1) + ' sem fala na narração');
  cenas.push({ a: ws[0].s, b: ws[ws.length - 1].e });
}
cenas.forEach(function (c, i) {
  const antes = i ? (cenas[i - 1].b + c.a) / 2 : 0, depois = i < N - 1 ? (c.b + cenas[i + 1].a) / 2 : durMp3;
  c.ini = Math.max(antes, c.a - 0.12); c.fim = Math.min(depois, c.b + 0.25);
});

// tempo de cada palavra da legenda: o da palavra casada; as outras, interpoladas entre as vizinhas
const tempos = rot.map(function (r) { return r.j != null ? trans[r.j].s : null; });
for (let i = 0; i < A; i++) {
  if (tempos[i] != null) continue;
  let a = i - 1; while (a >= 0 && rot[a].cena === rot[i].cena && tempos[a] == null) a--;
  let b = i + 1; while (b < A && tempos[b] == null) b++;
  const ta = a >= 0 && rot[a].cena === rot[i].cena ? tempos[a] : cenas[rot[i].cena].a;
  const tb = b < A && rot[b].cena === rot[i].cena ? tempos[b] : cenas[rot[i].cena].b;
  const pa = a >= 0 && rot[a].cena === rot[i].cena ? a : i - 1, pb = b < A && rot[b].cena === rot[i].cena ? b : i + 1;
  tempos[i] = ta + (tb - ta) * (i - pa) / (pb - pa);
}

cenas.forEach(function (c, i) {
  console.log(String(i + 1).padStart(2, '0'), c.ini.toFixed(2).padStart(7), '→', c.fim.toFixed(2).padStart(7), ' ', semMarcas(spec.cenas[i].fala).slice(0, 60));
});
if (ver) process.exit(0);

const dir = path.join(__dirname, 'audio', spec.id);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
cenas.forEach(function (c, i) {
  const nn = String(i + 1).padStart(2, '0');
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', c.ini.toFixed(3), '-to', c.fim.toFixed(3), '-i', mp3,
    '-af', 'afade=t=in:d=0.03,areverse,afade=t=in:d=0.08,areverse', '-c:a', 'libmp3lame', '-b:a', '192k', path.join(dir, nn + '.mp3')]);
  const pal = rot.map(function (r, k) { return { p: r.p, t: Math.max(0, tempos[k] - c.ini), cena: r.cena }; })
    .filter(function (r) { return r.cena === i; }).map(function (r) { return { p: r.p, t: Number(r.t.toFixed(3)) }; });
  fs.writeFileSync(path.join(dir, nn + '.json'), JSON.stringify(pal));
});
console.log('pronto:', dir);
