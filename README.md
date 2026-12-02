# EA FC 27: Tracker e Auxiliar do Modo Carreira

> **English summary.** A web app that reads the closed binary **career save of EA SPORTS FC 27 (PC)** and turns it into a
> full career dashboard, plus an **AI assistant coach** that answers with your own squad's data. There is no public
> documentation of the save format: it was **reverse-engineered** (an `FBCHUNKS` container with one zstd frame, **2 t3db
> databases** and **80 binary modules**) by diffing saves taken before and after known in-game events. The whole parser
> is pure **TypeScript running in a Web Worker in the browser**, so the ~16 MB save never leaves the user's machine and a
> free Vercel plan is enough (its functions cap request bodies at 4.5 MB). A ~20 KB snapshot is kept in **IndexedDB**:
> no database, no storage costs. Player names and photos come from EA's public ratings API through a cached Next.js
> route (with a SoFIFA fallback). The assistant uses **Gemini with automatic fallback to Groq**, picks the newest model
> of each family at runtime, and can read screenshots of in-game negotiations. Built with **Next.js 15, React 19,
> Tailwind CSS 4, Vitest** and GitHub Actions, developed together with AI coding agents.

---

## Que problema resolve

O Modo Carreira guarda tudo num arquivo binário fechado (`CmMgrC…`, ~16 MB) e espalha as informações em dezenas de
menus. Para quem joga várias temporadas, três coisas faltam:

1. **Ver a carreira inteira num lugar só**: elenco, contratos, moral, lesões, finanças, calendário, tabela, transferências
   do mundo, base e olheiros, com os dados que o próprio save tem (inclusive os que o jogo quase não mostra).
2. **Decidir com base no meu elenco**, não em conselho genérico: *"qual time uso na copa sem desgastar os titulares?"*,
   *"quanto ofereço por esse zagueiro?"*.
3. **Não depender de upload nem de cadastro**: o save é do jogador e não precisa ir para servidor nenhum.

O app lê o save **no navegador**, mostra tudo em telas inspiradas no CM Tracker e tem um **auxiliar com IA** que recebe
um resumo da carreira como contexto.

## Funcionalidades

- **Leitura do save no navegador**: arraste o `CmMgrC…` e em poucos segundos o painel aparece. Várias carreiras e vários
  saves por carreira, com histórico entre eles ("o que mudou desde o último save").
- **Início** com ~40 cards em 9 seções: visão geral, elenco, lesões e suspensões, transferências e contratos,
  competições, clube e finanças, técnico e diretoria, base e olheiros, mundo. Cada card tem a gaveta **"Ver tudo"** com a
  versão completa (calendário mensal, mercado, artilharia, finanças, objetivos da diretoria…).
- **Elenco** em lista ou cartas, agrupado por setor, com papel no elenco, OVR/POT, valor, salário, contrato, forma e a
  escalação atual no campinho.
- **Página do jogador**: atributos por grupo, radar, nota em cada posição, PlayStyles, Roles, crescimento previsto por
  idade e estatísticas da carreira.
- **Base** (jogadores da academia e olheiros), **Troféus** (competições, situação e campeões) e **Scout** com o banco de
  ~18 mil jogadores do jogo: filtros por posição, idade, OVR, potencial, valor, contrato e liga, além de abas de times e
  técnicos.
- **Scout rápida com IA**: você descreve o jogador ("lateral esquerdo rápido até 23 anos e €5 mi") e a IA devolve só os
  filtros em JSON, aplicados localmente sobre o banco.
- **Auxiliar** (chat): escalações por competição, rodízio, táticas com instruções do FC 27, valores de negociação e
  renovação. Aceita **prints das telas do jogo** e lê os números com um modelo de visão.
- **Dica do auxiliar** na Home, gerada por regras locais (sem gastar IA): promessas sem minutos, salários fora da curva,
  contratos acabando.

## Arquitetura

### Contêineres (C4 nível 2)

```mermaid
C4Container
  title EA FC 27 Tracker — contêineres
  Person(user, "Jogador", "Joga o Modo Carreira no PC e envia o save")

  System_Boundary(browser, "Navegador do usuário") {
    Container(ui, "Front-end", "Next.js App Router, React 19, Tailwind 4", "Home, Elenco, Base, Troféus, Scout, Jogador, Auxiliar")
    Container(worker, "Leitor do save", "Web Worker, TypeScript + fzstd", "Contêiner, bancos t3db, 24 módulos decodificados")
    ContainerDb(idb, "IndexedDB", "idb-keyval", "Resumos (~20 KB) de cada save, por carreira")
  }

  System_Boundary(vercel, "Vercel (Hobby)") {
    Container(apiEa, "app/api/ea", "Route Handler", "Nomes, fotos, escudos, PlayStyles e países; cache de 7 dias")
    Container(apiAi, "app/api/ai", "Route Handler", "Auxiliar: Gemini com fallback para Groq; chaves só aqui")
  }

  System_Ext(ea, "API de ratings da EA", "~18 mil jogadores do FC 27")
  System_Ext(sofifa, "SoFIFA", "Nome de quem não está na base da EA")
  System_Ext(llm, "Gemini / Groq", "LLMs nos planos gratuitos")

  Rel(user, ui, "Arrasta o save")
  Rel(ui, worker, "Arquivo (16 MB)", "postMessage")
  Rel(worker, idb, "Resumo da carreira")
  Rel(ui, apiEa, "IDs dos jogadores", "HTTPS")
  Rel(ui, apiAi, "Pergunta + contexto da carreira", "HTTPS")
  Rel(apiEa, ea, "Lista paginada", "HTTPS")
  Rel(apiEa, sofifa, "Título da página", "HTTPS")
  Rel(apiAi, llm, "Chat / visão", "HTTPS")
```

### Fluxo de dados (save → resumo → telas e IA)

```mermaid
flowchart LR
  S[CmMgrC… ~16 MB] --> C[Contêiner FBCHUNKS<br/>TOC de 80 módulos]
  C --> Z[Frame zstd<br/>blob ~17 MB]
  Z --> DB[2 bancos t3db<br/>41 tabelas]
  Z --> M[Módulos binários<br/>fcem, fitm, trfm, tfnm, pllm…]
  DB --> K[Calibração FC 27<br/>IDs, datas, contratos]
  K --> N[Snapshot da carreira ~20 KB]
  M --> N
  N --> I[(IndexedDB)]
  I --> UI[Home, Elenco, Scout,<br/>Jogador, Troféus]
  I --> CTX[Contexto compacto<br/>para a IA]
  CTX --> AI[Auxiliar<br/>Gemini → Groq]
  EA[API da EA / SoFIFA] -->|nomes e fotos| UI
```

O parser e as regras de carreira ficam em `src/lib` como **funções puras**, sem React nem DOM, o que permite rodar o mesmo
código no Web Worker, no Node (testes e `npm run inspect`) e conferir cada módulo contra saves reais.

## Engenharia reversa do save

Não existe documentação pública do save do FC 27. O caminho foi:

- **Contêiner**: cabeçalho `FBCHUNKS` + nome do slot + um chunk `BNRY…LTLE` com a tabela de **80 módulos** (tag de 4
  bytes invertida + offset). Depois, **um único frame zstd** sem dicionário com todo o conteúdo
  (`src/lib/save/container.ts`).
- **Bancos t3db**: dois bancos dentro do blob, o da carreira (17 tabelas: táticas, olheiros, base, notas por jogo…) e o
  "banco principal" do jogo (players, teams, teamplayerlinks, manager, leagues…). Os nomes de tabelas e campos vêm da meta
  do FC 26, que é compatível; as diferenças do FC 27 viraram correções explícitas em `src/lib/save/calibrate.ts`
  (IDs gravados como `real + 1`, contrato como `ano − 2000`).
- **Módulos**: cada um foi decifrado comparando **saves de antes e depois** de um evento conhecido (um jogo, uma
  renovação, uma contratação) e conferindo com o que o jogo mostra na tela. Cada arquivo em `src/lib/save/modules/` traz
  no comentário o caso real usado para validar (ex.: Haaland com 27 gols em 35 jogos na temporada passada).
- **Inventário** do que já foi decodificado, do que é provável e do que falta:
  [`docs/inventario-save.md`](docs/inventario-save.md).

| Exemplo de módulo | O que tem |
|---|---|
| `fcem` | Tabelas de todas as competições, todos os jogos (data, hora, placar) e estatísticas por jogador |
| `fitm` / `susm` | Condição física, lesões (tipo, gravidade, volta) e suspensões |
| `trfm` / `lnsm` | Transferências com valor e salário, empréstimos do mundo com opção de compra |
| `tfnm` / `budm` | Orçamento, gastos, movimentações e orçamento de todos os clubes da IA |
| `pllm` / `plfm` / `dovm` | Moral, forma (últimas 10 notas) e OVR dinâmico de cada jogador |
| `mhrm` / `jbom` | Currículo do técnico e segurança no cargo dos técnicos do mundo |
| `socm` / `emlm` | Feed de notícias (time da semana, jogador do mês) e caixa de e-mails |

## Auxiliar com IA

- `src/lib/ai/context.ts` transforma o resumo da carreira num texto compacto (alguns milhares de tokens): clube,
  objetivos da diretoria, tabela, próximos jogos, elenco com atributos, forma e condição física.
- `app/api/ai` chama o **Gemini** primeiro e cai para o **Groq** se der erro, timeout ou limite.
- Os provedores aposentam modelos com frequência, então a rota **lista os modelos disponíveis em tempo real** e escolhe o
  mais novo de cada família, em vez de nomes fixos (`GEMINI_MODEL` e `GROQ_MODEL` permitem forçar).
- Respostas em Markdown com tabelas (escalação, calendário, negociação) e sempre com um "Próximo passo".
- A **Scout rápida** usa um modo em que a IA só devolve filtros em JSON, validados e aplicados localmente.

## Stack

| Camada | Tecnologia | Por quê |
|---|---|---|
| Framework | **Next.js 15** (App Router), **React 19**, **TypeScript** | um projeto só para a UI e as 2 rotas de servidor |
| UI | **Tailwind CSS 4**, `react-markdown` + `remark-gfm` | iterar tela a tela; respostas da IA com tabelas |
| Leitura do save | TypeScript puro + `fzstd` em **Web Worker** | roda no navegador e no Node, sem travar a tela |
| Persistência | **IndexedDB** (`idb-keyval`) | sem banco, sem custo, o save fica com o usuário |
| Dados externos | API de ratings da EA, SoFIFA | o save guarda IDs, não nomes nem fotos |
| IA | **Gemini** + **Groq** (fetch direto) | planos gratuitos, com fallback automático |
| Testes e CI | **Vitest**, `tsc`, GitHub Actions | saves sintéticos sempre; saves reais quando existem |
| Hospedagem | **Vercel** Hobby | grátis, deploy a cada push |

## Privacidade e segurança

- **O save não sai do computador**: é lido no navegador e só o resumo fica no IndexedDB. Não há banco de dados nem
  armazenamento de arquivos no servidor.
- **Saves nunca entram no repositório**: `saves/`, `*.sav` e `CmMgrC*` estão no `.gitignore`.
- **Chaves de IA só no servidor** (`GEMINI_API_KEY`, `GROQ_API_KEY` nas variáveis de ambiente da Vercel); o navegador
  nunca as vê.
- **Site fechado**: o deploy tem *Vercel Authentication*, então ninguém de fora gasta a cota das chaves.
- **Poucas chamadas a terceiros**: a rota da EA guarda a lista inteira em cache por 7 dias e devolve só os IDs pedidos;
  o SoFIFA é consultado em lotes pequenos e o resultado fica no navegador por 30 dias.

## Testes

```
npm test
 Test Files  6 passed | 1 skipped (7)
      Tests  16 passed | 12 skipped (28)
```

Os testes sintéticos montam saves mínimos em memória e cobrem o contêiner, o t3db e as regras de carreira (posições,
roles, crescimento por idade, Scout rápida, Markdown da IA, leitura do título do SoFIFA). Os testes com **saves reais**
(`test/real-saves.test.ts`) procuram arquivos em `./saves` ou em `FC27_SAVES_DIR` e conferem números conhecidos de cada
carreira; sem saves, são pulados (por isso aparecem como *skipped* no CI). O GitHub Actions roda `typecheck` e `test` em
cada push e PR.

## Processo de engenharia

O projeto foi feito em fases curtas, cada uma em um PR (28 até aqui), desenvolvidas junto com agentes de IA:

| PRs | Entrega |
|---|---|
| #1 | Leitor do save em TypeScript (contêiner, zstd, t3db, calibração) com testes |
| #2 a #3 | App Next.js, upload no navegador, primeira Home e rota de nomes da EA |
| #4 a #8 | Módulos decodificados por diferença entre saves: calendário, lesões, transferências, finanças, moral, prêmios |
| #9 a #17 | Telas: Elenco, Base, Troféus, gavetas "Ver tudo", página do jogador, Scout, PlayStyles e Roles |
| #18 a #23 | Auxiliar com IA: chat com o save, fallback Gemini → Groq, modelos escolhidos em tempo real |
| #24 a #27 | Nomes pelo SoFIFA, Scout rápida com IA, crescimento e estatísticas da carreira |

Decisões que vieram de problemas reais: ler o save no navegador por causa do limite de 4,5 MB das funções gratuitas;
escolher o modelo da IA em tempo real depois que dois modelos fixos foram desativados no meio do projeto; buscar nomes no
SoFIFA para os ~1.500 jogadores de OVR baixo que não estão na base da EA.

## Rodando localmente

Pré-requisitos: Node.js 20+ e npm. Não precisa de banco nem de conta em serviço nenhum; as chaves de IA são opcionais.

```bash
npm ci
cp .env.example .env.local   # opcional: GEMINI_API_KEY / GROQ_API_KEY para o Auxiliar
npm run dev                  # http://localhost:3000, arraste o save CmMgrC… na tela
```

O save fica em `C:\Users\<você>\Documents\EA SPORTS FC 27\settings` (arquivos que começam com `CmMgrC`).

| Variável | Obrigatória | Descrição |
|---|---|---|
| `GEMINI_API_KEY` | não | Chave do Google AI Studio (Auxiliar, provedor principal) |
| `GROQ_API_KEY` | não | Chave do Groq (fallback e leitura de prints) |
| `GEMINI_MODEL` / `GROQ_MODEL` / `GROQ_VISION_MODEL` | não | Força modelos específicos em vez do mais novo disponível |
| `FC27_SAVES_DIR` | não | Pasta com saves reais para os testes (padrão `./saves`) |

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes (`vitest run`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run inspect -- ./saves/CmMgrC…` | Resumo de um save no terminal (clube, elenco, tabela) |
| `node scripts/screenshots.cjs <save> docs/screenshots` | Refaz os prints deste README com o app rodando em `localhost:3000` (Playwright) |

## Deploy (Vercel)

1. Importe o repositório na Vercel (framework Next.js).
2. Cadastre `GEMINI_API_KEY` e `GROQ_API_KEY` em *Settings → Environment Variables*.
3. Ligue *Deployment Protection → Vercel Authentication* para o site não ficar aberto.

Como pausar, voltar e mostrar a alguém: [`docs/ligar-desligar.md`](docs/ligar-desligar.md).

## Screenshots

Capturadas com um save real de carreira do **Bologna** (Serie A, temporada 26/27, dezembro de 2026), rodando o app localmente.

| Início | Calendário ("Ver tudo") |
|---|---|
| ![Início com dica do auxiliar, calendário, próximo jogo e posição na liga](docs/screenshots/inicio.png) | ![Gaveta do calendário da temporada com os jogos do mês](docs/screenshots/gaveta-ver-tudo.png) |

| Elenco | Página do jogador |
|---|---|
| ![Elenco agrupado por setor com OVR, potencial, valor, salário, contrato e escalação](docs/screenshots/elenco.png) | ![Atributos, radar, nota por posição e dados de contrato do jogador](docs/screenshots/jogador.png) |

| Scout | Auxiliar |
|---|---|
| ![Scout com filtros sobre o banco de jogadores do jogo](docs/screenshots/scout.png) | ![Chat do auxiliar técnico com IA](docs/screenshots/auxiliar.png) |

| Base | Troféus |
|---|---|
| ![Jogadores da base e olheiros](docs/screenshots/base.png) | ![Competições da temporada, situação e campeões](docs/screenshots/trofeus.png) |

<details><summary>No celular</summary>

<img src="docs/screenshots/inicio-celular.png" alt="Início no celular" width="390">

</details>

## Roadmap e documentação

- Decodificar os módulos que ainda faltam e dar card aos que já são lidos ([inventário](docs/inventario-save.md)).
- Comparar temporadas e a evolução de cada jogador entre saves.
- Auxiliar com memória da carreira e sugestões antes de cada janela de transferências.
- [Inventário do save](docs/inventario-save.md) · [Ligar e desligar o deploy](docs/ligar-desligar.md)

Projeto pessoal, feito para uso próprio e como estudo de engenharia reversa, front-end e integração com LLMs. Não é
afiliado à EA nem ao CM Tracker.
