# Padrão do Hub Comercial

Como o sistema é montado e como incluir uma funcionalidade nova sem fugir do padrão.

## As páginas

| Endereço | Arquivo | O que é |
|---|---|---|
| `/` | `index.html` | Entrada: escolhe a ferramenta; dentro, a faixa do topo troca entre elas |
| `/hub` | `hub.html` | Renovação, CRM, Propostas, Termo de Adesão IA e Controle |
| `/processos` | `processos.html` | Processos Comerciais (decisões e diretrizes da diretoria, tutoriais em vídeo das ferramentas em `midia/tutoriais`, FAQ, trilha, simulados, materiais, artes de divulgação em `midia/artes`, Follow-up, Follow-up SDR, Dor × Solução) |
| `/distribuidor` | `distribuidor.html` | Distribuidor de Leads (dashboard com a agenda do dia, distribuir pela região ou pela fila, CRM em Kanban e lista, histórico, indicadores, bases, conversão) |
| `/calculadora` | `calculadora.html` | Calculadora de planos para mostrar ao cliente |
| `/custos` | `custos.html` | Quanto a IA e a transcrição gastaram |
| `/acessos` | `acessos.html` | Quem abriu cada ferramenta e o que alterou (com IP e aparelho) |
| `/usuarios` | `usuarios.html` | Usuários e permissões: cria usuários, escolhe o que cada um acessa e gera o link de acesso |
| `/entrar` | `entrar.html` | Login (e-mail e senha) e criação de senha pelo link de acesso (`/entrar#convite=...`) |

Toda página carrega, no `<head>`:

```html
<link rel="stylesheet" href="/comum.css"/>
<script src="/comum.js"></script>
```

**Follow-up (Processos, grupo Vendas):** a trilha de mensagens depois da proposta, sete contatos (`FU_PASSOS`: envio D0, conteúdo de valor D+3, retorno da proposta D+6, caso real D+10, conteúdo da dor D+14, quebra de silêncio D+19 e encerramento D+25) em cinco trilhas: padrão, CRM, Gestão e Nota Fiscal, IA e Renave, mais as abas Conteúdos para enviar e Boas práticas. As mensagens ficam em `FU_TR` (`passos` por id do contato) e os materiais do site em `FU_MAT` (`processos.html`); quem edita muda os textos pelo modo edição, com a chave pelo id do contato (`txt:fu.<trilha>.<id>.msg`, `.t`, `.obj`, `.canal`, `.dica`), para um contato novo no meio não trocar os textos de lugar. Nas mensagens, `[Nome]`, `[Dor]`, `[Data]` e `[Material]` são trocados pelo que o comercial preenche (só na tela, nada é gravado): o `[Material]` vira a frase do material (`f`, editável em Conteúdos para enviar como `txt:fu.mat.<id>.f`) e o link, e cada contato com `[Material]` tem a lista para escolher, com os sugeridos da trilha (`mats`, o primeiro é o padrão) antes dos outros; `[Link]` põe só o endereço. Os dias de cada contato se ajustam por proposta (só na tela) e um nunca vem antes do anterior: o que vem depois é empurrado junto. O padrão do time é `cfg:fu.dias` (Salvar como padrão do time, no modo edição; vazio volta aos dias de `FU_PASSOS`). Tom das mensagens: como uma pessoa escreve no WhatsApp (“te mandei”, “pra”, frases curtas), sem lista com emoji nem frase de e-mail formal; na trilha de Gestão, a facilidade do dia a dia (contrato e procuração saindo prontos, custo, lucro e dias em estoque, anúncio nos portais, nota saindo do cadastro) vem antes de imposto. A caixa da mensagem (`.fu-msg`) fica fora da limpeza de emojis para o Copiar sair igual ao WhatsApp. Números e datas do Renave vêm da Cartilha RENAVE 2026 do site, e as frases dos cases, das histórias de sucesso publicadas: confira antes de mudar.

**Follow-up SDR (Processos, grupo Vendas, depois do Follow-up):** as mensagens prontas do SDR para o WhatsApp, em três abas pela situação do lead: Recebeu demonstração e Não recebeu demonstração (cadência Biaresgate) e Limbo (cadência Bialimbo), 13 mensagens ao todo. As mensagens ficam em `FS_TR` (`processos.html`), cada uma com `id`, `tag` (Abertura, 2ª tentativa...), título e texto; a página usa as mesmas peças do Follow-up (`fu-campos`, `fu-passo`, `fu-caixa` com `.fu-msg`, que fica fora da limpeza de emojis). Os dados do cliente (nome, comercial, nome do SDR e saudação) ficam só na tela; o nome do SDR fica guardado neste navegador (`rm_fusdr_sdr`) e, na primeira vez, vem do primeiro nome de quem entrou. Nas mensagens, `[Nome]`, `[Comercial]` e `[SDR]` são trocados pelo que foi preenchido (o que falta fica em vermelho e o aviso "Faltam preencher" diz o quê); `[Saudação]` começa a frase ("Bom dia") e `[saudação]` fica no meio ("bom dia"), pelo horário ou pela escolha. Copiar mensagem e Copiar toda a sequência avisam se ainda falta algum campo. Quem edita muda os textos pelo modo edição com a chave pelo id (`txt:fs.<aba>.<id>.msg`, `.t`, `.tag`, e `txt:fs.<aba>.d` para a descrição da aba). As mensagens entram na busca geral; a versão do novato não tem esta aba. Aba nova no menu de quem já mudou a ordem (`cfg:nav`) entra logo depois da anterior a ela na lista padrão (`topOrder`), não no fim.

**Dor × Solução (Processos, grupo Vendas, depois do Follow-up):** a dor que o cliente traz no follow-up, a pergunta para fazer, o produto que resolve, os benefícios e o "Bom saber". Cada dor é uma linha em duas colunas (`dorLinha`): à esquerda a dor e a pergunta, em fundo vermelho claro (`--no-bg`) com a faixa vermelha; no meio a seta; à direita o produto (etiqueta escura), a solução e os benefícios. No celular as colunas ficam uma embaixo da outra. As dores vêm agrupadas pelo módulo (campo `m`), e os filtros e os grupos seguem `DOR_ORDEM` (Gestão, Clientes, Financeiro, Integrador, Avaliação, CRM, IA SDR; os outros módulos vêm depois, na ordem da lista). Os dados padrão ficam em `DOR_DEF` (`processos.html`), com a lista em `cfg:lib` (`dores`, como `prods`). Quem edita muda os textos pelo modo edição com a chave pelo id (`txt:dor.<id>.m`, `.dor`, `.q`, `.prod`, `.sol`, `.ben`, `.obs`), inclui, ordena e remove dores; trocar o módulo leva a dor para o grupo dele; sem texto, o "Bom saber" some. As dores entram na busca geral (no mesmo formato) e na versão do novato só se "Dor × Solução" estiver marcado na Configuração geral.

**Artes de divulgação (Processos, grupo Apoio, depois de Materiais):** as peças prontas para o status e o feed, por produto (`ART_TEMAS` em `processos.html`: cada tema tem `k`, o nome e as `pecas`, com o título `t` e a frase `s` escritos na arte). Cada peça tem dois formatos, Quadrado (1080×1080, feed) e Status (1080×1920, stories), e os arquivos ficam em `midia/artes/<tema>-<NN>-<quadrado|status>.png` (o PNG original do design, sem mexer, é o que se baixa e compartilha) e a miniatura em `midia/artes/mini/` (o mesmo nome em `.jpg`, 540 px de largura). Para pôr uma arte nova, os dois PNGs e as duas miniaturas entram com esse nome e a peça entra no fim das `pecas` do tema (o `NN` é a posição dela). O formato escolhido fica no navegador (`rm:artFmt`); o Compartilhar só aparece onde o navegador manda arquivo pela folha de compartilhar (celular), e o Materiais tem o atalho para a página. A página fica fora da versão do novato, que é um arquivo baixado e não abre o `/midia/`.

**Links entre partes do Processos:** um link de resposta que leva a outra aba usa `abrirAba('<página>','<aba>')` (a página é o id do tópico, ou `politica` para a Política Comercial), que vai para a página dona e abre a aba, de qualquer lugar, inclusive da busca. Não use `state.tab='x';render()`: isso só troca a aba da tela aberta e, na busca, não leva a lugar nenhum. Textos salvos antes com esse formato são corrigidos na hora de mostrar (`linksLegado`). Na busca, cada pergunta tem **Ver na página** (`abrirPergunta`), que abre a página com a pergunta aberta.

**Diretrizes da diretoria (Processos, Decisões e diretrizes):** quem edita cria pelo botão de adicionar, já com o texto e o resumo, e o botão **Publicar e avisar a equipe** grava (`cfg:dec`) e chama `{ acao: 'publicar', id }` em `api/processos.js`. A publicação fica em `dec:avisadas` (quando e quem) e manda um aviso no navegador e no celular para quem ligou os avisos, está ativo e é do grupo escolhido, menos quem publicou (`avisarTodos` em `api/_push.js`). Ao abrir o sistema, o `comum.js` pergunta `{ acao: 'novidades' }` e mostra numa janela as diretrizes publicadas nos últimos 30 dias que a pessoa ainda não marcou: vale para qualquer pessoa logada, com ou sem o Processos liberado. A janela aparece só na janela principal (a entrada, ou a ferramenta aberta sozinha; nunca na Calculadora, que é mostrada ao cliente), uma vez por abertura (aba); **Fechar** vale até a próxima abertura e **Não quero ver novamente** grava `{ acao: 'nao-ver', ids }` em `declidas:<email>`, que vale em todos os aparelhos e entra no registro de acessos ("Leu a diretriz"). `dec:` e `declidas:` só o servidor grava. Cartão antigo, de antes do aviso, ganha o botão de publicar no modo edição.

**Para quem vai a diretriz:** o campo **Para quem** (`para` no item de `cfg:dec`) é `todos`, `interno`, `externo` ou `sdr` (`PUBLICOS` em `api/_permissoes.js`). O grupo vem do papel em Usuários, não das permissões (`publicoDe`): Consultor interno → `interno`, Consultor externo → `externo`, SDR → `sdr`; Administrador e Gestor recebem todas; Personalizado só recebe as de Todos. `alcanca(usuario, para)` decide o aviso no celular, a janela ao abrir o sistema e a lista de Decisões no Processos (quem edita vê todas, com a etiqueta "Só para…"). Item sem `para`, ou com valor desconhecido, vale para todos.

**Avisos no navegador e no celular (Web Push):** qualquer pessoa logada liga os avisos com `await RM.avisos.ligar()` (num clique: na janela da diretriz, em Decisões e diretrizes ou no sino do Distribuidor); `RM.avisos.estado()` diz `ligado`, `pedir`, `bloqueado`, `iphone` ou `sem`. Lead novo e "você é o próximo" continuam só para quem usa o Distribuidor (`precisa` em `avisosDaMudanca`). O `sw.js` abre a URL do aviso; o aviso de diretriz abre o sistema (ou traz para a frente e mostra a janela de novo). No iPhone o aviso só chega pelo ícone do sistema na Tela de Início (Safari, Compartilhar, Adicionar à Tela de Início): por isso `manifest.webmanifest` e `icones/` ficam abertos, fora do `middleware.js`.

**Campos do lead no Distribuidor:** **Origem do lead** (`origemLead`: Lead Marketing, Lead Webmotors ou Indicação; obrigatória ao registrar) é de onde o lead veio e não se confunde com `origem`, que é como ele foi distribuído (`rede`, `mkt`, `fila` ou `pulo`, mostrado como **Distribuição**). A aba sugere a origem (Rede Web → Lead Webmotors, Lead Marketing → Lead Marketing); na fila, quem registra escolhe. Lead antigo, sem o campo, conta por `origemLeadDe`: pelo canal, como no CRM (Webmotors → Lead Webmotors, Indicação → Indicação, canais de marketing → Lead Marketing); canal vazio ou que não diz a origem conta pela aba; os outros ficam "Sem origem" até alguém editar. **Canal** é o campo único de canal (a lista `CANAIS`); a campanha saiu do cadastro e dos filtros, e a dos leads antigos continua na ficha, na busca e na exportação. **Status** é uma lista (`STATUS_SUGERIDOS`, as mesmas colunas do CRM em Kanban), como **Realizada**; um status antigo fora da lista continua no lead dele, marcado "(antigo)".

**Para quem vai o lead pela região (abas Rede Web e Lead Marketing):** as duas abas buscam o mesmo (`Domain.localIndex`): as cidades da base **Rede Web** (`redes`, aba Web da planilha "Divisão por Região") e os bairros da base **CWB · BH · SP** (`marketing`, aba CWB - BH - SP: bairros de Curitiba, Belo Horizonte e Grande SP, com a região opcional; bairro vazio = todo o município). Cidade que tem bairros nessa tabela é **dividida**: vale o bairro, e a cidade sozinha avisa para escolher o bairro; cidade da tabela só com "todo o município" (Grande SP sem bairros oficiais) usa essa linha. "Sem consultor" e "Sem vendedor" (`semNinguem`) = ninguém na região. A decisão é `Domain.decidir`, pela **origem do lead** escolhida (vazia = a da aba):
- **Lead Webmotors:** vai para quem é da região (bairro ou cidade), e a fila não anda. Bairro sem consultor: o responsável da cidade na base Web. Ninguém: o próximo da fila, registrado como `origem: 'fila'`, e a vez continua com ele (Webmotors não conta).
- **Lead Marketing e Indicação:** região de um **consultor externo** (Gestão → Consultores externos) vai para ele, que pode ir presencialmente (registrado com a aba, sem demonstração nem reunião). Sem externo (região de um interno, de ninguém, cidade fora das bases ou cidade dividida sem o bairro): **segue a fila**, mesmo que a região seja de alguém, registrado como `origem: 'fila'` com o local, e conta e anda como qualquer lead da fila (`foraDaOrdem`, `ultimoConsultor`).
A caixa "Será atribuído a" mostra o porquê. **Atualizar pela planilha de regiões** (Bases, gestão; `Regioes` em `distribuidor.html`) lê o .xlsx com SheetJS e, com prévia, troca as duas bases e marca os externos da aba Consultores (quem já estava marcado continua; "Bruna Campinas" vira "Bruna" quando só o primeiro nome está nas bases); o rodízio, os SDRs e o histórico não mudam. O `SEED_DATA` da página é a mesma planilha (dez/2026), só para quem começa do zero.

**Fila de reuniões (quem tem menos recebe):** o próximo lead de Marketing ou Indicação vai para o consultor ativo do rodízio com **menos leads de Marketing e Indicação recebidos no mês**; empate, primeiro quem está com a **vez guardada** (teve a vez pulada e ainda não recebeu lead que conta desde então; sai quando recebe), depois a **ordem do rodízio** (os números da lista de consultores) a partir do **ponteiro**: o último que recebeu pela fila **na ordem**. Assim a fila anda na ordem, cada um uma vez por rodada, e a conta do mês só passa alguém na frente quando a pessoa está atrás (atestado, folga sem pausa). `naOrdem` é quem seria o próximo só pela ordem (o primeiro ativo depois do ponteiro, fora quem foi pulado agora); quem recebe e não é essa pessoa (vez guardada, atraso) recebe **fora da ordem**: ao distribuir, a página grava `foraDaOrdem: true` no registro, que não mexe no ponteiro (como a antiga vez guardada, "sem o rodízio andar"), e só quem recebe na ordem atualiza `ultimoConsultor`. Renomear ou remover quem é o ponteiro grava `ultimoConsultor` + `ultimoConsultorEm` para a ordem seguir do mesmo lugar. No fim do mês todos ficam com o mesmo número (a diferença que sobra é de quem teve a vez pulada no fim e ainda não recebeu). **Contam só Lead Marketing e Indicação** (`ORIGENS_QUE_CONTAM`), de qualquer aba (fila ou Lead Marketing). **Não contam:** pulo (não é lead, de nenhum tipo, nem os antigos), Lead Webmotors e lead sem origem; Webmotors e sem origem registrados pela fila ficam com o próximo e a vez continua com ele. O mês é o do horário de Brasília (`mesDaFila`, UTC-3) e zera no dia 1. A regra é `vezDaFila` + `contaNaFila`, igual na página e no servidor (`api/_push.js`, que calcula o próximo para os avisos e para o canto de cima), com testes em `testes/avisos.test.js`. O histórico vem do mais novo para o mais velho, e é essa ordem (não o relógio de cada computador) que vale para o pulo e para o desempate. Mudar o que entra na conta (consultor, origem do lead de/para Marketing ou Indicação) pede a permissão de distribuir.

**Pular, pausa e entrada no meio do mês:** o Pular só pede o motivo (opcional): o lead daquela hora vai para o seguinte e quem teve a vez pulada volta a concorrer no registro seguinte pela fila, sem perder nada. O pulo novo grava `guardaVez: true` (é como as versões antigas da página leem "não conta"); `guardaVez` e `devolveVez` dos registros antigos não mudam mais nada. Pausado não recebe. Ao **voltar da pausa** ou **entrar no rodízio**, a página grava o ajuste do mês no consultor (`empate: { mes, n }`, `Domain.empatarAoEntrar`): ele fica com o mesmo número de quem tem menos entre os ativos, com a diferença que tinha ao pausar (`pausa: { mes, dif }`, `Domain.guardarAoPausar`), sem receber o que ficou para trás. Em Gestão → Consultores, **Empatar** faz o mesmo à mão e **Tirar ajuste** desfaz (gestão; vai para o registro de atividade). Renomear guarda o nome antigo em `nomesAntigos`, para os leads antigos continuarem contando. O painel da fila tem o visual da antiga vez guardada: **último que recebeu → consultor do próximo lead**, com **o porquê** (`Distribuir.porque`, também na caixa de atribuição e no Dashboard); a **ordem dos próximos leads** (simulada com `Domain.proximos`, que devolve também o motivo de cada um naquela hora), sem caixa à parte; o **Rodízio** em pílulas com a conta do mês de cada um; Pular e "Como a fila decide". As pílulas dos próximos e do rodízio mostram o motivo, com legenda: **branco** = vez normal do rodízio; **vermelho pontilhado** e etiqueta "vez guardada" = teve a vez pulada e ainda não recebeu; **azul pontilhado** e etiqueta "N a menos" = **com atraso**, 2 ou mais leads a menos que quem tem mais no mês (`ATRASO_AZUL`, `atrasado()`; 1 a menos é só a rodada em andamento e fica branco). O azul só mostra: quem decide se recebe fora da ordem é `naOrdem`. Com os dois, a borda fica vermelha e as duas etiquetas aparecem. Lead do mês sem origem aparece num aviso, com o link para corrigir no Histórico. Embaixo das abas, **Leads de Marketing recebidos por vendedor** (Hoje, 7 dias, Mês) conta só Lead Marketing e Indicação, os leads que contam na fila (sem pulo, Webmotors e sem origem; o link leva aos Webmotors no Histórico), em barras empilhadas Mkt e Indicação (cores conferidas para daltonismo no claro e no escuro).

**Pulo não é lead:** um registro com `origem: 'pulo'` só mexe na fila. Ele fica fora de toda contagem de leads: o texto do Histórico ("66 leads distribuídos · 18 pulos da fila"), "Leads de Marketing recebidos por vendedor", reuniões, funil, "Últimos leads distribuídos" do Dashboard e o CSV. No Histórico ele aparece na lista e na origem "Pulos da fila"; com qualquer filtro de canal, SDR, status, agendamento ou reunião, ele some. O Excel leva os leads na aba Planilha1 e os pulos na aba **Pulos da fila** (Consultor, Pulado em, Vez: "Não conta como lead", Motivo, Registrado por). Ao contar leads, use `x.origem !== 'pulo'`.

**Reunião do lead (`realizada`):** `''` pendente, `Sim` teve reunião, `Não` no-show e **`Negociação direta`** (foi direto para a negociação, sem demonstração), nas listas `REALIZADA`, `REUNIAO` e `REUNIAO_OPCAO`. `Historico.contarReunioes` devolve `leads, agendadas, teve, noshow, direta, aConfirmar, futuras, passados`; negociação direta tem número próprio (Histórico, Dashboard, funil) e não entra em agendadas, a confirmar nem comparecimento. No funil, o ganho é "de quem compareceu ou negociou direto" (teve + direta). Marcar negociação direta pede só a permissão de editar.

**Consultores externos:** em Gestão → Consultores do rodízio, a gestão marca quem é externo (`externos`, uma lista de nomes, comparada com `norm`: vale para todas as grafias do nome). Lead passado a um externo (`passadoExterno`) é só **Passado (externo)**: ele faz a visita, sem demonstração, reunião nem link. Ao distribuir e ao editar, esses campos somem e a nota avisa; a ficha mostra o texto no lugar dos botões de reunião; o lead fica fora de leads, agendadas, no-show e "a confirmar" e entra em **Passados aos externos**. No CRM ele não conta como "sem desfecho". Mudar a lista pede gestão e fica no registro de atividade. Migração e seed não criam `externos` (uma chave nova mudaria o estado e pediria gestão a quem só distribui).

**Indicadores (Distribuidor, `#/indicadores`):** a tela da gestão com os números da distribuição e das reuniões, aberta a quem abre o Distribuidor (os mesmos dados do Dashboard). Filtros numa linha só, valendo para a tela inteira: período (Hoje, 7 dias, Este mês, Mês passado, 90 dias, Este ano ou datas à mão), consultores (internos e externos, só internos, só externos), origem do lead e SDR. O período é o da data do lead (`dataLead`, como no Histórico), e cada número traz a diferença para o período anterior do mesmo tamanho (este mês compara com o mês passado até o mesmo dia). Seções:
- **Distribuição:** leads distribuídos, para internos, para externos, ganhos (status Ganho no CRM, conversão = ganhos ÷ leads), perdidos e pulos da fila (à parte, contam só pelo período e pelo grupo).
- **Reuniões dos consultores internos:** agendadas (taxa de agendamento = agendadas ÷ leads dos internos), tiveram reunião (comparecimento), no-show, negociação direta, a confirmar e o tempo médio da data do lead até a demonstração. Com "Só externos" a seção some e uma nota explica.
- **Gráficos e tabelas:** o funil dos internos (`funilLinhas`, o mesmo do Dashboard); origem do lead (barra fina dividida e tabela); status no CRM em barras internos + externos; leads por dia (até 31 dias), por semana (até 120) ou por mês em colunas internos + externos, com dica ao passar o mouse e "Ver em tabela"; tabelas por consultor (externo com "—" nas colunas de reunião e a coluna Pulos), por SDR e por canal, que ordenam ao clicar no título da coluna, com a linha Total.
- **Clicar no número abre os leads dele:** cada caixa (menos o tempo até a demonstração), cada linha do funil e cada barra de status no CRM abre o Histórico filtrado com o mesmo período e os mesmos filtros da tela (`Indicadores.linkHistorico`), mais o filtro do número: agendadas = Agendamento "Teve agendamento"; teve, no-show, negociação direta, a confirmar e para externos = Reunião; ganhos, perdidos e cada barra = Status no CRM; para internos e leads conectados = Tipo "Internos"; pulos = Origem "Pulos da fila" (só com período e grupo). Leads distribuídos e para internos levam `pulos=nao` (chip "Só leads"). A lista do Histórico dá o mesmo número da caixa; número zero não abre. As caixas de reuniões do mês e o funil do Dashboard fazem o mesmo, com o mês inteiro pela data do lead. A caixa clicável tem a seta no canto (`.kpi__ir`), que fica vermelha ao passar o mouse.

As contas vêm de `Indicadores.medir`, que usa `Historico.contarReunioes` e `Crm.etapa`: mudar uma regra de contagem lá muda o Dashboard, o Histórico e os Indicadores juntos. Cores dos gráficos: internos azul (`--ind-int`) e externos laranja (`--ind-ext`), conferidas para daltonismo e contraste no claro e no escuro; a origem do lead usa as cores de "Leads recebidos por vendedor".

**Filtros e exportação do Histórico (Distribuidor, `#/historico`):** cada filtro é um botão que abre uma lista com caixas de marcar (`FILTROS_HIST`): período, tipo de consultor (interno ou externo), consultor, origem do lead, canal, SDR, status no CRM, agendamento e reunião. Dentro de um filtro vale qualquer opção marcada; entre filtros, todos juntos. Cada opção mostra quantos leads ficam com ela, com os outros filtros como estão. Os filtros em uso aparecem em **Filtrando por** (o × tira um) com **Limpar filtros**.

**O histórico do Distribuidor não se apaga:** ninguém (nem a gestão ou o administrador) apaga o histórico inteiro. Não há botão para isso, e o servidor recusa qualquer gravação que tire mais de uma distribuição de uma vez (`apagaHistorico` em `api/distribuidor.js`). Só existe a lixeira da linha (**Excluir distribuição**, quem distribui), uma por vez, para corrigir um lançamento errado. **Restaurar backup** (Ajustes) troca as bases, o rodízio e os SDRs, mas mantém o histórico de agora e só traz de volta as distribuições do backup que não estão mais nele.

**Canais e status novos (Distribuidor, Bases → Canais e status, gestão):** os canais e os status da planilha (`CANAIS` e `ETAPAS`) ficam fixos; a gestão inclui novos, que vão para o estado (`canaisNovos`, `statusNovos` com cor, e `ordemStatus`). `Listas.atualizar` (chamado em `Domain.rebuild`) junta tudo nas mesmas listas que a página já usa, então o novo aparece sozinho nos formulários, no Kanban do CRM, nos filtros, nos relatórios e nos Indicadores. Status novo é de andamento (não conta como ganho nem perdido); as setas mudam a ordem dos status do meio, com "Sem status" sempre no começo e Ganho e Perdido no fim. Renomear pode trocar também nos leads; tirar da lista não mexe nos leads (o status vira uma coluna à parte no CRM). Tudo isso vai para o registro de acessos.
- **Período:** Hoje, Últimos 7 dias, Este mês e Mês passado (o mês inteiro), Últimos 90 dias, Este ano ou datas à mão, contado pela **data do lead** (padrão) ou pela **data da demonstração** (aí só entram os leads com demonstração marcada).
- **Status no CRM** é a coluna do CRM (`Crm.etapa`). **Agendamento** e **Reunião** vêm de `Historico.reuniaoDe`, a mesma regra de `contarReunioes` (Dashboard, Histórico, Indicadores): cada lead fica numa situação só, entre teve reunião, no-show, a confirmar, ainda vai acontecer, sem reunião marcada, negociação direta e passado para externo; **teve agendamento** = as quatro primeiras. Lead de consultor externo nunca tem agendamento. "Status Demonstração agendada" (a coluna do CRM agora) e "Teve agendamento" (a demonstração foi marcada, qualquer que seja o status) são filtros diferentes de propósito.
- **Relatórios prontos** (`PRONTOS_HIST`, com a contagem ao lado): Ganhos, Perdidos, Em negociação, Status Demonstração agendada, Tiveram agendamento, Internos em Demonstração agendada, Tiveram reunião, No-show, A confirmar e Passados aos externos. Clicar troca os filtros de campo (o período e a busca continuam) e clicar de novo tira; depois dá para combinar com os outros filtros.
- **Exportar relatório** abre a prévia (`Relatorio`): o total, os filtros em palavras, os números (agendamento, reunião, no-show, a confirmar, negociação direta, ganhos, perdidos), o formato, as colunas (Todas, Resumida ou só as 8 da planilha de controle) e as primeiras linhas como vão sair. **CSV**: uma tabela só, com `;` e BOM (abre direto no Excel em português), só os leads (com só pulos, a tabela de pulos). **Excel**: Planilha1 com os leads, uma aba por status no CRM (se marcado), Pulos da fila e **Resumo** (quando, quem, os filtros e os números). O nome do arquivo diz o relatório e o período (`relatorio-ganhos-2026-12-01_a_2026-12-31.xlsx`). Formato, colunas e abas ficam lembrados no navegador (`rm_dist_rel_*`).
- **Colunas** (`COLUNAS_EXPORT`): as 8 da planilha de controle na mesma ordem, depois as do Distribuidor e, no fim, Tipo de consultor, Teve agendamento e Situação da reunião. Coluna nova entra no fim, para planilhas que leem pela posição continuarem certas.
- **Atalho de outra tela:** `#/historico?reuniao=confirmar&de=AAAA-MM-DD&ate=AAAA-MM-DD` abre o Histórico já filtrado (vírgula separa opções; chaves: `de`, `ate`, `pela=demo` e as de `FILTROS_HIST`). `pulos=nao` deixa só os leads (sem os pulos da fila; vira o chip "Só leads" quando nenhum filtro de campo do lead já tira os pulos). Os números do Dashboard e dos Indicadores usam isso, com o mesmo período e filtros do número.

**Feedback das reuniões (Hub, CRM):** a IA não dá nota. O feedback traz o ritmo, o resumo, SPIN, Gap, o que funcionou, onde melhorar e as perguntas que faltaram; o Controle lista as reuniões sem nota nem média (as notas guardadas antes não aparecem).

## Login e permissões

Cada pessoa entra com **e-mail e senha** (`/entrar`). Os usuários ficam na tabela `usuarios` do Supabase (`supabase/usuarios.sql`); a senha é guardada só como hash (scrypt). Quem cuida dos usuários cria a pessoa em `/usuarios` e manda o **link de acesso** (vale 7 dias e uma vez só); por ele a pessoa cria a senha. Esqueceu a senha? Gere um link novo. Cinco senhas erradas seguidas travam o e-mail por 15 minutos.

- **Sessão:** cookie `rm_sessao` (HttpOnly, assinado com `SESSAO_SEGREDO`, ou com `SUPABASE_SECRET_KEY` se essa variável não existir), vale 30 dias e se renova sozinho. Trocar a senha, desativar ou excluir a pessoa derruba as sessões dela na hora (`sessao_versao`).
- **Páginas:** o `middleware.js` (Vercel) manda para `/entrar` quem abre uma ferramenta sem login. **Página nova entra na lista `matcher` dele** (com e sem `.html`).
- **Permissões:** a lista fica em `api/_permissoes.js` (Hub: Renovação, CRM, Propostas, Termo de Adesão IA, Controle e Calculadora; Processos: Ver ou Ver e editar; Distribuidor: Ver, Atualizar leads, Distribuir ou Gestão, cada nível com os de baixo, e a caixa à parte Ver o próximo da fila, que quem distribui já tem; Administração: Acessos, Custos e Usuários). Os papéis (Administrador, Gestor, Consultor interno, Consultor externo, SDR, Personalizado) preenchem as caixas e dizem para quem vão as diretrizes; o administrador tem tudo, inclusive o que for criado depois. Consultor interno (`consultor`) tem o básico do Distribuidor (Ver e Atualizar leads); Consultor externo (`externo`) nunca fica com o Distribuidor: o `api/usuarios.js` tira essas caixas ao gravar. Papel novo precisa entrar também no `check` de `usuarios.papel` (`supabase/usuarios.sql`); a troca dos consultores atuais está em `supabase/consultor-interno-externo.sql`, que pode rodar mais de uma vez.
- **No servidor**, toda função confere quem é e o que pode antes de qualquer coisa. O e-mail e o nome vêm da sessão, nunca do corpo do pedido:

```js
import { exigir } from './_sessao.js';
const eu = await exigir(request, corpo, 'hub.crm', 'hub.controle');   // pelo menos uma; sem nenhuma: só estar logado
if (eu instanceof Response) return eu;                                  // 401 sem login, 403 sem permissão
// eu = { id, nome, email, fone, papel, permissoes, admin }; corpo._quem já é a pessoa logada (para o registro)
```

- **Na página**, `RM.pode('perm')` diz se pode; `data-rm-precisa="perm1 perm2"` esconde o elemento de quem não tem nenhuma delas; para o que é montado depois, use CSS com `html:not([data-rm-pode~="perm"])`. Abrir uma ferramenta sem permissão mostra o aviso de "não está liberada". O Distribuidor confere cada alteração antes de aplicar (`Permissao` em `distribuidor.html`, o mesmo cálculo de `permissaoDaMudanca` em `api/distribuidor.js`).

O perfil (`nome`, `email`, `fone`) é o de quem entrou. Pela janela do perfil (canto de cima) a pessoa muda o nome, o telefone e a senha, e sai do sistema:

```js
RM.sessao.usuario        // { id, nome, email, fone, papel, permissoes, admin } ou null
await RM.sessao.pronto   // espera a conferência com o servidor ao abrir
RM.sessao.aoMudar(fn)    // permissões ou nome mudaram
RM.perfil.get()          // { nome, email, fone } de quem entrou
await RM.perfil.pedir()  // abre a janela do perfil (a mesma em todo o sistema)
RM.perfil.aoMudar(fn)    // avisa quando muda aqui, em outra aba ou em outra ferramenta da entrada
```

O **e-mail é a chave da pessoa** no servidor (Controle, documentos, avisos, progresso no Processos). O nome é o que aparece na fila e nos documentos ("Ramon Souza" casa com "Ramon" na fila). Por isso, ao criar o usuário de quem já usava o hub, use o mesmo e-mail que a pessoa tinha no perfil.

**Primeiro administrador:** rode no SQL Editor do Supabase `supabase/usuarios.sql` e depois `supabase/primeiro-admin.sql` (com o seu e-mail e nome). Ele devolve o link de acesso: abra no site e crie a senha.

## Onde ficam os dados

Os usuários ficam na tabela `usuarios` (veja Login e permissões). Tudo o que é do time ou de uma pessoa fica no **Supabase**, na tabela `arquivos` (um JSON por caminho, com `caminho`, `conteudo`, `etag` e `atualizado`; RLS ligado e sem políticas, então só a chave secreta do servidor lê e grava). O servidor precisa das variáveis `SUPABASE_URL` e `SUPABASE_SECRET_KEY` na Vercel. Saímos do Vercel Blob porque o plano gratuito dele cobra cada leitura e trava o acesso ao passar de 10 mil no mês. O navegador guarda só o perfil, preferências de tela e cópias para abrir rápido.

| Caminho | O que guarda | Função |
|---|---|---|
| `controle/<email>.json` | Renovações, metas e reuniões de cada vendedor | `api/controle.js` |
| `documentos/<email>.json` | Propostas e termos que cada pessoa gerou (os dados, para gerar o mesmo PDF de novo; até 500) | `api/documentos.js` |
| `distribuidor/estado.json` | Bases (cidades da Rede Web e bairros de CWB, BH e SP), rodízio, externos, SDRs e histórico de distribuições | `api/distribuidor.js` |
| `distribuidor/conversao.json` | Planilha de leads da tela Conversão | `api/distribuidor.js` |
| `processos/conteudo.json` | Tudo o que se edita no Processos + progresso e simulados de cada pessoa (`vistos:`, `simulados:`, `res:` com o e-mail). Diretrizes em `cfg:dec`, as publicadas com aviso em `dec:avisadas` e as que cada um não quer ver de novo em `declidas:<email>`. Textos em `txt:`; abas de cada tópico ou página em `cfg:abas:<id>` (o texto da aba em `txt:<id>.aba.<aba>`); páginas novas do menu em `cfg:nav` (`pages`); simulados editados ou novos em `cfg:sim` e testes da trilha em `cfg:onbq`; imagens dos textos em `img:` (o texto guarda só `data-img`) | `api/processos.js` |
| `processos/arquivos/` | Prints e arquivos grandes do Processos | `api/processos.js` |
| `avisos/<email>.json` | Navegadores e celulares inscritos no aviso (até 5 por pessoa) | `api/avisos.js` |
| `avisos/_chaves.json` | Chaves do aviso no navegador (criadas sozinhas) | `api/_push.js` |
| `teams/<id>.json` | Reuniões do Teams em andamento | `api/_teams.js` |
| `uso/<AAAA-MM>/` | Um arquivo vazio por pedido à IA, com os números no nome | `api/_uso.js` |
| `logs/<AAAA-MM-DD>.json` | Registro de acessos e alterações do dia (fuso de São Paulo) | `api/_registro.js`, `api/acessos.js` |

No navegador, as chaves começam com `rm_` (`rm_usuario`, uma cópia de quem entrou para abrir rápido; `rm_perfil`, `rm_processos_edicao`, `rm_processos_migrado`; na aba, `rm_diretrizes_abertas` e `rm_avisos_inscrito`). O que vale é o cookie da sessão. O Distribuidor ainda guarda uma cópia da fila (`rm-distribuidor-leads:v1`) e da Conversão (`rmConv.*`) só para abrir rápido e funcionar sem conexão; o que vale é o servidor.

## Funções do servidor (`api/`)

Uma função por arquivo, recebendo `POST` com JSON `{ acao: '...', ... }`. Arquivos que começam com `_` são peças internas, não endereços. Toda função começa igual (`api/_comum.js`):

```js
import { resposta, deOutroSite, lerCorpo, lerJson, gravarJson, conflito } from './_comum.js';
import { exigir } from './_sessao.js';

export async function POST(request) {
  const recusa = deOutroSite(request);          // só o próprio site chama
  if (recusa) return recusa;
  const corpo = await lerCorpo(request, 100000); // JSON com limite de tamanho
  if (corpo instanceof Response) return corpo;
  const eu = await exigir(request, corpo, 'permissao.da.ferramenta');  // login e permissão
  if (eu instanceof Response) return eu;
  if (corpo.acao === 'ler') {
    const r = await lerJson('pasta/arquivo.json'); // { dados, etag } ou null
    return resposta(200, { dados: r ? r.dados : null });
  }
  ...
}
```

- **Gravar sem atropelar ninguém:** leia com `lerJson` e grave com `gravarJson(caminho, dados, { etag })`. Se outra pessoa gravou antes, `conflito(e)` é verdadeiro: releia e tente de novo (exemplo em `api/processos.js`), ou devolva 409 e a página relê (exemplo em `api/distribuidor.js`).
- **Chaves e senhas** só nas variáveis de ambiente da Vercel, nunca no código.
- Erros voltam como `{ erro: 'mensagem para a pessoa' }`, em português.

**Registro de acessos:** toda alteração de dados entra no registro com `registrar(request, quemDe(corpo), 'ferramenta', 'O que foi feito')` (`api/_registro.js`), dentro de `waitUntil` para não atrasar a resposta. Abrir uma ferramenta já é registrado sozinho pelo `comum.js`.

Na página, chame sempre por `RM.api` (o cookie da sessão vai junto; sessão encerrada manda para `/entrar`):

```js
const r = await RM.api('processos', { acao: 'ler' });   // lança Error com a mensagem do servidor
```

## Visual

- **Uma paleta só, a do hub**, em `comum.css`. Toda ferramenta usa as mesmas variáveis, nunca cor solta:
  - fundos: `--bg-body` (página), `--bg-card` (cartão), `--field` (campo e bloco cinza), `--bg-suave`, `--bg-hover`, `--segmento` (trilho de abas), `--bg-topo` (barra do topo);
  - texto: `--text-heading`, `--text`, `--text-label`, `--text-muted`, `--text-dim`; borda: `--border`; marca: `--red`, `--red-dark`, `--red-light`;
  - estados (fundo e texto): `--ok`/`--ok-bg` (teve, aprovado), `--no`/`--no-bg` (no-show, erro), `--alerta`/`--alerta-bg` (a confirmar), `--info`, `--roxo`, `--amarelo-bg`.
  As cores próprias que o Processos e o Distribuidor tinham (`--g1`, `--c-bg`...) só apontam para essas.
- **Visual do painel:** `painel.css`, carregado por último em todas as páginas, deixa tudo no visual do painel de supervisão: fonte Inter Tight, fundo cinza, menu em pílulas (a ativa preta), cartões de borda fina, sem títulos grandes nas abas. O `comum.js` marca a página (`<html data-ferramenta="hub">`) e as regras de cada ferramenta só valem nela. Documentos (`.paper`, `.rm-claro`) ficam com a fonte e as cores de sempre.
- **Canto de cima igual em todas as ferramentas:** `<div data-rm-topo></div>` vira, pelo `comum.js`, o próximo da fila (lido em `api/distribuidor`, ação `proximo`), o botão de tema e o perfil. Dentro da entrada não há faixa de ferramentas: para trocar, o botão de grade (`<span data-rm-apps></span>`, já incluído no `data-rm-topo`) abre Hub, Processos, Distribuidor, Calculadora e Início; o logo também volta para o início. Botão ou link ao lado do logo (o **Menu** do Processos no celular) faz o que é dele e não volta para o início.
- **Modo escuro:** o botão de sol/lua (`<button data-rm-tema></button>`, preenchido pelo `comum.js`) vale para o sistema todo e é lembrado no navegador; sem escolha, segue o computador. Ele só troca as variáveis (`:root[data-tema="escuro"]` no `comum.css`), então cor nova feita com variável já funciona nos dois modos. Exceções de propósito: os cartões em degradê/preto e o branco de destaque dentro deles ficam iguais nos dois modos.
- **Nada de caixa do navegador** (`confirm`, `prompt`, `alert`): use a janela do site, `await RM.janela.confirmar({ titulo, texto, ok })`, `RM.janela.texto(...)`, `RM.janela.pedir({ campos })` ou `RM.janela.aviso(...)` (`comum.js`). Remover já vem com botão vermelho e o foco no Cancelar; `texto` aceita HTML, então nomes e mensagens passam por `RM.esc`. O Processos tem a mesma janela por dentro (`Dlg`), porque a Trilha do novato exportada roda sem o `comum.js`.
- **Documentos sempre claros:** propostas e termos ficam dentro de `.paper` (ou `.rm-claro`), que repete as cores claras; o PDF da calculadora usa um hub escondido que é sempre claro.
- Logo da Revenda Mais (`/logo-revenda-mais.png`, com a classe `rm-logo`) no canto superior esquerdo de toda ferramenta, com 28 px de altura (24 px no celular). No escuro o `comum.js` troca para `/logo-revenda-mais-escuro.png`.
- Títulos de tela em Poppins 800; cartões brancos com canto de 22 a 26 px e a sombra `--shadow-card`; botão principal vermelho (`--red`).
- Ícones de traço (estilo Lucide), sem emojis na interface.
- Nada pode rolar para o lado: tabela larga rola dentro do próprio cartão (`overflow-x: auto` e `position: relative` na caixa da tabela). Conferir em 1440, 1024, 768 e 390 px.

## Testar

```bash
npm test      # todos os testes de testes/*.test.js
npm run dev   # o hub inteiro em http://localhost:4173, com o Blob e os usuários em memória
```

O `npm run dev` já cria usuários de teste (senha `Revenda2026`): `admin@`, `ana.souza@` (gestora), `consultor@` (consultor interno), `externo@` (consultor externo) e `sdr@revendamais.com.br`.

Função nova ganha um `testes/<nome>.test.js` trocando `blob.get/put/list/del` (o acesso ao Supabase em `api/_comum.js`) por falsos em memória e fazendo de conta que alguém entrou com `logar(sessoes, { papel, permissoes })` (`testes/falsos.js`; veja `testes/processos.test.js`).

## Incluir uma funcionalidade

1. Dados do time ou da pessoa? Um caminho novo na tabela `arquivos` e uma função em `api/` no padrão acima (ou uma ação nova numa função que já existe), com `exigir` e a permissão certa. Coloque a pasta na tabela acima.
2. Precisa de uma permissão nova? Acrescente em `api/_permissoes.js`; ela aparece sozinha na tela de Usuários.
3. Na página: `RM.perfil` para saber quem é, `RM.pode` e `data-rm-precisa` para o que depende de permissão, `RM.api` para ler e gravar, variáveis de `comum.css` para o visual. Página nova também entra no `matcher` do `middleware.js`.
4. Teste em `testes/`, confira no `npm run dev` nas quatro larguras e publique por pull request (a Vercel publica a `main` sozinha).
