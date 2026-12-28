# Relatório HBR2 — 2026-12-27

**Modelo:** hbr2-2026-12-27-e039fea93b
**Partidas independentes aceitas:** 42
**Arquivos de replay registrados:** 14
**Confiança geral:** amostra_ainda_pequena

## O que apareceu nos dados

### Passes — confiança média

- tabelinha / devolução: 20 evidência(s)
- terceiro homem: 4 evidência(s)
- passe em profundidade: 0 evidência(s) — ainda sem evidência explícita
- virada de jogo: 0 evidência(s) — ainda sem evidência explícita
- passe sob pressão: 8 evidência(s)

### Finalizações — confiança baixa

- finalização de primeira: 0 evidência(s) — ainda sem evidência explícita
- finalização forte: 0 evidência(s) — ainda sem evidência explícita
- finalização colocada: 0 evidência(s) — ainda sem evidência explícita
- finalização cruzada: 0 evidência(s) — ainda sem evidência explícita
- finalização após domínio: 0 evidência(s) — ainda sem evidência explícita

### Goleiro — confiança baixa

- posicionamento: 0 evidência(s) — ainda sem evidência explícita
- antecipação: 0 evidência(s) — ainda sem evidência explícita
- deslocamento lateral: 0 evidência(s) — ainda sem evidência explícita
- defesa / bloqueio: 0 evidência(s) — ainda sem evidência explícita
- saída do gol: 0 evidência(s) — ainda sem evidência explícita

### Movimentação — confiança média

- corrida sem bola: 356 evidência(s)
- apoio: 12721 evidência(s)
- atração de pressão: 528 evidência(s)
- cobertura: 0 evidência(s) — ainda sem evidência explícita

## Aprendizado técnico aplicado ao gerador

- Modelo técnico: carregado pelo gerador
- Eventos técnicos rotulados: 11528; partidas independentes: 44; partidas de validação: 8
- Acurácia de validação: 73.0%; balanceada: 71.4%
- Meta de 80% comprovada: NÃO
- O modelo técnico apenas prioriza opções; toda jogada ainda precisa passar pela simulação e validação Bazinga.
## Comparação com o modelo aprovado anteriormente

- Novas evidências: 1
- Evidências que aumentaram: 5
- Evidências que diminuíram: 0
- passes.terceiro homem: 0 → 4 (+4)
- movement.apoio: 2292 → 12721 (+10429)
- movement.atração de pressão: 62 → 528 (+466)
- movement.corrida sem bola: 58 → 356 (+298)
- passes.passe sob pressão: 2 → 8 (+6)
- passes.tabelinha / devolução: 4 → 20 (+16)

## Teste comparativo do gerador

- Resultado: **sem_melhora_comprovada**
- Soluções válidas: 6/6 → 6/6
- Média de passes: 2.833 → 2.833
- Jogadas com 2+ passes: 100.0% → 100.0%
- Participação dos 3 atacantes: 100.0% → 100.0%
- Diversidade de categorias: 5 → 5
- Cenários que usaram orientação técnica: 0.0% → 100.0%

**Pode ser aprovado:** NÃO — mantenha o modelo ativo


## Autoavaliação do THOR

**Minha leitura dos dados:**
Encontrei novas evidências táticas mensuráveis em relação à referência anterior.
- passes.terceiro homem: 0 → 4 (+4).
- movement.apoio: 2292 → 12721 (+10429).
- movement.atração de pressão: 62 → 528 (+466).
- movement.corrida sem bola: 58 → 356 (+298).
- passes.passe sob pressão: 2 → 8 (+6).
- passes.tabelinha / devolução: 4 → 20 (+16).

**O que mostrou sinal positivo no playtest:**
- Soluções válidas: 6/6 → 6/6.
- Média de passes por jogada: 2,833 → 2,833.
- Média de movimentações: 4,833 → 5,000.
- Diversidade de categorias: 5 → 5.
- Uso de orientação técnica: 0,0% → 100,0%.
- Participação dos três atacantes: 100,0% → 100,0%.
- Nos pares de mesmo índice, 4/6 cenários repetiram exatamente o fingerprint da referência; isso ainda não comprova a meta de 85% de jogadas originais.
- Índice composto do benchmark: 0,983 → 0,983.

**Conclusão:** estes resultados são sinais de playtest, não uma melhora tática comprovada. Não recomendo promover este candidato; o modelo ativo deve permanecer protegido.

**O que ainda me limita:**
- Base tática: 42/50 partidas independentes aceitas (8 ainda faltam para a referência inicial).
- Modelo técnico: acurácia 73,0%, balanceada 71,4%; partidas de validação: 8/10.
- Meta técnica de 80% comprovada: não.
- Ainda preciso de evidências explícitas de terceiro homem, passe em profundidade, virada de jogo, finalizações, goleiro e cobertura.

**Próximo foco:** ampliar a amostra com partidas distintas, validar em partidas inteiras separadas do treino e aumentar a diversidade real dos cenários. Campo e física Bazinga x3 permanecem inalterados.

## Limites e transparência

- Ausência de evidência não significa que a jogada nunca ocorreu; significa que a memória disponível não trouxe uma contagem identificável.
- A classificação de chute forte, de primeira ou colocado depende de eventos/telemetria explícitos no conhecimento de origem.
- A confiança depende de partidas independentes aceitas, não da quantidade de estados extraídos de poucas partidas.
- O teste do gerador é uma comparação automatizada pequena; a aprovação final continua humana.
- O campo e a física Bazinga não são alterados por este ciclo.
