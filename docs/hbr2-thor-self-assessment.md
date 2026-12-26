# Autoavaliação imediata do THOR

O comando `summary` gera uma autoavaliação estruturada a partir do candidato, da comparação e do benchmark já existentes. O ciclo diário também grava essa reflexão para comparar a opinião do THOR com a da versão anterior. Ele não executa treino, não refaz o benchmark, não cria uma nova partida, não altera `active.json` e não aprova o candidato.

## Execução sob demanda

Após instalar a versão atualizada do ciclo HBR2 no VPS, execute:

```bash
sudo systemctl start jojo-hbr2-model-summary.service
sudo journalctl -u jojo-hbr2-model-summary.service -n 60 --no-pager
```

O serviço roda `hbr2-model-cycle.mjs summary` com o mesmo ambiente privado do ciclo diário. Ele lê `modelo.json` e `avaliacao.json`, gera `resumo-thor.md`, atualiza `relatorio.md` e republica o HTML/manifesto da versão já existente.

## O que o texto avalia

- Evidência tática nova versus a referência anterior.
- Comparação do gerador: soluções válidas, média de passes e movimentações, diversidade e uso de orientação técnica.
- Sobreposição de fingerprints entre os cenários comparados com as mesmas sementes, sem confundir 100% de fingerprints únicos dentro de uma amostra com 85% de originalidade frente à referência.
- Quantidade de partidas aceitas, acurácia técnica e partidas de validação.
- Opiniões revisáveis sobre movimentação, originalidade, evidência tática e domínio técnico.
- Registro de mudanças de opinião em `thor-reflection-history.json`, preservado entre versões. Se o veredito mudar, o relatório registra o anterior, o novo e a evidência que motivou a revisão.

O painel abre `Relatório ↗` em uma janela sobreposta, mantendo o usuário na página.

O comando não declara melhora tática quando não há novas evidências ou elegibilidade no benchmark. O modelo ativo e a física Bazinga x3 permanecem preservados.
