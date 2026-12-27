# Avaliação humana do THOR

Página: `/hbr2-avaliacao.html` (link na Central HBR2, `/hbr2-modelos.html`),
seguindo o design escuro/roxo existente da Central. Não é bifurcação A/B.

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
- Dois avaliadores independentes (`avaliador-1` proprietário,
  `avaliador-2` convidado), sessões assinadas no servidor, histórico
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
- `THOR_REVIEW_PASSWORD_2` — senha do avaliador 2 (convidado), diferente da 1.
- `THOR_REVIEW_SESSION_SECRET` — segredo aleatório de 32+ caracteres.

Sem as três, a API responde 503 e nada abre. A senha compartilhada antiga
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

## Testes

`npm run test:thor-human-review` — protótipo reaproveitado + integração,
autorização, isolamento entre avaliadores, sessão adulterada, estrelas e
imutabilidade (store em memória; Blobs só existe no Netlify).
