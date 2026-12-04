// Monta a página dos roteiros (para o ElevenLabs) a partir dos mesmos arquivos que gravam os vídeos.
const fs = require('fs');
const path = require('path');
const { paraVoz, semMarcas, estimar } = require('./motor');

const pasta = path.join(__dirname, 'videos');
const so = process.argv[2] ? new RegExp(process.argv[2]) : /./;   // ex.: node gerar-roteiro.js '^0[1-5]-'
const videos = fs.readdirSync(pasta).filter(function (f) { return /^\d\d-.*\.js$/.test(f) && so.test(f); }).sort().map(function (f) {
  const v = require(path.join(pasta, f));
  let total = 0;
  const cenas = v.cenas.map(function (c, i) {
    const d = estimar(c.fala); total += d + (c.folga == null ? 0.5 : c.folga);
    return { n: String(i + 1).padStart(2, '0'), v3: paraVoz(c.fala), v2: paraVoz(semMarcas(c.fala)), leg: semMarcas(c.fala), seg: Math.round(d) };
  });
  return { id: v.id, titulo: v.titulo, min: Math.max(1, Math.round(total / 60)), cenas: cenas };
});
const dados = JSON.stringify(videos).replace(/</g, '\\u003c');
const modelo = fs.readFileSync(path.join(__dirname, 'roteiros-modelo.html'), 'utf8');
fs.mkdirSync(path.join(__dirname, 'saida'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'saida', 'roteiros.html'), modelo.replace('/*DADOS*/[]', dados));
console.log('roteiros:', videos.length, 'vídeos,', videos.reduce(function (s, v) { return s + v.cenas.length; }, 0), 'cenas');
