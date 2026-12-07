# Vídeos tutoriais do Hub Comercial

Grava os tutoriais navegando no hub de verdade (hub local, com dados fictícios), no visual de gravação de estúdio: a tela vira uma janela arredondada sobre um fundo em degradê, a câmera dá zoom e acompanha o cursor, e a legenda aparece palavra por palavra no tempo da narração. Cada vídeo é um arquivo em `videos/` com as cenas: a fala (narração) e o que acontece na tela.

| Vídeo | Arquivo |
|---|---|
| Renovação | `videos/01-renovacao.js` |
| CRM com IA | `videos/02-crm.js` |
| Propostas | `videos/03-propostas.js` |
| Termo de Adesão IA | `videos/04-termo-ia.js` |
| Controle do mês | `videos/05-controle.js` |

Os vídeos `00`, `06`, `07` e `08` (boas-vindas, Processos e Distribuidor) são do visual antigo e precisam ser revistos antes de gravar.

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
node narrar.js <voice_id> '^0[1-5]-'
```

```bash
for v in 01-renovacao 02-crm 03-propostas 04-termo-ia 05-controle; do node motor.js videos/$v.js; done
```

1. `npm run dev` sobe o hub local em `http://localhost:4173`, com os usuários de teste (senha `Revenda2026`). A Ana Souza (gestora) é a pessoa dos vídeos.
2. `semente.js` entra como a Ana e carrega os dados fictícios (fila e histórico do Distribuidor, Controle da Ana Souza). Rode de novo antes de cada leva de gravações. O `motor.js` também entra como ela antes de gravar (outra pessoa: `TUTORIAL_EMAIL` e `TUTORIAL_SENHA`).
3. Narração: grave no ElevenLabs um MP3 por vídeo (um parágrafo por cena, texto de `node gerar-roteiro.js`), transcreva com tempo por palavra (ElevenLabs Scribe, `words.json`) e rode `node dividir.js <vídeo.mp3> videos/<vídeo>.js <words.json> [início]`: ele corta `audio/<vídeo>/NN.mp3` e grava o tempo de cada palavra da legenda em `NN.json`. Ou, cena a cena pela API, `narrar.js` gera no ElevenLabs um MP3 por cena em `audio/<vídeo>/NN.mp3` (modelo Eleven v3, com as tags de tom). Precisa da chave da API do ElevenLabs em `ELEVENLABS_API_KEY`, ou salva no formulário seguro do ambiente para o host `api.elevenlabs.io` com o cabeçalho `xi-api-key`. Cena que já tem áudio é pulada.
4. `motor.js` grava cada vídeo. Com o áudio da cena, a cena dura o tempo da fala e a voz entra no vídeo; sem áudio, o tempo é estimado e o vídeo sai mudo, com legenda.

Os vídeos saem em `saida/<vídeo>.mp4` (1920x1080) e a legenda em `saida/<vídeo>.srt`. Para publicar na seção Tutoriais do Processos Comerciais, a versão leve vai em `midia/tutoriais/<vídeo>.mp4`, com a capa em `<vídeo>.jpg`, e a duração em `TUT_DEF` (processos.html). Grave na ordem 01 → 05: o Controle mostra as propostas e os termos gerados nos vídeos anteriores.

Para gerar à mão no site do ElevenLabs, `node gerar-roteiro.js '^0[1-5]-'` monta `saida/roteiros.html`, com o texto de cada cena para copiar.

## Peças

- `motor.js`: grava (Playwright + screencast do Chrome) e monta o mp4 com o ffmpeg. As siglas são escritas do jeito que se fala na narração (CRM vira "cê-érre-ême"); a legenda mostra normal.
- `camada.js`: cursor, clique, destaque, zoom, legenda e vinhetas, injetados na página.
- `videos/_base.js`: vinhetas de abertura e encerramento e a entrada em cada ferramenta.
- `semente.js`, `estado_demo.json`, `crm_resultado.json`, `transcricao_demo.txt`: dados fictícios. A resposta da IA do CRM é simulada no vídeo 02.
