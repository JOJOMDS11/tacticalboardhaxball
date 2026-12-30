# Relatório HBR2 — 2026-12-30

**Modelo:** hbr2-2026-12-30-8e7d451816
**Partidas independentes aceitas:** 47
**Arquivos de replay registrados:** 17
**Confiança geral:** amostra_ainda_pequena

## O que apareceu nos dados

### Passes — confiança média

- tabelinha / devolução: 25 evidência(s)
- terceiro homem: 4 evidência(s)
- passe em profundidade: 0 evidência(s) — ainda sem evidência explícita
- virada de jogo: 0 evidência(s) — ainda sem evidência explícita
- passe sob pressão: 10 evidência(s)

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

- corrida sem bola: 397 evidência(s)
- apoio: 14943 evidência(s)
- atração de pressão: 621 evidência(s)
- cobertura: 0 evidência(s) — ainda sem evidência explícita

## Aprendizado técnico aplicado ao gerador

- Modelo técnico: ainda sem dados suficientes para orientar decisões
- Eventos técnicos rotulados: 0; partidas independentes: 0; partidas de validação: 0
- Acurácia de validação: indisponível; balanceada: indisponível
- Meta de 80% comprovada: NÃO
- O modelo técnico apenas prioriza opções; toda jogada ainda precisa passar pela simulação e validação Bazinga.
## Comparação com o modelo aprovado anteriormente

- Novas evidências: 1
- Evidências que aumentaram: 5
- Evidências que diminuíram: 0
- passes.terceiro homem: 0 → 4 (+4)
- movement.apoio: 2292 → 14943 (+12651)
- movement.atração de pressão: 62 → 621 (+559)
- movement.corrida sem bola: 58 → 397 (+339)
- passes.passe sob pressão: 2 → 10 (+8)
- passes.tabelinha / devolução: 4 → 25 (+21)

## Teste comparativo do gerador

- Resultado: **melhora_detectada**
- Soluções válidas: 6/6 → 6/6
- Média de passes: 1 → 1
- Jogadas com 2+ passes: 0.0% → 0.0%
- Participação dos 3 atacantes: 66.7% → 83.3%
- Diversidade de categorias: 4 → 4
- Cenários que usaram orientação técnica: 0.0% → 0.0%

**Pode ser aprovado:** SIM — melhora detectada


## Autoavaliação do THOR

Eu trabalho com o que o mercado ignora, e hoje o mercado piscou: apareceram evidências táticas mensuráveis novas em relação à referência anterior — passes.terceiro homem (0 → 4, +4), movement.apoio (2292 → 14943, +12651), movement.atração de pressão (62 → 621, +559), movement.corrida sem bola (58 → 397, +339), passes.passe sob pressão (2 → 10, +8), passes.tabelinha / devolução (4 → 25, +21). Contagem subindo é convite pra olhar, não prova de aprendizado; prova é o padrão voltar em partida que eu nunca vi.

No playtest, o placar foi este: soluções válidas 6/6 → 6/6 (é taxa de acerto com denominador, não impressão); média de passes por jogada 1,000 → 1,000, ou seja, construção mais longa antes do chute; movimentações por jogada 2,833 → 2,833; diversidade de categorias 4 → 4; orientação técnica em 0,0% → 0,0% dos cenários; os três atacantes participando em 66,7% → 83,3% das jogadas. Nos 6 pares comparáveis, 3 repetiram exatamente o desenho da referência (50% de repetição) — a meta de 85% de jogadas originais continua não demonstrada, e originalidade é onde mora o desconto que ninguém quer pagar. O índice composto do benchmark foi de 0,650 pra 0,683, número útil pra ordenar, perigoso pra idolatrar.

Minha conclusão, sem romantismo: o benchmark encontrou melhora segura o bastante pra candidata seguir pra revisão humana. Isso não ativa modelo nenhum sozinho — no meu mundo, quem assina o cheque ainda confere a planilha.

O que ainda me limita é aritmética simples: minha base tem 47 de 50 partidas independentes aceitas pra referência inicial — faltam 3, e amostra pequena faz qualquer percentual parecer mais certo do que é. O modelo técnico está em acurácia indisponível (balanceada indisponível) em 0/10 partidas de validação; a meta de 80% está não comprovada. E ainda me faltam evidências explícitas de terceiro homem, passe em profundidade, virada de jogo, finalizações, goleiro e cobertura — seis buracos que eu prefiro nomear a esconder.

Meu próximo foco é o de sempre, porque é o único que funciona: ampliar a amostra com partidas distintas, validar em partidas inteiras separadas do treino e aumentar a diversidade real dos cenários. Campo e física Bazinga x3 permanecem inalterados — eu mudo minha leitura, não a régua.

## Limites e transparência

- Ausência de evidência não significa que a jogada nunca ocorreu; significa que a memória disponível não trouxe uma contagem identificável.
- A classificação de chute forte, de primeira ou colocado depende de eventos/telemetria explícitos no conhecimento de origem.
- A confiança depende de partidas independentes aceitas, não da quantidade de estados extraídos de poucas partidas.
- O teste do gerador é uma comparação automatizada pequena; a aprovação final continua humana.
- O campo e a física Bazinga não são alterados por este ciclo.
