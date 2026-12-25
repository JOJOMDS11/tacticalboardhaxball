# HBR2 neural learning — Bazinga x3

O motor de treino está no arquivo `train-neural.mjs`. Ele usa somente estados observados de replays Futsal x3 Bazinga/HaxMaps com roster simultâneo 3v3. GLH/Bazinga pode contribuir para padrões táticos; nenhuma física de replay entra no simulador.

## Replay Watch direto
O ID pedido foi registrado em `replay-queue.json`:
`e31c264d-60f2-424e-8855-84fe43a186d8`.

No host do agente, o pacote de ingestão usa:
`node src/ingest-replay.mjs --replay-id e31c264d-60f2-424e-8855-84fe43a186d8`
Ele baixa pelo protocolo Watch/WS, separa as partidas e só persiste partidas 3v3; outros resultados ficam em quarentena.

## Treinar
```bash
node train-neural.mjs --input /var/lib/jojo-hbr2-agent/replay-features.jsonl --output /var/lib/jojo-hbr2-agent/neural --count 100
```

Gera pesos MLP, relatório de validação e `challenge-scenarios.json` no schema de `desafio-v10.html`. O modelo é 21→32→16→6, Adam, com rótulos fracos derivados da evolução observada da posse/bola. Não são anotações humanas.

A geração segue 10/15/14/18/17/26 e 85% sintéticos originais / até 15% adaptações geométricas de estados observados. O simulador continua usando exclusivamente a física/campo oficial `BAZINGA.hbs`.

## Publicação
O site já consulta `learning/hbr2-bazinga-x3/challenge-scenarios.json` nesta branch e usa seus cenários quando disponíveis. Sem checkpoint treinado, mantém fallback local com a distribuição definida.
