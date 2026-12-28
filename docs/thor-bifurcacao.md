# Bifurcação A/B do THOR (plano base)

Página própria: `/hbr2-bifurcacao.html`, com link na Central HBR2
(`/hbr2-modelos.html`) e na avaliação humana, mesmo login individual.
É sistema separado da avaliação humana, dos desafios normais e do diário
das 18h — os quatro coexistem sem se confundir.

## Regras fechadas com o João

- **5 bifurcações por dia**: 3 decisões com a bola, 1 de movimentação sem
  bola e 1 defensiva, a partir de experiências reais da memória do THOR
  (`replay-features.jsonl` na VPS). Nada de `.hbr2` local, fixture ou lance
  inventado; sem candidato suficiente numa categoria, a geração para e avisa.
- **4 por maior dúvida + 1 sorteada**: sorteia-se uma vaga da cota e, dentro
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
- **Voto**: escolha em rascunho pode trocar; o **resumo das 5** é conferido
  antes de confirmar; confirmado, o resumo vira registro imutável (hash das
  5 escolhas), os votos travam e só aí aparecem preferência do THOR,
  estatísticas dos ramos e qual era a sorteada.
- **Popout**: quando o replay termina pela primeira vez, abre o popout pra
  preencher a resposta. Rever o lance não reabre o popout; o botão
  **Avaliar** fica sempre visível pra abrir manualmente. Vale também na
  página de avaliação humana.
- **Até 5 avaliadores independentes** (1 jojos/owner, 2 kun, 3–5 opcionais
  com senha própria). Registros guardam só ID interno, nunca nome/e-mail.
- **Candidato a cada 50 votos de treino** (sorteada fora): módulo de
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
(14 itens: cota, sorteada, um jogador/seis autônomos, repetições, API e
sigilo pré-voto, resumo imutável, voto travado, 5 avaliadores, métricas,
divergência, candidato de 50, persistência/limpeza, popout e regressão
nota 1–5/GK-VL-PV/foco).
