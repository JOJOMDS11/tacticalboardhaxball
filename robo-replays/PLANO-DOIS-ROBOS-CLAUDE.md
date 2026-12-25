# Plano dos dois robôs — revisão do Claude

## Objetivo

Construir um ciclo contínuo em que um robô encontre e prepare replays, e o outro aprenda princípios táticos com esses dados para melhorar os Desafios do JOJO Haxball.

A ideia central é **aprender padrões de jogo, não copiar partidas ou jogadas inteiras**. O campo e a física usados nos desafios continuam sendo os do arquivo oficial `BAZINGA.hbs`.

## Os dois robôs

### 1. Robô coletor de replays

Responsabilidade: buscar replays novos no TheHax, baixar os arquivos HBR2, evitar duplicatas e separar os trechos que interessam.

A base existente em `robo-replays/` já:
- consulta a lista de últimos replays;
- tenta baixar até 10 por rodada, com intervalo configurado de 15 minutos;
- verifica o formato HBR2 e calcula SHA-256 para reconhecer arquivos repetidos;
- registra o que foi visto em `vistos.json`;
- extrai estados de jogo quando encontra partidas 3x3 no Futsal x3 do Bazinga.

Esse robô deve ser principalmente um **coletor confiável**. Não precisa tomar decisões táticas complexas nem treinar a rede neural.

### 2. Robô HBR2 — análise e aprendizagem

Responsabilidade: receber os dados preparados pelo coletor, transformar movimentos em exemplos táticos, aprender padrões e alimentar o sistema de Desafios.

O fluxo desejado é:
- receber replays/estados novos e validar se servem para análise;
- anonimizar os jogadores e organizar os estados por sequência;
- identificar princípios como criação de espaço, apoio, passe, pressão, cobertura, superioridade numérica, contra-ataque e mudança de lado;
- usar os exemplos para treinar e avaliar o modelo;
- produzir cenários para os Desafios, sem reproduzir uma partida completa.

O modelo atual é experimental: o último treino registrado usou 1.354 exemplos de 4 replays e teve aproximadamente 47,8% de acurácia na validação. Isso serve como ponto de partida, não como prova de que a aprendizagem já está madura.

## Como imaginamos a integração

1. O robô coletor encontra e baixa um replay.
2. Ele registra o arquivo e seus metadados numa fila de entrada, sem duplicar o que já foi processado.
3. O robô HBR2 consome essa fila em pequenos lotes, valida os dados e extrai exemplos táticos anonimizados.
4. Os exemplos aprovados entram no conjunto de aprendizagem.
5. O HBR2 treina e avalia uma nova versão do modelo; só publica pesos quando a validação e os arquivos de saída estiverem corretos.
6. O gerador de Desafios usa os conhecimentos aprendidos para criar situações novas.

**Importante:** hoje existem partes desses fluxos, mas não devemos presumir que a integração automática entre os dois robôs já esteja pronta. Queremos definir primeiro o contrato simples entre eles: o que o coletor entrega, onde entrega, como marca sucesso/erro e como o HBR2 confirma que terminou.

## Regras que não podem ser perdidas

- **Originalidade:** meta de pelo menos 85% de cenários originais e no máximo 15% de cenários inspirados/adaptados de replays.
- **Aprendizagem:** extrair princípios táticos; não copiar jogadas inteiras.
- **Campo e física:** os desafios usam o Bazinga x3 oficial de `BAZINGA.hbs`. Outros mapas podem servir como referência tática quando fizer sentido, mas não podem substituir a física do desafio.
- **Movimentos:** manter o limite de até 3 movimentos planejados por cenário.
- **Distribuição desejada dos 100 cenários:**
  - Contra-ataque: 10
  - Dois contra um: 15
  - Tabela na área: 14
  - Virada de jogo: 18
  - Muralha na frente: 17
  - Saída sob pressão: 26
- As categorias não devem ter quantidades ou complexidade de movimentos diferentes só por causa da categoria.
- O VPS tem pouca memória disponível. A solução precisa limitar processos, lotes e concorrência; não queremos dois processos pesados disputando RAM nem sacrificar os serviços que já estão em produção.
- Não alterar o campo, suas dimensões ou a física para resolver problemas de aprendizagem.

## O que queremos que o Claude avalie

Claude, analise este plano como uma revisão técnica independente. **Não implemente nada e não altere arquivos nesta etapa.** Queremos sua opinião, inclusive críticas.

1. A divisão de responsabilidades entre coletor e HBR2 está correta? Há algo que deveria ficar em apenas um dos robôs?
2. Qual seria a integração mais simples e confiável entre eles (fila/arquivos, formato dos dados, estados de processamento e recuperação de falhas)?
3. Como evitar reprocessamento, perda de replay e duplicação de exemplos?
4. Como organizar o processamento para caber na memória limitada do VPS? É melhor executar coleta e aprendizagem em etapas, com lotes pequenos?
5. Os dados atuais são suficientes para começar? Como melhorar a qualidade dos exemplos e a avaliação do modelo, sem fingir que acurácia baixa representa inteligência tática?
6. Como garantir, na prática, os 85% de cenários originais e o limite de 15% de adaptações?
7. Qual seria a arquitetura mínima recomendada agora e quais melhorias podem ficar para depois?

Na resposta, separe **problemas reais**, **riscos**, **proposta mínima** e **melhorias futuras**. Priorize uma solução simples, verificável e segura para o VPS. Não recomende trocar o Bazinga x3 nem sua física.
