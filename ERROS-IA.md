# Erros da IA e do CRM — AutoMais Multimarcas (conta 7237)

Registro de ocorrências: o que a IA respondeu (ou não) no WhatsApp e o que o CRM fez
com o lead. Serve para abrir chamado com o time do RevendaMais — cada bloco tem o que
aconteceu, o que era esperado e a evidência.

Cada ocorrência leva **Erro em: IA / CRM / IA + CRM**, porque quase sempre é a soma
dos dois: o CRM registra o lead errado (ou não registra) e a IA responde em cima disso.

Ordem: mais recente em cima. Ao fechar uma ocorrência, marque `Resolvido em AAAA-MM-DD` no título.

---

## 2026-12-02 20:36 — Lead do anúncio caiu em oportunidade antiga e a IA não respondeu

| | |
|---|---|
| Lead | Junior Brey — +55 47 9128-5040 |
| Veículo pedido | Mitsubishi **Pajero TR4** |
| Origem real | Anúncio do Instagram (Meta) — "Esta conversa foi iniciada em um anúncio na Meta" |
| Canal | WhatsApp Business (web) |
| **Erro em** | **IA + CRM** |

**O que o cliente mandou (20:36):** "Olá, gostaria de mais informações sobre a Pajero TR4, por favor."

**O que aconteceu:**
1. A IA **não respondeu**. A última mensagem da conversa é a do cliente; só saiu a saudação automática do WhatsApp ("Oi! Como podemos ajudar?").
2. No CRM, filtrando pelo telefone `4791285040` → **"Nenhum resultado encontrado"**. O telefone não está pesquisável no lead.
3. Filtrando por `brey` → **1 resultado**, mas é uma oportunidade antiga: *"Proposta para o carro usado FORD ECOSPORT 1.6 FREESTYLE 16V FLEX 4P MANUAL 2014"*, lead Junior Brey, origem **WebMotors**.
4. A mensagem sobre a Pajero TR4 foi parar **dentro dessa oportunidade da EcoSport**, carimbada 02/12/2026 20:36:23 — logo abaixo do bloco de descrição da EcoSport, com o mesmo horário.

**O que era esperado:** nova oportunidade, veículo Pajero TR4, origem Instagram/Meta, telefone preenchido e pesquisável, e resposta da IA.

**Suspeita a investigar:** o casamento do lead está sendo feito **só pelo nome/contato do WhatsApp**, reaproveitando a oportunidade aberta mais antiga em vez de abrir uma nova pela origem e pelo veículo do anúncio. Se a IA lê o veículo da oportunidade, ela recebeu "EcoSport" enquanto o cliente perguntou da Pajero — o que também explicaria o silêncio.

**Evidências:** print do WhatsApp Web (conversa Junior Brey - TR4) · print do filtro `4791285040` sem resultado · print da oportunidade da EcoSport com a mensagem da Pajero dentro.

---

## 2026-12-03 00:03 — Lead do anúncio não foi criado e não foi atendido

| | |
|---|---|
| Lead | Alle Milchevsky ("HRV preto") |
| Veículo pedido | **Honda HR-V LX 1.8** |
| Origem real | Anúncio do Instagram (Meta) |
| Canal | WhatsApp Business (celular) |
| **Erro em** | **IA + CRM** |

**O que o cliente mandou (00:03):** "Olá, gostaria de mais informações sobre o HONDA HR-V LX 1.8, por favor."

**O que aconteceu:**
1. Saiu só a **saudação automática de fora de horário** às 00:17 (a mensagem padrão da loja, com o horário de atendimento). Nenhuma resposta da IA.
2. Até as 10:23 do dia seguinte — já dentro do horário comercial (abre 08:30) — a conversa continuava **sem resposta**.
3. No CRM, filtrando por `Milch` → **1 resultado**, e é outra pessoa: *"Corolla XEI - placa BZR3H95"*, lead Gilmar Milcheski, finalizado, sem retorno. **O lead do Alle não existe no CRM.**

**O que era esperado:** oportunidade criada no CRM (veículo HR-V LX 1.8, origem Instagram/Meta) e atendimento da IA — na chegada ou, no mínimo, na abertura do expediente.

**Suspeita a investigar:** mensagem recebida **fora do horário comercial** não gera lead nem entra na fila da IA; quando o expediente abre, nada é reprocessado.

**Evidências:** print do WhatsApp (Alle Milchevsky - HRV preto, 00:03 e 00:17) · print do filtro `Milch` no CRM.

---

## Em aberto — descrição completa do veículo repetida a cada imagem

**Erro em: IA**

**O que acontece:** ao enviar as fotos do veículo, a IA manda o **bloco inteiro de descrição junto de cada imagem** — itens de série, conforto, tecnologia, desempenho e acessórios, mais endereço, telefone, WhatsApp e site da loja. Se são 10 fotos, o cliente recebe 10 vezes o mesmo texto.

**Por que é problema:** do lado do lead a conversa fica ilegível e com cara de robô travado — "completamente fora do normal", nas palavras de quem viu. Também polui as Interações da oportunidade no CRM.

**O que era esperado:** o bloco de descrição **uma vez só** (na primeira mensagem ou depois do álbum de fotos); as imagens seguintes sem legenda ou com uma legenda curta.

**Evidência:** print das Interações da oportunidade, com o bloco completo (ITENS DE SÉRIE → CONFORTO → TECNOLOGIA → DESEMPENHO E ACESSÓRIOS → dados da loja).

**Falta levantar:** print da conversa no WhatsApp mostrando a repetição e a quantidade de fotos enviadas.

---

## Modelo para a próxima ocorrência

```markdown
## AAAA-MM-DD HH:MM — <resumo em uma linha>

| | |
|---|---|
| Lead | <nome> — <telefone> |
| Veículo pedido | <veículo> |
| Origem real | <anúncio Meta / WebMotors / OLX / orgânico> |
| Canal | <WhatsApp / Instagram / Messenger> |
| **Erro em** | **IA / CRM / IA + CRM** |

**O que o cliente mandou (HH:MM):** "<mensagem>"

**O que aconteceu:** <passo a passo, com horários e o que o CRM mostra>

**O que era esperado:** <comportamento correto>

**Suspeita a investigar:** <hipótese, se houver>

**Evidências:** <prints>
```

### O que sempre anexar
- Telefone do lead e **print do filtro por telefone no CRM** (mostra se o lead existe e se está pesquisável).
- Horário exato da mensagem do cliente e da resposta (ou da falta dela).
- Origem da conversa (anúncio Meta, portal, orgânico) — é o que costuma mudar o resultado.
- Print das Interações da oportunidade, que é onde dá para ver o que a IA realmente enviou.
