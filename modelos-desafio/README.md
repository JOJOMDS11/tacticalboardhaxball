# Modelos diários do Desafio — HBR2

Esta pasta guarda snapshots versionados do conhecimento tático HBR2. Cada data contém:

- `modelo.json`: evidências estruturadas por passes, finalizações, goleiro e movimentação, além das dicas entregues ao gerador.
- `relatorio.md`: resumo em linguagem simples do que apareceu nos dados, das mudanças e das limitações.
- `avaliacao.json`: comparação do modelo candidato com o modelo ativo, incluindo benchmark do gerador usando a simulação Bazinga existente.
- `publicacao.json` é mantido no VPS para registrar o resultado do envio.

`active.json` aponta para o modelo que está autorizado a orientar a geração. A pasta de uma data é sempre histórica; a existência de um candidato não o ativa.

O primeiro ciclo cria um baseline equivalente ao conhecimento já utilizado pelo gerador. Depois disso, cada candidato só substitui o baseline após benchmark favorável e aprovação humana. Rejeitar ou não aprovar mantém o modelo ativo anterior.

A ausência de evidência explícita é registrada como tal; não é convertida em aprendizado. A confiança usa partidas independentes aceitas, não estados repetidos da mesma partida. O campo e a física Bazinga não são modificados por este processo.
