// Monta a página dos roteiros (para o ElevenLabs) a partir dos mesmos arquivos que gravam os vídeos.
// Saída: saida/roteiros.html (página com botão de copiar) e saida/roteiros.txt (texto corrido, só o que falta gerar).
const fs = require('fs');
const path = require('path');
const { paraVoz, semMarcas, estimar } = require('./motor');

const pasta = path.join(__dirname, 'videos');
const so = process.argv[2] ? new RegExp(process.argv[2]) : /./;   // ex.: node gerar-roteiro.js '^0[1-5]-'
// a mesma fala em mais de um vídeo (os completos repetem as cenas dos curtos) é gravada uma vez só: o motor.js
// reaproveita o áudio. A conta olha todos os vídeos, mesmo os que ficam de fora da página.
const jaTem = {};
const todos = fs.readdirSync(pasta).filter(function (f) { return /^\d\d-.*\.js$/.test(f); }).sort().map(function (f) {
  const v = require(path.join(pasta, f));
  let total = 0;
  const cenas = v.cenas.map(function (c, i) {
    const d = estimar(c.fala), n = String(i + 1).padStart(2, '0'); total += d + (c.folga == null ? 0.5 : c.folga);
    const rep = jaTem[c.fala] || null;
    if (!rep) jaTem[c.fala] = v.id + '/' + n + '.mp3';
    return { n: n, v3: paraVoz(c.fala), v2: paraVoz(semMarcas(c.fala)), leg: semMarcas(c.fala), seg: Math.round(d), rep: rep };
  });
  return { arquivo: f, id: v.id, titulo: v.titulo, min: Math.max(1, Math.round(total / 60)), novas: cenas.filter(function (c) { return !c.rep; }).length, cenas: cenas };
});
const videos = todos.filter(function (v) { return so.test(v.arquivo); }).map(function (v) { delete v.arquivo; return v; });
const dados = JSON.stringify(videos).replace(/</g, '\\u003c');
const modelo = fs.readFileSync(path.join(__dirname, 'roteiros-modelo.html'), 'utf8');
fs.mkdirSync(path.join(__dirname, 'saida'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'saida', 'roteiros.html'), modelo.replace('/*DADOS*/[]', dados));
const txt = videos.map(function (v) {
  const novas = v.cenas.filter(function (c) { return !c.rep; });
  const cab = '==================================================\n' + v.titulo + '\nPasta: ' + v.id + ' · ' + novas.length + ' áudio(s) para gerar' +
    (novas.length < v.cenas.length ? ' (as outras ' + (v.cenas.length - novas.length) + ' cenas reaproveitam áudios já gravados)' : '') + '\n==================================================';
  return cab + '\n\n' + novas.map(function (c) { return '[' + c.n + '.mp3]\n' + c.v3; }).join('\n\n');
}).join('\n\n\n');
fs.writeFileSync(path.join(__dirname, 'saida', 'roteiros.txt'), txt + '\n');
console.log('roteiros:', videos.length, 'vídeos,', videos.reduce(function (s, v) { return s + v.cenas.length; }, 0), 'cenas,', videos.reduce(function (s, v) { return s + v.novas; }, 0), 'para gravar');
