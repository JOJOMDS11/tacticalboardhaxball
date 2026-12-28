# Bifurcação A/B do THOR (plano base)

Página própria: `/hbr2-bifurcacao.html`, com link na Central HBR2
(`/hbr2-modelos.html`) e na avaliação humana, mesmo login individual.
É sistema separado da avaliação humana, dos desafios normais e do diário
das 18h — os quatro coexistem sem se confundir.

## Regras fechadas com o João

- **3 bifurcações por dia** (secundárias; avaliação humana é a principal,
  5 lances/dia): 1 decisão com a bola, 1 de movimentação sem bola e
  1 defensiva, a partir de experiências reais da memória do THOR
  (`replay-features.jsonl` na VPS). Nada de `.hbr2` local, fixture ou lance
  inventado; sem candidato suficiente numa categoria, a geração para e avisa.
- **2 por maior dúvida + 1 sorteada**: sorteia-se uma vaga da cota e, dentro
  da categoria dela, o candidato ao acaso. Só a sorteada mede evolução
  (se fossem todas por dúvida, o acerto ficaria perto de 50% mesmo
  melhorando) e ela **nunca treina**. Qual é a sorteada só aparece depois
  do voto confirmado.
- **Um jogador muda**: A e B partem do mesmo estado real, mesma versão do
  controlador e mesmas sementes (aleatório pareado por tick/jogador/ação).
  Os seis jogadores decidem autonomamente a cada estado; o ramo termina em
  gol, posse controlada do adversário ou 8 segundos.
- **Repetições**: mede-se o tempo de um par piloto e escolhem-se 30–100
  repetições por ramo em baixa prioridade (Nice/IO idle, CPUQuota). A
  variação entre repetições é só no comando (jitter de alvo e atraso de
  reação), nunca na física. Mostra-se a execução do desfecho mais frequente.
- **Voto**: escolha em rascunho pode trocar; o **resumo das 3** é conferido
  antes de confirmar; confirmado, o resumo vira registro imutável (hash das
  3 escolhas), os votos travam e só aí aparecem, embaixo de cada ramo, a
  melhor opção pelo controlador e o porquê, estatísticas e qual era a
  sorteada. Cada ramo tem play próprio. Conjunto legado de 5 já gerado é
  **teste fora do treino** e não mede evolução.
- **Física do motor**: chute/passe com impulso fixo 7,5 e giro do portador
  de no máximo 0,16 rad/tick com a bola em contato; bola solta com colisão
  varrida, sem atravessar disco. A e B diferentes são garantidos na geração
  e validados na API; candidato idêntico é descartado.
- **Popout**: quando o replay termina pela primeira vez, abre o popout pra
  preencher a resposta. Rever o lance não reabre o popout; o botão
  **Avaliar** fica sempre visível pra abrir manualmente. Vale também na
  página de avaliação humana.
- **Até 5 avaliadores independentes** (1 jojos/owner, 2 kun, 3–5 opcionais
  com senha própria). Registros guardam só ID interno, nunca nome/e-mail.
- **Absorção diária às 04:00 America/Sao_Paulo, sem esperar 50 votos** (sorteada fora): módulo de
  preferência próprio, separado dos rótulos técnicos. Modelo ativo só muda
  com aprovação do João; aprovar aqui não aplica nada sozinho.
- **Métricas** na página: concordância entre avaliadores (pares, unânime,
  kappa), acerto do THOR contra os votos (geral/categoria/modo de seleção),
  evolução só pela sorteada, pendentes por avaliador e divergência
  interpretada dos comentários (GK/VL/PV + vermelho/azul resolvidos;
  contradição factual separada de opinião divergente). Escopo anti-vazamento:
  itens que o solicitante já votou; pendentes são só contagens.

## Controlador (honestidade)

O repo não tinha controlador pros seis jogadores — o motor de desafios só
roteiriza atacantes contra defensores. O `thor-controller-heuristic-v1`
deste pacote é o primeiro controlador: heurístico, determinístico por
semente, com as constantes de física do Bazinga x3 já usadas no motor
(jogador raio 15, aceleração 0,11, damping 0,96; bola raio 6,25, damping
0,99, impulso 7,5; campo 550×240). Não é a rede neural, não treina nada e
não toca modelo ativo, missão v14, física oficial nem
`tactical-knowledge.json`. A "dúvida" é entropia das notas heurísticas das
opções A/B, não probabilidade calibrada da rede.

## Persistência

- Conjuntos do dia: VPS `thor-bifurcations/<data>.json` (escrita exclusiva)
  + store privado da API (`bifurcations/<data>.json`, `onlyIfNew`).
- Votos: store privado da API com snapshot completo (estado inicial,
  comandos, sementes, versões do motor/controlador), sincronizados pra VPS
  (`thor-bifurcation-votes/`, append-only) e pro **repositório privado de
  dados** (nunca a main do site) por `scripts/sync-thor-bifurcation-votes.mjs`
  a cada 15 min, com confirmação de publicação (HEAD remoto conferido)
  antes do ack. Falhou, tenta de novo; voto nunca é apagado nem sobrescrito
  (arquivo existente diferente é erro).
- Limpeza: só candidatos não votados e vídeos regeneráveis após 30 dias
  podem sair; votos, resumos e conhecimento estão fora de qualquer remoção
  (trava testada em `cleanupCandidates`). Auditoria somente leitura da
  limpeza atual: `node scripts/sync-thor-bifurcation-votes.mjs --audit-cleanup`.

## Configuração

Netlify (variáveis privadas): `THOR_REVIEW_PASSWORD_1` (jojos),
`THOR_REVIEW_PASSWORD_2` (kun), opcionais `THOR_REVIEW_PASSWORD_3/4/5`
(12+ caracteres, todas distintas) e `THOR_REVIEW_SESSION_SECRET` (32+).

VPS: extrair o zip, `sudo bash deploy/install-thor-bifurcation.sh`
(geração 18:05 America/Sao_Paulo Persistent, sync a cada 15 min), config em
`/etc/default/jojo-thor-daily-challenge` (0600) com `THOR_REVIEW_API_URL` e
`THOR_REVIEW_PASSWORD_1`; repo privado opcional com `THOR_VOTES_REPO_DIR` +
`THOR_VOTES_REPO_PRIVATE_CONFIRMED=1` (clone já autenticado na VPS, fora do
home por causa do `ProtectHome` do serviço, ou ajustar `ReadWritePaths`).

Gerar hoje agora: `sudo systemctl start jojo-thor-bifurcation.service`.

## Testes

`npm run test:thor-human-review` inclui `thor-human-review/tests/bifurcation.test.mjs`
(17 itens: cota, sorteada, um jogador/seis autônomos, repetições, API e
sigilo pré-voto, resumo imutável, voto travado, 5 avaliadores, métricas,
divergência, candidato de 50, persistência/limpeza, popout e regressão
nota 1–5/GK-VL-PV/foco).

## Absorção diária 04:00 e adm (27/12/2026)

- Timer `jojo-thor-absorption.timer` às **04:00 America/Sao_Paulo**
  (Persistent=true) roda `scripts/absorb-thor-learning.mjs` na VPS, que
  chama `POST /api/thor-review/absorption/run` como adm. Todo voto novo
  de avaliação humana + bifurcação (sorteada fora, legado de teste fora)
  entra no **diário de aprendizado** e num candidato novo, **sem esperar
  50 votos**. Rodar sem voto novo não duplica diário. Modelo ativo só
  muda com aprovação do João.
- **Página de modelos só adm (jojos)**: borda bloqueia kun/demais
  avaliadores em `/hbr2-modelos.html` (403) e as rotas `/admin/*` e
  `/absorption*` são 403 pra guest. Adm vê avaliações do kun só nos
  lances/itens em que o próprio jojos já votou.
- **Criar avaliador na página de modelos** (nome + senha, limite 5 no
  total): senha guardada só como hash PBKDF2-SHA256 no servidor, nunca
  texto puro nem devolvida. Adm ativa/desativa; desativado perde login
  e sessão. Novo avaliador entra escolhendo o acesso (slot) dele na
  tela de login da avaliação. Adm (jojos) não pode ser desativado.
- Modelos sem preflight CORS: fetch sem headers customizados pro
  raw/API do GitHub, fallback raw -> mesmo domínio -> API, erro claro.

## Prioridade da coleção curada (28/12/2026)

Os replays de time/seleção do ingest (`source: "ingest-rar"` na memória,
49 arquivos / 122 partidas / 345.447 amostras) furam a fila: avaliação
humana (5/dia) e bifurcação (3/dia, dúvida e sorteada) escolhem lances
curados antes da memória antiga, enquanto houver curado elegível não usado.
A sorteada continua só medindo, nunca treina. Dias já gerados e votos não
mudam. No aprendizado técnico do modelo, o formato curado (players em
array, equipes 1/2) agora é lido e entra com peso 2 no treino (validação
sem peso, por partida inteira); a leitura da memória é em streaming.
`scripts/thor-curated-priority.mjs` carimba a contagem em
`thor-curated-priority.json` sem reprocessar replay.

## Mecânicas: extrapolation 200, fake shot, OS, parede/trave (28/12/2026)

- **Extrapolation**: quem joga geralmente usa **extra 200** (200 ms =
  12 ticks): enxerga o jogo previsto à frente, reage antes no rebote de
  parede/trave e no passe de primeira, mas pode ser enganado por fake
  shot e mudança de direção. Não muda a física nem o estado real, e o
  valor de cada jogador **não fica no replay** (200 é o típico, não medida).
- **Na simulação** o extra entra como **percepção**: os agentes decidem
  olhando o estado previsto 200 ms à frente (com rebote de parede/trave
  na previsão, uma vez por tick pra não pesar na VPS); a física
  autoritativa continua a mesma. Simulação declara
  `perception.extrapolationMs=200`.
- **Fake shot**: apertar o chute antes da bola chegar; na tela de quem
  tem extra alto parece que chutou, no estado real a bola não saiu.
  **Não confirmável pelo replay** (sem input e sem a tela de ninguém);
  o detector só marca candidato indireto de confiança baixa (defensor
  mordeu sem a bola sair), rotulado, nunca verdade nem treino.
- **Uso de cliente/OS**: não observável no replay; não inferir, não
  acusar, não treinar em cima.
- **Parede/trave**: observáveis nas posições — rebote na parede lateral,
  rebote na trave e drible usando a parede (mesmo jogador antes/depois)
  são detectados nas amostras e entram na narrativa do resumo quando
  acontecem de verdade. Sinais só aparecem depois do voto (sem spoiler).
- Código: `thor-human-review/bifurcation/mechanics.mjs`
  (`thor-mechanics-v1`), ligado em candidatos, simulação e explicação.

## Desafio no celular + diário (28/12/2026)

- Desafio (3 cópias idênticas): no celular o COMO JOGAR compacta, campo
  primeiro, barra de ações fixa embaixo no dedão (sticky + safe-area),
  alvos de toque ≥52px, input 16px sem zoom forçado, paisagem esconde o
  tutorial e limita a altura do campo. Nenhuma regra/física mudou.
- Diário do THOR: absorção das 04:00 escreve em fala normal (o que
  entrou, concordância/divergência, temas dos comentários incluindo
  fake shot/parede/trave/extra, com o limite do replay declarado) e a
  página de modelos pagina o diário de 5 em 5 dias.

## Azul vivo, candidato aprovado, retrucar e revisão na absorção (28/12/2026)
- Desafio JOJO: azul pressiona/cobre/GK acompanha desde o 1º frame
  (carregada e espera inclusas); não vê o passe planejado, atraso de
  percepção só atrasa interceptação, nunca congela. Jogadas de teste:
  `desafio-v24.html?jogadaTeste=1|2|3` (fora do ranking).
- Candidato da absorção traz pesos de preferência; aprovação do João
  vira versão nova (v1, v2…) que influencia a decisão dos próximos
  conjuntos; rollback cria versão nova com pesos anteriores/base.
  Antes×depois medido só nas sorteadas.
- Nota A e B abaixo de 1000: as duas são ruins, escolhida é a menos
  ruim. Gol contra depois do corte de 8s é truncado e declarado.
- Retrucar o THOR só depois do voto; texto entra na absorção 04:00.
- Revisão junto da absorção 04:00 (sem horário separado) confere comentário/retrucada: tinha razão / não tinha /
  não confere; lição citada pós-voto em lance parecido.
