# Auditoria e limites da integração

## Base disponível

A inspeção usou a cópia local do HBR2 e o protótipo anterior. O caminho /var/tmp/THOR-interpretacao-testbed e a instalação VPS não estavam acessíveis neste ambiente. A cópia local do HBR2 não continha metadados Git. A branch entregue pertence a um repositório local independente.

## Formato observado

worker/hbr2-technical-learning.mjs lê sourceReplayId, matchIndex e stateSamples. As amostras incluem ball, players e campos de posse. Os jogadores podem ter id ou playerId, team, x e y. O extrator estima eventos de passe e chute a partir da trajetória e produz actorKey e julgamento. Não fornece índice de frame no evento retornado. A função findGoalkeeper estima um defensor pela posição. O adaptador não usa essa estimativa como identidade confirmada de GK.

src/replay/active-roster.js usa playerTime e IDs quando disponíveis, com fallback de nomes e listas de equipe. Essa informação não comprova camisa ou função tática. O adaptador exige roster explícito para esses campos e restringe os jogadores à janela selecionada.

worker/hbr2-decision-evaluator.mjs recebe anotações com eventId, matchId, reviewerId, decisionQuality e executionQuality. O script scripts/run-hbr2-decision-audit.mjs lê caminhos opcionais de anotações e predições e grava resumos em decision-audit e models/data/understanding. O novo diário usa um formato separado. A conversão das duas notas antigas para uma nota única exige decisão do responsável.

## Pontos de integração propostos

O adaptador pode receber uma linha de replay e a janela exata da jogada. A seleção da janela e o vínculo com a missão precisam vir de registros verificáveis. A posse é lida da amostra. Outros eventos precisam de registros explícitos com proveniência. Os proxies do extrator permanecem identificados como inferências.

O diário de avaliações e o diário de análises são locais e independentes dos dados ativos. Uma integração futura poderá consumir relatórios versionados. O ciclo V2 não foi executado nem alterado.

## Pendências

Não foi implementada autenticação, interface multiusuário ou autorização de acesso. A arquitetura de autenticação instalada não foi validada. O diário offline não oferece isolamento de leitura entre avaliadores. Os testes de permissões permanecem pendentes e dados privados não devem ser usados neste protótipo.

Os testes usam amostras sintéticas no formato local e o extrator HBR2 existente. Falta validar com replays reais autorizados, eventos vinculados a frames, roster real e usuários autenticados. A interpretação linguística usa padrões locais e exige revisão quando o texto é ambíguo. Não há treinamento ou inferência neural nesta integração.

Nenhum deploy, merge, publicação, sincronização ou serviço foi executado.
