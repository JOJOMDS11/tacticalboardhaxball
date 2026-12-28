# Avaliação humana do THOR

Página: `/hbr2-avaliacao.html` (link na Central HBR2, `/hbr2-modelos.html`),
seguindo o design escuro/roxo existente da Central. A bifurcação A/B é sistema separado, em `/hbr2-bifurcacao.html` (ver `docs/thor-bifurcacao.md`), com o mesmo login.

## O que faz

- Jogada: **boa / mais ou menos / ruim** + **1 a 5 estrelas** (sinal
  numérico candidato para aprendizado futuro) + aspectos (passes,
  finalização, posicionamento, movimentação, tática, cobertura,
  oportunidades, decisão, resultado).
- Jogador: **bom / neutro / ruim** + 1 a 5 estrelas, só para jogadores
  cadastrados na jogada com `playerKey` explícito. Identidade, camisa e
  função nunca são inventadas.
- Texto livre preservado integralmente, com interpretação por regras
  locais (`thor-human-review/review/interpret.mjs`, reaproveitado do
  protótipo do PR #75): observações, motivos, hipótese × fato × opinião e
  confronto com evidências do replay quando existem. Interpretação
  automática não é verdade comprovada.
- Até 5 avaliadores independentes (`avaliador-1` jojos/proprietário,
  `avaliador-2` kun, `avaliador-3/4/5` opcionais com senha própria),
  sessões assinadas no servidor, histórico
  próprio, mesmo lance avaliável pelos dois sem sobrescrever, divergências
  preservadas. Nenhum nome/e-mail é gravado nos registros.
- Histórico imutável por revisão (append-only): corrigir cria revisão
  nova; não existe rota de apagar/sobrescrever.
- Relatório (`GET /api/thor-review/report`): comparação entre avaliadores,
  divergência humano × THOR, temas recorrentes, sinal numérico médio de
  estrelas por jogada/jogador e **candidatos** de conhecimento.
  `trainingAuthorized: false`, `modelTouched: false` sempre: nada altera
  modelo ativo, missão v14, física ou `tactical-knowledge.json`, e nenhum
  treino começa sozinho. Aplicar candidato exige aprovação explícita do
  proprietário fora deste fluxo.

## Configuração (Netlify, variáveis privadas — nunca no código)

Em Site settings → Environment variables, criar:

- `THOR_REVIEW_PASSWORD_1` — senha do avaliador 1 (proprietário), 12+ caracteres.
- `THOR_REVIEW_PASSWORD_2` — senha do avaliador 2 (kun), diferente da 1.
- `THOR_REVIEW_PASSWORD_3/4/5` — opcionais, avaliadores 3–5 (12+ caracteres, todas distintas).
- `THOR_REVIEW_SESSION_SECRET` — segredo aleatório de 32+ caracteres.

Sem as obrigatórias (1, 2 e segredo), a API responde 503 e nada abre. A senha compartilhada antiga
da Central (`HBR2_DASHBOARD_PASSWORD`) não identifica avaliadores e não é
usada aqui.

## Onde ficam os registros

Netlify Blobs, store privado `thor-human-review` (fora do site público e
fora do Git): `plays/<hash>/<versão>.json` e
`reviews/<hash>/<avaliador>/<revisão>.json`, criados com `onlyIfNew`.
Rotinas de limpeza/sincronização do repo não tocam esse store.

## Cadastrar jogadas e consultar pelo THOR

O proprietário cadastra a jogada na própria página (JSON com missionId,
replayId, matchId, playId, frames, players, evidence, thor e samples
opcionais para reproduzir o lance no canvas). O THOR/fluxo de aprendizado
consulta `GET /api/thor-review/report` autenticado, ou os registros no
store privado. Candidatos viram conhecimento só após aprovação do dono.

Ao terminar o replay pela primeira vez, abre popout pra preencher a
resposta (nota 1–5, comentário GK/VL/PV); rever o lance não reabre o
popout e o botão **Avaliar** fica sempre visível pra abrir manualmente.

## Testes

`npm run test:thor-human-review` — protótipo reaproveitado + integração,
autorização, isolamento entre avaliadores, sessão adulterada, estrelas e
imutabilidade (store em memória; Blobs só existe no Netlify).

## Desafio diário da memória real do THOR

Auditoria da memória (quem grava / quem consome):

- `tactical-knowledge.json` (`/var/lib/jojo-hbr2-agent/`, só na VPS) é a
  memória tática **agregada** do THOR: motifs e contagens, sem lances
  individuais. Consumida por `worker/hbr2-model-cycle.mjs` e
  `server/rooms-server.js` (somente leitura). Não serve para reconstruir
  uma jogada e nunca é alterada por este fluxo.
- `replay-features.jsonl` (mesma pasta na VPS) é a memória de experiências:
  um registro por partida com `sourceReplayId`, `matchIndex` e
  `stateSamples` (bola, jogadores com id/time/posição, posse). Consumida por
  `worker/hbr2-technical-learning.mjs` e `worker/hbr2-decision-evaluator.mjs`.
  É dela que sai o desafio — nunca de arquivos `.hbr2` de `replays/`.
- No repo só existem derivados agregados publicados (`modelos-desafio/`):
  em 2026-12-27, 44 partidas distintas e 11.528 eventos passe/chute. Lance
  individual reconstruível não está no repo; está na memória da VPS.

Geração (`scripts/generate-thor-daily-challenge.mjs`, somente leitura):
seleciona deterministicamente uma experiência elegível do dia (ponto de
decisão detectável, janela de amostras reais, 6 jogadores identificáveis),
sem repetir experiência já usada e sem reciclar em silêncio. Registro
incompleto é rejeitado com motivo. Persiste
`thor-human-review-challenges/<data>.json` na VPS com escrita exclusiva
(dia anterior nunca é sobrescrito) e registra na API
(`POST /api/thor-review/challenges`, só proprietário, origem
`thor_memory` rastreável obrigatória) quando `THOR_REVIEW_API_URL` e
`THOR_REVIEW_PASSWORD_1` estão no ambiente privado do serviço.

Diário e independente do usuário: timer systemd
`jojo-thor-daily-challenge.timer` (18:00 America/Sao_Paulo, slot oficial-18h; slot teste é manual e separado,
`Persistent=true` — dia perdido por máquina desligada é gerado ao voltar).
Instalar na VPS: `sudo bash deploy/install-thor-daily-challenge.sh`, criar
`/etc/default/jojo-thor-daily-challenge` (0600) com a URL e a senha do
avaliador 1, e gerar o primeiro com
`sudo systemctl start jojo-thor-daily-challenge.service`.

Na página, a tabela de desafios mostra todos os dias, check verde no dia
que o avaliador da sessão já avaliou e botão `+ Info` com as notas
registradas. Sem treino, sem tocar modelo ativo, missão v14, física ou
`tactical-knowledge.json`.
