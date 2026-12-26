# Missão operacional HBR2 — aprendizagem, auditoria e Desafios JOJO

**Versão:** 1.0  
**Data da especificação:** 25/12/2026  
**Fuso de operação:** `America/Sao_Paulo` (Brasília)  
**Estado:** contrato de execução para implementar no worker HBR2. Este documento não é, por si só, código executável: o worker precisa carregá-lo ou implementar as regras equivalentes antes de afirmar que estão ativas.

## 1. Objetivo principal

Fazer a IA aprender padrões ofensivos que realmente conduzem a gol e usar esse conhecimento para criar desafios originais, variados e solucionáveis no jogo JOJO Haxball.

A pergunta central do aprendizado é: **dada uma situação inicial e uma sequência de ações, existe uma maneira realista de construir a jogada e marcar gol usando o simulador e a física oficiais do Bazinga x3?**

Não transformar o projeto em uma enciclopédia de eventos do futebol. Não é necessário classificar toda falta, assistência, desarme ou erro como objetivo independente. Registrar somente os eventos e estados necessários para reconhecer ataques que terminaram em gol, ataques que não chegaram ao gol, ações ofensivas e a validade física da sequência.

## 2. Regras invioláveis

1. O campo e a física do desafio continuam sendo os oficiais de `BAZINGA.hbs`, nome de estádio Futsal x3 by Bazinga/HaxMaps, dimensões 620 × 270 e times com exatamente 3 jogadores vermelhos e 3 azuis.
2. Não trocar o mapa, não redimensionar o campo, não alterar aceleração, damping, massas, raios, colisões, paredes, gols ou outros parâmetros corretos do Bazinga para facilitar a geração.
3. Replay de outro mapa pode, no máximo, inspirar um princípio abstrato quando isso for seguro; não pode fornecer física, geometria ou posições diretamente para o desafio Bazinga.
4. A IA aprende princípios e relações entre jogadores, bola, espaço e tempo. Não copia partidas inteiras nem sequências completas.
5. Proveniência de cada cenário precisa ser auditável: pelo menos 85% `original_synthetic` e no máximo 15% `replay_inspired_adapted`. A porcentagem deve ser calculada sobre cenários publicados, não apenas sobre candidatos tentados.
6. Todo cenário publicado precisa ter pelo menos uma sequência completa que termine em gol quando executada no motor validado com a defesa ativa. Predição neural, confiança do modelo ou chegada à zona de perigo não substituem a simulação de gol.
7. Não publicar cenário sem solução confirmada. Não inventar checkpoint, métrica, replay, peso ou resultado para preencher lacunas.

## 3. Fase inicial de aprendizagem — 48 horas

Na ativação desta missão, gravar um timestamp imutável `learningStartedAt` e calcular `initialLearningUntil = learningStartedAt + 48h`. Reinícios do processo não podem zerar o relógio.

Durante as primeiras 48 horas:

- Priorizar coleta, validação, ingestão, análise e aprendizagem de replays aceitos.
- Processar lotes pequenos e checkpoints recuperáveis. Não carregar todo o histórico na RAM.
- Não publicar desafios diários feitos com dados ainda não validados.
- Continuar coletando replays enquanto houver capacidade segura no VPS.
- Não parar nem reiniciar serviços de produção sem necessidade.
- Manter relatório de progresso e falhas, sem apresentar quantidade de estados como se fosse quantidade de partidas independentes.

O Desafio Diário começa na primeira virada de 00:00 (horário de Brasília) que ocorrer após as 48 horas iniciais. A partir daí, a geração diária é executada antes da virada e a publicação ocorre precisamente às 00:00.

## 4. Dados e treinamento

### 4.1 Entrada aceita

- Somente partidas simultâneas 3 contra 3 no Futsal x3 oficial do Bazinga/HaxMaps, dimensões 620 × 270.
- Verificar cabeçalho HBR2, integridade, hash, match, roster, estádio e estados válidos.
- Descartar ou colocar em quarentena partidas incompatíveis, incompletas ou corrompidas. Nunca misturar essas partidas ao treino Bazinga.
- Anonimizar identificadores, nicks e quaisquer dados pessoais antes de criar exemplos publicáveis.

### 4.2 Aprendizagem focada em gol

- Identificar ataques que terminam em gol e sequências ofensivas que não conseguem marcar.
- Aprender relações temporais e espaciais entre deslocamentos, passes, recepções, proteção da bola, abertura de linha e finalização, somente quando esses dados forem observáveis no replay.
- Não usar rótulos fracos como prova de inteligência tática. Informar claramente quais rótulos são inferidos e quais são confirmados pelo resultado real do replay.
- Separar treino e teste por **partida completa**, nunca espalhar estados da mesma partida entre treino e teste.
- Informar quantidade de replays, partidas únicas, exemplos, gols observados, ataques negativos e partidas inteiras reservadas para teste.
- Usar aproximadamente 50 partidas distintas como referência inicial para avaliação de generalização. Quatro ou cinco replays não justificam alegar que o modelo aprendeu futebol de forma robusta.
- Reportar precisão/recall para os resultados relacionados a gol, taxa de cenários que passam pela física e desempenho em partidas não vistas. Acurácia isolada não basta.

### 4.3 Limites do VPS

- Preservar os limites atuais dos serviços: lotes pequenos, concorrência limitada, checkpoint frequente e sem duas tarefas pesadas simultâneas.
- Não exceder os limites de memória/CPU configurados pelo systemd (referência atual do agente: MemoryMax 420 MiB e CPUQuota 80%).
- O coletor TheHax e o analisador HBR2 devem compartilhar a fila de maneira idempotente: cada replay tem hash e estado de processamento; falhas podem ser retomadas sem duplicar exemplos.
- Se faltar memória, reduzir lote/concorrência e adiar treino, nunca consumir a memória dos serviços em produção.

### 4.4 Tema técnico paralelo — chute e passe

Além do aprendizado tático normal, a Neural mantém uma segunda cabeça de aprendizado dedicada à execução técnica de passes e finalizações. Ela aprende em paralelo, usando os mesmos replays aceitos, sem substituir nem pausar o modelo tático.

Para cada evento com dados suficientes, registrar:
- velocidade e direção da bola antes do contato;
- velocidade do jogador, orientação do corpo (ângulo observado quando disponível; caso contrário, estimativa pela movimentação, marcada como estimada);
- contato relativo à orientação do corpo, sem inventar anatomia que o replay não registra;
- velocidade e direção da bola depois do contato;
- chute de primeira versus chute após domínio/controle;
- alvo/linha de trajetória, pressão defensiva e distância/tempo de alcance do goleiro.

O avaliador da execução é separado da rede que aprende. Ele classifica como **boa**, **neutra**, **ruim** ou **desconhecida**:
- Passe bom exige recepção de companheiro e vantagem mensurável (progressão ou alívio de pressão). Interceptação ou ausência de recepção confirmada não pode virar passe bom.
- Chute bom depende da trajetória, direção, velocidade, alvo, bloqueio e possibilidade real de alcance do goleiro. Gol sozinho não prova execução boa; defesa sozinha não prova execução ruim.
- O nível do goleiro/adversário é contexto. Se não houver observações suficientes para estimar alcance/reação, marcar a dificuldade como desconhecida, nunca inventar que o adversário era bom ou ruim.
- Eventos ambíguos ficam fora do treino supervisionado e entram na contagem de desconhecidos/rejeitados.

Construir uma biblioteca por família de técnica: passe/chute, primeira bola ou após controle, zona de contato estimada, orientação e zona-alvo. Guardar tentativas, boas/neutras/ruins, taxa observada e intervalo de confiança de 95%. Só considerar uma família comparável depois de pelo menos 30 tentativas; manter exploração para descobrir técnicas ainda pouco testadas.

A meta de **80%** significa acurácia e balanced accuracy de pelo menos 0,80 na classificação da qualidade de execução, medida em partidas inteiras que não entraram no treino. Exigir pelo menos 50 partidas distintas, 10 partidas reservadas à validação, 1.000 eventos rotulados e 100 eventos de validação. Até cumprir todos os requisitos, o estado é `in_progress`; não declarar 80% atingido. Isso mede concordância com o avaliador independente baseado em regras, não 80% de chutes convertidos em gol.

O runtime experimental deve permitir registrar orientação manual do corpo e zona de contato como variáveis de treino. Zona de contato é uma referência relativa/experimental, não uma mudança de potência, massa, aceleração ou qualquer parâmetro da física Bazinga.

### 4.5 Retorno exato da etapa

Antes de cada ordem simulada, salvar estado real do campo, desenho, etapa, vidas, contadores, planos e histórico de edição. Em caso de falha, permitir voltar exatamente ao estado anterior à ordem escolhida, com duas opções: preservar o desenho ou limpar o desenho/ordem daquela etapa. A bancada administrativa testa etapas 1, 2 e 3 e o ponto de falha, sem conceder pontos nem alterar o campo/física.

## 5. Plano de jogada: ações dinâmicas

O número de movimentos e passes não é fixo por categoria, template ou dificuldade.

- A própria IA escolhe quantos movimentos e quantos passes cada jogada exige.
- Exemplos possíveis (não são presets nem limites): um movimento e dois passes; cinco movimentos e três passes; vários movimentos sem passe.
- A única contagem fixa definida pelo produto é **uma finalização/chute por desafio**, ao fim da sequência ofensiva.
- As ações precisam formar uma sequência ordenada e coerente: jogador, posição/alvo, momento, deslocamento da bola, recepção, próxima posse e finalização.
- Não impor limites de gameplay como “sempre três movimentos” ou “sempre um passe”. Um limite computacional interno pode interromper uma busca que exceda o orçamento seguro, mas nesse caso o candidato deve ser rejeitado ou a busca continuada em lote posterior; nunca truncar silenciosamente uma jogada e publicá-la como válida.
- A representação de runtime deve suportar uma lista ordenada de ações (por exemplo, `actions[]` com `move`, `pass` e `shoot`) e manter compatibilidade temporária com os campos antigos.
- O motor atual V13 ainda usa `mv[3]`, `k` e `f`, e o solver antigo explora no máximo três etapas. Isso é uma incompatibilidade conhecida a resolver antes de prometer sequências arbitrárias. Não esconder essa limitação.

## 6. Validação obrigatória no motor Bazinga

Para cada candidato:

1. Carregar posições iniciais válidas para 3 atacantes, 3 defensores e bola.
2. Executar a sequência no simulador oficial, com defesa e goleiro ativos.
3. Medir cada deslocamento, rotação, contato com a bola, trajetória de passe, recepção e chute.
4. Confirmar que não há passe “mentiroso” (por exemplo, alvo calculado para posição antiga de um receptor que corre), recepção impossível, bola que atravessa obstáculo, chute incompatível ou gol que só ocorre em simulação sem defesa.
5. Repetir a sequência a partir do mesmo estado para comprovar reprodutibilidade.
6. Aprovar somente quando a bola efetivamente entrar no gol sob a física validada.
7. Guardar semente, hash do estado inicial, plano de ações, versão do HTML/motor, resultado da simulação e motivo de rejeição.

Se o solver não encontrar gol, o cenário não é publicado. Continuar a busca com novos candidatos ou marcar falha de geração e alertar; não transformar “solução não confirmada” em desafio jogável.

## 7. Auditoria contínua do HTML do Desafio

O HBR2 deve ter uma etapa separada de auditoria técnica, em modo inicialmente somente leitura:

- Ler `public/desafio-v13.html`, `robo-replays/desafio-v13.html`, `BAZINGA.hbs` e `public/assets/challenge-stadium.json`.
- Confirmar que os dois HTMLs espelhados têm o mesmo hash.
- Extrair parâmetros da física e compará-los com a referência oficial e o motor Haxball.
- Executar os testes automatizados do desafio em navegador isolado. A página tem interface de teste por `?challengeE2E=1`, e o teste base está em `scripts/test-challenge-inline-browser.mjs`.
- Testar condução, passe em alvo parado, passe para receptor em movimento, interceptação azul, rotação e chute, colisão, paredes e gol.
- Para cada defeito, gerar relatório com: hipótese, cenário reproduzível, estado inicial, ação executada, resultado esperado, resultado observado, evidência/log, severidade e correção mínima proposta.
- Exemplo de relatório: “o alvo do passe é calculado usando a posição inicial do companheiro; quando ele corre durante o voo da bola, a trajetória deixa de encontrá-lo”.
- A IA pode recomendar correções, inclusive no cálculo de trajetória, mas não pode alterar automaticamente os parâmetros oficiais do Bazinga. Alterações ao motor precisam preservar a física de referência, passar pelos testes de regressão e ficar em patch separado e revisável.
- Uma recomendação não é uma correção aplicada. Registrar claramente os dois estados.

## 8. Desafio Diário — exatamente cinco replays por dia

### 8.1 Geração/publicação

- Gerar **exatamente 5 desafios únicos por dia**, compartilhados por todos os jogadores.
- Gerar um único pacote de cinco desafios. Fácil e Difícil usam os mesmos cinco replays: não gerar dez.
- Gerar e validar o pacote antes da virada. Publicar de forma atômica às **00:00:00 em `America/Sao_Paulo`**.
- Usar uma chave diária `YYYY-MM-DD` no fuso de Brasília e uma chave de idempotência para impedir publicação duplicada após reinício.
- Cada pacote contém data, versão do motor, hash dos cinco cenários, origem (85/15), dificuldade, plano de ações e prova de validação física.
- O sistema só marca o dia como publicado depois de confirmar os cinco desafios. Não publicar pacote parcial nem cenário não validado.
- Se faltar cenário válido, registrar falha, continuar novas tentativas dentro do orçamento e alertar. Nunca preencher com cenário impossível apenas para cumprir horário.

### 8.2 Fluxo do jogador

- Substituir a seleção antiga “Desafio 1, 2, 3, 4, 5” por um botão **“Iniciar desafios de hoje”**.
- O jogador escolhe Fácil ou Difícil e joga os cinco em sequência.
- Errar um desafio concede zero naquele desafio, mas não encerra a sequência: o jogador segue para o próximo.
- Depois do quinto, mostrar pontuação, aproveitamento e posição no ranking.
- Uma conta Google deve recuperar histórico, tentativas e pontuações em dispositivos diferentes. O nome público do ranking é o apelido escolhido pelo jogador; e-mail e identificador Google nunca aparecem publicamente.
- Um jogador pode iniciar apenas uma tentativa diária a cada 24 horas. O servidor grava a conclusão e aplica `nextAvailableAt = completedAt + 24h`; o bloqueio não pode depender apenas do relógio/localStorage do navegador.
- O jogador escolhe a modalidade antes de iniciar; não pode fazer uma tentativa em Fácil e outra em Difícil no mesmo período de 24 horas.

### 8.3 Pontuação Fácil

- Sem limite de tempo.
- Cada desafio resolvido corretamente: **100 pontos**.
- Erro: **0 pontos**.
- Cinco desafios; máximo de **500 pontos**.

### 8.4 Pontuação Difícil

- **90 segundos por desafio**.
- Acerto: 100 pontos base + bônus de velocidade.
- Bônus: `round(50 × segundos_restantes / 90)`, com segundos restantes limitados a 0–90.
- Pontos por acerto: de 100 a 150.
- Erro ou tempo esgotado: **0 pontos**.
- Cinco desafios; máximo de **750 pontos**.
- O cronômetro é validado no servidor sempre que possível, com início/fim e resultado associados ao ID do desafio e à tentativa.

### 8.5 Rankings e tags

- Dois rankings diários separados: Fácil e Difícil.
- **PRIME:** os 3% melhores daquele ranking diário (arredondar para cima, mínimo de um jogador elegível; tratar empates com regra consistente).
- **GOATS:** pontuação normalizada de pelo menos 80% do máximo, quando não estiver no grupo PRIME.
- **MEDIANO:** pelo menos 40% e abaixo de 80% do máximo, quando não PRIME/GOATS.
- **BAGER:** abaixo de 40% do máximo.
- Normalizar pela pontuação máxima da modalidade para comparar faixas. Não misturar pontos brutos de Fácil e Difícil.

## 9. Modo Infinito

O Modo Infinito é um projeto de variedade mais exigente e tem uma trilha de aprendizagem/validação de aproximadamente **30 dias**. Isso não deve bloquear o Desafio Diário após as primeiras 48 horas.

### 9.1 Regras de jogo

- Sem limite predefinido de desafios por run.
- Cada acerto permite avançar ao próximo cenário.
- Um erro encerra a run.
- O ranking considera principalmente a maior sequência de desafios resolvidos; usar tempo como critério secundário e documentado.
- O sistema aumenta gradualmente o desafio conforme a profundidade da run, por exemplo com mais pressão defensiva, menos espaço útil ou decisões mais exigentes. A progressão deve ser medida e nunca tornar a solução impossível.
- Não criar categorias fixas que obriguem sempre a repetir a mesma jogada. A IA decide a estrutura e o número de movimentos/passagens de cada cenário.

### 9.2 Memória individual e anti-repetição

- Cada conta tem histórico persistente de todos os cenários já apresentados em cada run.
- Criar uma assinatura do cenário que considere estado inicial normalizado, posse, posições relativas, sequência de ações e resultado; não confiar somente em ID aleatório.
- Não reapresentar à mesma conta uma assinatura já usada. Também detectar quase-duplicatas (espelhamento, pequenos deslocamentos aleatórios ou mesma sequência tática com posições cosméticas).
- Antes de servir um novo cenário, comparar com o histórico individual. Gerar outro se for repetido ou muito parecido.
- Se um usuário não tiver histórico Google, manter a melhor persistência local disponível e convidar a vincular a conta; não associar históricos de contas diferentes.
- O objetivo é “quase nunca repetir” para o mesmo jogador, não prometer variedade infinita matemática com um conjunto finito.

### 9.3 Critérios de prontidão

O período aproximado de 30 dias é uma meta de maturação, não uma liberação automática por calendário. Só habilitar publicamente quando houver:
- variedade demonstrada em partidas e cenários independentes;
- geração de sequências dinâmicas sem os limites antigos de `mv[3]`/duas ações;
- validação de gol no motor Bazinga para cada cenário;
- histórico individual e detecção de quase-duplicatas testados;
- testes de carga e persistência sem exceder limites do VPS.

## 10. Arquitetura de publicação e persistência

- Pacote diário recomendado: `daily/YYYY-MM-DD.json` com exatamente cinco cenários; artefato separado do pool infinito.
- Pool infinito pode ser gerado sob demanda e persistido por fingerprint; não conta como um dos cinco cenários diários.
- Google OAuth identifica conta e vincula histórico; ranking e cooldown são autoridade do servidor.
- Não aceitar score, tempo restante, cenário concluído ou profundidade enviados livremente pelo navegador sem verificação de propriedade e consistência. Usar IDs de run, IDs de cenário, sequência assinada/validada e proteção contra replay de requests.
- Publicação deve ser atômica: escrever artefato temporário, validar JSON/hash/proveniência, publicar e então marcar o dia como completo.
- Se `HBR2_GITHUB_TOKEN` não estiver disponível, não fingir publicação. Guardar o estado local e reportar claramente “treino concluído; publicação pendente”.

## 11. Estado conhecido do projeto em 25/12/2026

Estes pontos são limitações/observações existentes, não metas já concluídas:

- O worker `/opt/jojo-hbr2-agent/worker/hbr2-tactical-agent.mjs` e parte do pacote neural estão instalados no VPS e não estão integralmente versionados no repositório principal. Um arquivo Markdown no GitHub não altera o comportamento deles até ser instalado/carregado pelo worker.
- O coletor `robo-replays/robo.js` já separa a coleta do treinamento; o worker consome a fila compartilhada.
- O branch `hbr2-learning` contém um gerador antigo que usa categorias fixas, número máximo de movimentos igual a 3 e cenário com posição inicial. É preciso alinhá-lo ao contrato acima.
- O HTML V13 atual usa a estrutura antiga `mv[3]`, `k` e `f`; o simulador aceita no máximo duas ações de passe/chute e o solver antigo explora até três etapas. É necessário migrar o plano para uma sequência ordenada e variável sem alterar o campo nem a física.
- O relatório versionado de 25/12/2026 mostra 1.354 exemplos derivados de 4 replays, rótulos fracos e aproximadamente 47,8% de acurácia de validação. Isso não é evidência suficiente de generalização.
- O HTML V13 possui testes de navegador para condução, passe direcionado, passe com receptor em movimento, interceptação, movimento seguido de chute e parâmetros físicos. Ampliar a suíte antes de corrigir qualquer comportamento.
- A publicação de pesos depende de credencial disponível no ambiente do servidor; nunca colocar tokens no repositório, em logs públicos ou no chat.

## 12. Ordem de implementação

1. Instalar/carregar esta missão no agente HBR2 e persistir as fases de 48h/30 dias sem reset por restart.
2. Auditar o HTML e estabelecer baseline de testes da física Bazinga.
3. Corrigir ingestão, rótulos focados em gol e avaliação com separação por partida.
4. Migrar o formato de plano para lista variável de ações e o simulador/solver para executar toda a sequência.
5. Criar o validador de gol e a rejeição estrita de cenários sem solução.
6. Construir pacote diário compartilhado de cinco cenários e publicar às 00:00 de Brasília.
7. Implementar tentativa única por 24h, pontuação, Fácil/Difícil, rankings diários e tags.
8. Evoluir o Modo Infinito com memória por conta, anti-repetição e progressão; habilitar após critérios de prontidão.
9. Executar regressões desktop/mobile, teste de API, persistência, segurança, carga e publicação de ponta a ponta.

## 13. Relatório obrigatório de cada ciclo

Cada ciclo deve registrar:

- horário local e UTC, fase de aprendizagem e tempo restante;
- replays novos, replays aceitos/rejeitados e partidas únicas;
- gols e sequências ofensivas positivas/negativas usados no aprendizado;
- exemplos de treino/teste separados por partida;
- métricas por partida não vista, nunca somente linhas/estados;
- versão/hash do HTML, Bazinga e motor;
- falhas de auditoria com reprodução e sugestão;
- candidatos gerados, rejeitados e validados por gol;
- proporção real 85/15 dos cenários;
- pacote diário (0/5 até 5/5), chave da data, horário e commit de publicação;
- status do Modo Infinito e taxa de repetição por jogador;
- memória/CPU utilizadas, fila pendente e erros.

**Não declarar “IA pronta” porque o processo está ativo, porque houve muitas amostras ou porque foi escrito um arquivo. Declarar cada capacidade como não iniciada, em desenvolvimento, testada ou publicada, com evidência.**
