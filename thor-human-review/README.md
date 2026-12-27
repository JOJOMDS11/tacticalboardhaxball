# THOR — integração offline de avaliações

Branch local independente thor-human-review-integration. Esta cópia foi criada a partir do protótipo anterior e de um adaptador para o formato de amostras HBR2 disponível localmente. A cópia local do HBR2 não continha metadados Git. Não houve acesso ao VPS.

## Arquitetura

- adapters/players.mjs identifica jogadores por partida, equipe e ID explícito. Camisa, nome e função exigem cadastro explícito da partida. IDs ausentes, ambiguidades e posições não informadas permanecem desconhecidos.
- adapters/hbr2-replay.mjs recebe a janela da jogada em stateSamples. A posse vem dos campos de posse registrados nas amostras. Eventos adicionais exigem registros fornecidos pelo chamador com origem e janela correspondentes.
- O extrator existente extractTechniqueEvents pode ser fornecido. Seus resultados são inferências de trajetória, sem frame exato, e permanecem separados dos fatos de replay.
- review/ interpreta comentários por regras locais em português, compara notas e afirmações e grava revisões e relatórios versionados em diretório local.
- analyze.mjs recebe um arquivo JSON e um diretório de saída local. O terceiro argumento opcional aponta para o módulo existente hbr2-technical-learning.mjs. Apenas o extrator é chamado.

## Entrada

O JSON deve conter row com sourceReplayId, matchIndex e stateSamples, missionId, playId, startIndex, endIndex, roster opcional, recordedEvents opcional, reviews e decision opcional. Os índices delimitam a janela de amostras de forma inclusiva. Cada revisão precisa de missionId, playId, reviewerId, rating e comment. As notas são boa, mais_ou_menos e ruim.

O roster opcional contém matchKey, team, playerId, jersey, role e name. As funções reconhecidas são GK, atacante e defensor. Um registro de evento opcional contém sourceReplayId, matchIndex, origin igual a recorded_event, id, kind, value booleano e frame ou sampleIndex. O chamador precisa conferir a origem desses registros. Referências nas avaliações associam kind ao ID de evidência.

## Validação

Execute `node --test thor-human-review/review/interpret.test.mjs thor-human-review/tests/integration.test.mjs` a partir da raiz do repositório. Para executar também o teste com o extrator original, defina HBR2_EXTRACTOR_MODULE com o caminho local do módulo. Os testes usam amostras sintéticas no formato HBR2.

## Limitações

Não há integração com um serviço ativo ou interface pública. O protótipo não autentica identidades e não garante isolamento de acesso entre avaliadores. Os testes de autorização solicitados permanecem pendentes. Não usar dados privados de avaliadores neste protótipo.

A análise linguística é limitada a padrões explícitos. O adaptador não comprova automaticamente a qualidade tática, a intenção de um jogador ou uma conclusão neural. A união de companheiros e adversários refere-se à janela, podendo incluir substituições. O relatório precisa de revisão humana quando não houver vínculo temporal ou evidência suficiente.

O armazenamento local conserva revisões, mas exige política de backup para retenção permanente. A implementação não acessa pesos, missão, física ou treinamento.
