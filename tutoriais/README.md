# Vídeos tutoriais do Hub Comercial

Grava os tutoriais navegando no hub de verdade (hub local, com dados fictícios), no visual de gravação de estúdio: a tela vira uma janela arredondada sobre um fundo em degradê, a câmera dá zoom e acompanha o cursor, e a legenda aparece palavra por palavra no tempo da narração. Cada vídeo é um arquivo em `videos/` com as cenas: a fala (narração) e o que acontece na tela.

Um vídeo curto por módulo (de 1 a 2 minutos) e um guia completo de cada ferramenta, que junta as cenas dos curtos com um cartão de capítulo entre as partes.

| Hub Comercial | Processos Comerciais | Distribuidor de Leads |
|---|---|---|
| `01-renovacao` | `10-processos-visao-geral` | `30-distribuidor-dashboard` |
| `02-crm` | `11-processos-decisoes` | `31-distribuidor-distribuir` |
| `03-propostas` | `12-processos-tutoriais-sou-novo` | `32-distribuidor-crm` |
| `04-termo-ia` | `13-processos-simulados` | `33-distribuidor-historico` |
| `05-controle` | `14-processos-produtos` | `34-distribuidor-indicadores` |
| `06-calculadora` | `15-processos-politica` | `35-distribuidor-gestao` |
| | `16-processos-objecoes` | |
| | `17-processos-follow-up` | |
| | `18-processos-follow-up-sdr` | |
| | `19-processos-dor-solucao` | |
| | `20-processos-materiais-direcionamentos` | |
| | `21-processos-modulos` | |
| **`40-hub-completo`** | **`42-processos-completo`** | **`41-distribuidor-completo`** |

As cenas de cada ferramenta ficam num arquivo só (`videos/_processos.js`, `videos/_distribuidor.js`); os arquivos numerados só escolhem o módulo. O guia completo do Hub reaproveita as cenas de `01` a `06`. O vídeo `00` (boas-vindas) é do visual antigo.

## Passo a passo

Na raiz do repositório:

```bash
npm run dev
```

Em outro terminal, na pasta `tutoriais/`:

```bash
node semente.js
```

```bash
node narrar.js <voice_id> '^(0[6-9]|[1-9][0-9])-'
```

```bash
node motor.js videos/10-processos-visao-geral.js
```

1. `npm run dev` sobe o hub local em `http://localhost:4173`, com os usuários de teste (senha `Revenda2026`). A Ana Souza (gestora) é a pessoa dos vídeos.
2. `semente.js` entra como a Ana e carrega os dados fictícios (fila e histórico do Distribuidor, Controle da Ana Souza). O hub local guarda tudo na memória: para cada vídeo começar igual, reinicie o `npm run dev` e rode a semente antes de cada gravação (os vídeos do Distribuidor mudam a fila e o histórico; os Simulados guardam a nota). O `motor.js` também entra como ela antes de gravar (outra pessoa: `TUTORIAL_EMAIL` e `TUTORIAL_SENHA`).
3. Narração: grave no ElevenLabs um MP3 por vídeo (um parágrafo por cena, texto de `node gerar-roteiro.js`), transcreva com tempo por palavra (ElevenLabs Scribe, `words.json`) e rode `node dividir.js <vídeo.mp3> videos/<vídeo>.js <words.json> [início]`: ele corta `audio/<vídeo>/NN.mp3` e grava o tempo de cada palavra da legenda em `NN.json`. Ou, cena a cena pela API, `narrar.js` gera no ElevenLabs um MP3 por cena em `audio/<vídeo>/NN.mp3` (modelo Eleven v3, com as tags de tom). Precisa da chave da API do ElevenLabs em `ELEVENLABS_API_KEY`, ou salva no formulário seguro do ambiente para o host `api.elevenlabs.io` com o cabeçalho `xi-api-key`. Cena que já tem áudio é pulada, e a mesma fala que já tem áudio em outro vídeo também: os guias completos repetem as falas dos curtos e o `motor.js` usa o mesmo MP3, então só as cenas novas (abertura, capítulos e encerramento) precisam de áudio próprio.
4. `motor.js` grava cada vídeo. Com o áudio da cena, a cena dura o tempo da fala e a voz entra no vídeo; sem áudio, o tempo é estimado e o vídeo sai mudo, com legenda.

Os vídeos saem em `saida/<vídeo>.mp4` (1920x1080) e a legenda em `saida/<vídeo>.srt`. Para publicar na seção Tutoriais do Processos Comerciais, a versão leve vai em `midia/tutoriais/<vídeo>.mp4`, com a capa em `<vídeo>.jpg` (960x540, o card de abertura), e o vídeo entra em `TUT_DEF` (processos.html) com a duração e a caixinha da ferramenta: `g` é `hub`, `dist` ou `proc`, e `guia:true` marca o guia completo, que aparece em destaque no topo da caixinha. Versão leve e capa, no padrão dos que já estão lá:

```bash
ffmpeg -i saida/<vídeo>.mp4 -c:v libx264 -preset medium -crf 28 -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart ../midia/tutoriais/<vídeo>.mp4
ffmpeg -ss 1.5 -i saida/<vídeo>.mp4 -frames:v 1 -vf scale=960:540 -q:v 5 ../midia/tutoriais/<vídeo>.jpg
```

Grave na ordem 01 → 05: o Controle mostra as propostas e os termos gerados nos vídeos anteriores. O guia completo do Hub faz tudo isso numa gravação só.

Para gerar à mão no site do ElevenLabs, `node gerar-roteiro.js '^(0[6-9]|[1-9][0-9])-'` monta `saida/roteiros.html`, com o texto de cada cena para copiar, e `saida/roteiros.txt`, só com o que falta gerar. A cena com fala repetida aparece como já gravada.

O hub baixa as bibliotecas do PDF (html2canvas, jsPDF, JSZip) do cdnjs. Se a rede da gravação não chega lá, copie os arquivos `html2canvas.min.js`, `jspdf.umd.min.js` e `jszip.min.js` (do npm) para `tutoriais/libs/`: o `motor.js` serve essa pasta no lugar do cdnjs.

## Peças

- `motor.js`: grava (Playwright + screencast do Chrome) e monta o mp4 com o ffmpeg. As siglas são escritas do jeito que se fala na narração (CRM vira "cê-érre-ême"); a legenda mostra normal.
- `camada.js`: cursor, clique, destaque, zoom, legenda e vinhetas, injetados na página.
- `videos/_base.js`: vinhetas de abertura, capítulo e encerramento, a montagem dos guias completos e a entrada em cada ferramenta.
- `semente.js`, `estado_demo.json`, `crm_resultado.json`, `transcricao_demo.txt`: dados fictícios. A resposta da IA do CRM é simulada no vídeo 02.
