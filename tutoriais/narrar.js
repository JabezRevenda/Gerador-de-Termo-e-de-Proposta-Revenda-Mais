// Gera a narração de cada cena no ElevenLabs e salva em audio/<vídeo>/NN.mp3 (o motor.js usa esses arquivos).
// Uso: node narrar.js <voice_id> [filtro dos vídeos] [modelo]
//   node narrar.js 21m00Tcm4TlvDq8ikWAM '^0[1-5]-'             (Eleven v3, com as tags de tom)
//   node narrar.js 21m00Tcm4TlvDq8ikWAM '^01-' eleven_multilingual_v2
// A chave vai na variável ELEVENLABS_API_KEY. Nas sessões na nuvem, salve a chave no formulário seguro
// do ambiente (host api.elevenlabs.io, cabeçalho xi-api-key): o proxy coloca a chave sozinho.
// Cena que já tem áudio é pulada; para refazer uma, apague o arquivo dela.
const fs = require('fs');
const path = require('path');
const { paraVoz, semMarcas } = require('./motor');

const [voz, filtro, modelo] = process.argv.slice(2);
if (!voz) { console.error('Informe o voice_id: node narrar.js <voice_id> [filtro] [modelo]'); process.exit(1); }
const MODELO = modelo || 'eleven_v3';
const so = filtro ? new RegExp(filtro) : /./;
const pasta = path.join(__dirname, 'videos');

async function falar(texto, arquivo) {
  const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voz) + '?output_format=mp3_44100_128', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'xi-api-key': process.env.ELEVENLABS_API_KEY || 'chave-no-proxy' },
    body: JSON.stringify({ text: texto, model_id: MODELO })
  });
  if (!r.ok) throw new Error('ElevenLabs ' + r.status + ': ' + (await r.text()).slice(0, 300));
  fs.writeFileSync(arquivo, Buffer.from(await r.arrayBuffer()));
}

(async function () {
  const videos = fs.readdirSync(pasta).filter(function (f) { return /^\d\d-.*\.js$/.test(f) && so.test(f); }).sort();
  // a mesma fala em outro vídeo (os completos repetem as cenas dos curtos) não é gerada de novo: o motor.js reaproveita o áudio
  const gerada = {};
  fs.readdirSync(pasta).filter(function (f) { return /^\d\d-.*\.js$/.test(f); }).sort().forEach(function (f) {
    const v = require(path.join(pasta, f));
    v.cenas.forEach(function (c, i) { const a = path.join(__dirname, 'audio', v.id, String(i + 1).padStart(2, '0') + '.mp3'); if (!gerada[c.fala] && fs.existsSync(a)) gerada[c.fala] = a; });
  });
  for (const f of videos) {
    const v = require(path.join(pasta, f));
    const dir = path.join(__dirname, 'audio', v.id);
    fs.mkdirSync(dir, { recursive: true });
    for (let i = 0; i < v.cenas.length; i++) {
      const arq = path.join(dir, String(i + 1).padStart(2, '0') + '.mp3');
      if (fs.existsSync(arq) || gerada[v.cenas[i].fala]) continue;
      gerada[v.cenas[i].fala] = arq;
      // Eleven v3 entende as tags de tom ([warmly]...); os outros modelos recebem o texto sem elas
      const texto = MODELO === 'eleven_v3' ? paraVoz(v.cenas[i].fala) : paraVoz(semMarcas(v.cenas[i].fala));
      await falar(texto, arq);
      console.log(v.id, path.basename(arq));
    }
  }
  console.log('pronto: narração em', path.join(__dirname, 'audio'));
})().catch(function (e) { console.error(e.message); process.exit(1); });
