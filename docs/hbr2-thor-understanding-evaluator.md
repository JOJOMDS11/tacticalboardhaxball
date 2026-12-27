# THOR — avaliador de entendimento tático v1

## Decisão de arquitetura

O avaliador é uma trilha **offline e independente**. Nesta primeira versão ele não entra no ciclo diário, não modifica o modelo ativo, não altera pesos, não controla jogadores, não gera desafios e não altera o Bazinga x3. Ele lê uma cópia dos dados já existentes e grava um relatório separado.

A missão atual de passes continua intacta. O avaliador só deve ser executado como nova etapa depois que a missão atual for encerrada e seu resultado for guardado como baseline.

## O que o THOR já pode aprender inicialmente

O projeto já contém uma trilha técnica que extrai eventos de passe e chute e aplica rótulos derivados de regras. Esses rótulos são **proxies do resultado observado no replay**. Eles ajudam a organizar exemplos bons/neutros/ruins, mas não provam que a decisão foi boa, não revelam a intenção do jogador e não são ground truth humano.

O novo avaliador separa explicitamente:

- **Resultado observado:** o que aconteceu no replay.
- **Execução:** qualidade mecânica do contato, trajetória e recepção; parcialmente observável e ainda precisa de calibração.
- **Decisão:** se a opção escolhida era a melhor entre as opções disponíveis; não pode ser inferida apenas porque o passe chegou, falhou ou terminou em gol.
- **Movimentação coletiva:** apoios e corridas sem bola que podem abrir ou fechar opções; primeiro será medida como evidência espacial, sem atribuir culpa automaticamente.
- **Alternativas:** opções não escolhidas só serão pontuadas depois de simulação contrafactual validada quadro a quadro no motor Bazinga inalterado.

## Como medir “quanto o THOR entende do Haxball”

Não apresentar um percentual inventado. O relatório traz duas medidas diferentes:

1. **Cobertura observável dos domínios (%):** média da cobertura de posse, estrutura espacial, pressão/cobertura, passe, recepção, finalização, goleiro, movimentação sem bola e transições. Cada domínio progride com volume de observações e partidas independentes. Isso mede quanto dos conceitos tem evidência nos dados, não inteligência ou acerto.
2. **Entendimento validado (%):** só pode ser publicado depois de comparar as previsões do THOR com consenso de dois avaliadores humanos em pelo menos 200 decisões de pelo menos 50 partidas independentes. A concordância entre avaliadores deve atingir Cohen kappa >= 0,60 tanto para decisão quanto para execução. O índice final pesa 70% acerto de decisão e 30% acerto de execução.

Antes desses critérios, `verifiedUnderstandingPercent` fica `null` / “ainda não mensurável”. Não converter falta de dados em 0%, 50% ou qualquer estimativa.

## Roteiro

### Fase A — baseline, sem interferir na missão de passes
- Encerrar e preservar os resultados da missão atual.
- Executar `scripts/run-hbr2-decision-audit.mjs` uma vez.
- Guardar `decision-audit/baseline.json` fora da pasta de modelos ativos.
- Conferir se os eventos extraídos correspondem aos replays reais; amostrar manualmente passes, recepções, chutes e transições.

### Fase B — primeiros rótulos humanos
- Selecionar 200–300 decisões de pelo menos 50 partidas, sem misturar estados da mesma partida entre treino e teste.
- Mostrar a cada avaliador um clipe encerrado imediatamente antes da decisão, sem revelar o resultado.
- Dois avaliadores independentes anotam qualidade da decisão e qualidade da execução separadamente: `poor`, `neutral`, `good` ou `unknown`.
- Resolver divergências sem forçar um rótulo quando a evidência for insuficiente.
- Manter um conjunto de teste congelado por partida.

### Fase C — avaliador de alternativas
- Reproduzir primeiro os replays reais quadro a quadro na física oficial.
- No estado anterior à decisão, listar opções realmente alcançáveis: passe, condução, chute ou retenção.
- Para passe, respeitar a mecânica real: o impulso é fixo e depende da direção disco → bola, somado à velocidade prévia da bola. O jogador precisa alcançar o lado correto da bola a tempo.
- Testar pequenas variações de execução e reações plausíveis da defesa. Resultados contrafactuais são estimativas, não replays reais.
- Só chamar uma decisão de ruim quando a alternativa superior superar a incerteza.

### Fase D — aprendizagem controlada
- Treinar um avaliador separado para decisão e outro para execução.
- Treino e validação separados por partida; nenhum frame do mesmo replay pode vazar entre os conjuntos. Cada previsão usada no percentual precisa declarar `evaluationSplit: `holdout`` (ou `heldOut: true`); previsões de treino são descartadas.
- Comparar contra uma regra simples de distância, ângulo e pressão.
- Não permitir que o avaliador altere o THOR executor até passar nos testes humanos e de física.

## Critérios de proteção

- Não mexer na física, dimensões, colisões, velocidades ou geometria do Bazinga x3.
- Não iniciar outra missão nem interromper o ciclo de passes durante a Fase A.
- Não alterar `active.json`, pesos ativos ou gerador nesta etapa.
- Não chamar jogada bem-sucedida de boa decisão automaticamente.
- Não chamar passe incompleto de decisão ruim automaticamente.
- Aceitar `unknown` e `erro compartilhado`.
- Registrar a versão, hashes, partidas independentes, exemplos descartados e motivo de cada exclusão.

## Instalação isolada na VPS

A instalação não inicia treinamento nem prepara uma nova candidata:

`sudo bash deploy/install-hbr2-understanding-audit.sh`

Ela copia apenas o avaliador, o comando e um serviço oneshot manual. Não cria timer e não altera os timers do ciclo atual. O serviço usa o ambiente privado já configurado em `/etc/default/jojo-hbr2-model-cycle`, incluindo a credencial GitHub sem expô-la.

Depois de concluir e preservar a missão atual dos passes, execute manualmente:

`sudo systemctl start jojo-hbr2-understanding-audit.service`

Consulte o relatório com:

`sudo journalctl -u jojo-hbr2-understanding-audit.service -n 60 --no-pager`

## Comando de auditoria

`node scripts/run-hbr2-decision-audit.mjs`

O comando lê `replay-features.jsonl` e grava apenas `decision-audit/baseline.json`. Não inicia treinamento e não altera modelos ativos.
