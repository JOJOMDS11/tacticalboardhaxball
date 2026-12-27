# Ciclo diário de modelos táticos HBR2

## Execução

O instalador cria o serviço `jojo-hbr2-model-cycle.service` e o timer `jojo-hbr2-model-cycle.timer`. O timer roda diariamente às 18:00 no fuso `America/Sao_Paulo`, antes da preparação diária de desafios. Cada execução gera o snapshot do modelo e uma nova cópia HTML jogável, numerada e isolada.

O processo lê `/var/lib/jojo-hbr2-agent/tactical-knowledge.json`, cria um snapshot, compara com o modelo ativo, executa um benchmark pequeno usando o motor HBR2 instalado e grava localmente:

`/var/lib/jojo-hbr2-agent/models/AAAA-MM-DD/`

O relatório e os arquivos do candidato são publicados no repositório em `modelos-desafio/AAAA-MM-DD/`. O HTML experimental é publicado em `public/hbr2-desafio/AAAA-MM-DD-vN.html`; `latest.html` aponta para a última versão e `index.html` lista o histórico. O template vem de `public/desafio-v13.html` e é copiado para `/opt/jojo-hbr2-agent/templates/desafio-base.html` na instalação. O HTML oficial nunca é sobrescrito.

## Aprendizagem técnica de chutes e passes

O mesmo serviço diário também executa a trilha técnica, sem criar um segundo treinador ou serviço. A entrada é `/var/lib/jojo-hbr2-agent/replay-features.jsonl` (ou `HBR2_REPLAY_FEATURES_FILE`, se definido no ambiente do serviço). O módulo instalado é `/opt/jojo-hbr2-agent/worker/hbr2-technical-learning.mjs`.

A cada execução, a trilha:
- identifica eventos de chute e passe nos replays Bazinga x3 aceitos;
- separa primeira finalização/toque de execução após domínio;
- mede velocidade e direção de entrada/saída, orientação corporal observada ou estimada, zona relativa de contato, pressão defensiva e posição/alcance do goleiro;
- compara a qualidade técnica por regras independentes; gol ou defesa isolados não definem a qualidade;
- exclui eventos ambíguos e valida por partidas inteiras separadas entre treino e teste;
- só declara a meta de 80% quando há pelo menos 50 partidas distintas, 10 partidas de validação, 1.000 eventos rotulados e 100 eventos de validação, além de acurácia e acurácia balanceada de pelo menos 80%.

Os arquivos locais ficam em `/var/lib/jojo-hbr2-agent/neural/` e em `models/AAAA-MM-DD/technical/`. Os relatórios, modelo técnico e biblioteca agregada são publicados em `modelos-desafio/AAAA-MM-DD/tecnica/`. Replays brutos e identificadores de jogadores não são publicados. Se a entrada ainda não existir, a trilha informa `waiting_for_replay_features` e não interrompe o ciclo tático já existente.

A trilha técnica é conectada ao gerador: quando existe um MLP treinado, o motor calcula os mesmos 16 atributos técnicos para cada opção de passe/chute simulada, consulta as probabilidades de qualidade e prioriza a opção mais promissora. A biblioteca de técnicas só acrescenta peso quando a família tem pelo menos 30 observações. A influência é reduzida conforme o número de partidas independentes; só chega ao peso integral quando a validação atinge a meta de 80% e os requisitos mínimos. Sem modelo utilizável, o gerador mantém o comportamento anterior. O benchmark compara também os resultados com e sem essa orientação.

**Contato e física imutáveis:** o motor chama a resolução original de colisão entre todos os pares de jogadores a cada frame. Dois jogadores não podem ocupar o mesmo espaço: a distância mínima de contato é o dobro do raio de jogador do Bazinga (30 unidades), com separação e resposta de velocidade conforme os parâmetros originais. A suíte testa essa invariável. Nenhuma aprendizagem pode reposicionar jogadores atravessando adversários ou mudar parâmetros físicos.

A trilha técnica é complementar à memória tática; não altera física, dimensões do campo nem promove automaticamente um modelo. A avaliação de 80% é sobre eventos técnicos em partidas separadas, não significa 80% de gols ou de desafios resolvidos.

## HTML experimental diário

- Cada execução cria uma nova versão V1, V2, V3… baseada no HTML oficial e no candidato tático daquele dia.
- A versão experimental chama `POST /api/challenge/hbr2-playtest/scenario`, informando sua própria data. O servidor só atende quando encontra o arquivo de modelo com `status: candidate` e devolve o identificador exato do candidato solicitado.
- O playtest não pede conta, não inicia partidas ranqueadas e não envia pontuação. Os cenários gerados são contados separadamente em `/var/lib/jojo-haxball-rooms/hbr2-playtest/AAAA-MM-DD.json`, sem dados de identidade dos jogadores.
- O resumo chama `GET /api/challenge/hbr2-playtest/summary`, atualiza ao abrir, a cada 30 segundos e após gerar uma jogada. Mostra partidas/replays de origem, evidências por categoria, diferenças para a versão anterior, benchmark e quantidade de jogadas de playtest geradas e únicas.
- A página experimental exige que a resposta confirme data, `modelId` e status `candidate`. Se o VPS estiver com runtime antigo ou não conseguir ler a pasta da versão, ela mostra erro em vez de usar silenciosamente o modelo ativo.
- Jogar a página experimental não promove o modelo. A página oficial continua usando somente `models/active.json`, que muda apenas pelo comando de aprovação.
- A cópia experimental usa a memória tática disponível para influenciar as escolhas e os padrões de geração (apoio, corridas sem bola, tabelinhas e outros motivos observados). Ela não inventa novas leis físicas: campo e parâmetros Bazinga permanecem iguais enquanto não houver telemetria suficiente para comprovar uma relação física diferente.
- Para abrir a central de testes: `https://haxballboard.netlify.app/hbr2-desafio/`. Para abrir diretamente a última cópia: `https://haxballboard.netlify.app/hbr2-desafio/latest.html`.

## Retorno de etapas no Beta

A rotina de checkpoints faz parte do HTML-base `public/desafio-v13.html`, que o instalador copia para `desafio-base.html`; portanto, cada V1/V2/V3 diária recebe o mesmo suporte junto com o restante do motor. O gerador valida esse contrato antes de publicar: se uma cópia antiga do template não trouxer captura pré-movimento, restauração, comandos administrativos, atalhos e fixture de teste, a geração falha explicitamente em vez de publicar uma candidata sem o recurso. A suíte também testa o HTML efetivamente montado pelo gerador.

A Central HBR2 em `/hbr2-modelos.html` possui uma bancada para testar a prévia da candidata. Antes de executar cada ordem, o Beta registra o estado real do campo, a ordem desenhada, posições/velocidades, etapa, vidas, contadores e histórico de desfazer.

Quando uma execução termina em falha, a bancada pode restaurar:
- **Com desenho:** retorna ao estado imediatamente anterior à ordem que falhou, preservando movimentos, passe/chute, alvos e histórico de edição.
- **Tudo limpo:** retorna ao mesmo estado real do campo, mas remove movimentos, ordens e histórico de edição daquela etapa.

O histórico permite escolher especificamente a etapa 1, 2 ou 3. Os atalhos de teste no painel e com o foco dentro do campo são:
- `Alt+1`, `Alt+2`, `Alt+3`: voltar à etapa correspondente com o desenho preservado.
- `Alt+R`: voltar ao ponto da falha mantendo o desenho.
- `Alt+Shift+R`: voltar ao ponto da falha e limpar os desenhos/ordens da etapa.

Esses checkpoints pertencem apenas ao playtest Beta. Não enviam pontuação ao ranking e não alteram o cenário original, o campo nem a física Bazinga.

## Publicação no GitHub

A publicação automática exige um token de acesso ao repositório `JOJOMDS11/tacticalboardhaxball` com permissão de conteúdo de leitura e escrita. O token fica somente no VPS:

`sudo nano /etc/default/jojo-hbr2-model-cycle`

Adicionar a linha `HBR2_GITHUB_TOKEN=...` e manter o arquivo protegido (`chmod 600`). Nunca enviar o token pelo chat.

Depois de configurar o token, executar `sudo systemctl start jojo-hbr2-model-cycle.service`. Se a pasta da data já existir, o comando reaproveita o snapshot sem sobrescrever o histórico e tenta publicar novamente.

## Acompanhar e decidir

Status no VPS:

```bash
sudo -u ubuntu /usr/bin/node /opt/jojo-hbr2-agent/worker/hbr2-model-cycle.mjs status
```

Um candidato só fica elegível quando o benchmark apresenta melhora mensurável e não reduz a taxa de soluções válidas. Para aprovar:

```bash
sudo -u ubuntu /usr/bin/node /opt/jojo-hbr2-agent/worker/hbr2-model-cycle.mjs approve AAAA-MM-DD
```

Se o benchmark não marcar melhora, mas você testar o gerador e decidir manualmente que a versão está melhor, a aprovação humana explícita pode prevalecer:

```bash
sudo -u ubuntu /usr/bin/node /opt/jojo-hbr2-agent/worker/hbr2-model-cycle.mjs approve AAAA-MM-DD --manual
```

O arquivo `aprovacao.json` registra quando esse override manual foi usado.

Para rejeitar:

```bash
sudo -u ubuntu /usr/bin/node /opt/jojo-hbr2-agent/worker/hbr2-model-cycle.mjs reject AAAA-MM-DD "motivo da rejeição"
```

A aprovação atualiza `models/active.json` no VPS, que é o único snapshot que o servidor aceita como modelo ativo. Se o comando de aprovação informar que o GitHub não foi atualizado por falta do token, o VPS já terá atualizado o modelo local; configure o token e execute novamente o serviço diário para sincronizar o `modelos-desafio/active.json`.

## Regras de segurança do aprendizado

- Um candidato nunca é ativado automaticamente.
- Rejeitar ou não aprovar mantém o modelo ativo anterior.
- O relatório separa evidência explícita de ausência de evidência.
- A confiança considera partidas independentes aceitas; estados de uma mesma partida não contam como partidas adicionais.
- O benchmark revalida as soluções e exige exatamente um chute por cenário.
- O processo não modifica o HTML oficial, o campo, os parâmetros ou a física Bazinga; ele apenas cria um HTML experimental separado.
- “Chute de primeira”, força/colocação de chute e ações do goleiro só são relatados como evidência quando a memória de origem contém observações explícitas para esses padrões. O relatório não inventa dados ausentes.

## Sincronização incremental e monitoramento automático

O serviço jojo-hbr2-model-auto-sync.timer verifica a memória tática a cada 10 minutos. Ele **não coleta replays** e não treina continuamente: compara o tactical-knowledge.json local com o checkpoint publicado pelo THOR em hbr2-learning/learning/hbr2-bazinga-x3/knowledge.json, escolhe a fonte Bazinga x3 válida mais completa/recente e compara seu knowledgeHash com a candidata do dia. O checkpoint publicado é usado apenas em memória: o sincronizador nunca grava no tactical-knowledge.json, que pertence ao THOR.

Quando não há mudança, a execução termina sem benchmark, sem publicação e sem alterações. Quando há conhecimento novo:
- cria uma candidata versionada V2, V3... para o mesmo dia, preservando as versões HTML e arquivando os arquivos JSON da candidata anterior;
- recalcula evidências de passe, finalização, goleiro e movimentação a partir da memória atual;
- executa o benchmark comparativo com as mesmas sementes do modelo ativo para medir validade, diversidade, participação dos três atacantes e repetição de fingerprints;
- atualiza versions.json, o resumo do THOR e o HTML mais recente para o Netlify publicar;
- registra models/auto-sync-state.json com partidas aceitas, replays, evidências novas/aumentadas/reduzidas, resultado do benchmark e originalidade observada.

A sincronização recusa regressão nos totais de partidas/replays. Ela nunca modifica models/active.json, nunca inicia treinamento técnico, nunca promove uma candidata e nunca altera campo ou física Bazinga x3. O benchmark só é executado quando o hash da memória muda.

### Instalação/atualização do sincronizador

Após atualizar o repositório no VPS, execute:

sudo bash deploy/install-hbr2-model-cycle.sh

O instalador instala e habilita jojo-hbr2-model-auto-sync.timer. Para conferir:

sudo systemctl list-timers --all jojo-hbr2-model-auto-sync.timer

sudo journalctl -u jojo-hbr2-model-auto-sync.service -n 80 --no-pager

O resumo estruturado fica em /var/lib/jojo-hbr2-agent/models/auto-sync-state.json.
