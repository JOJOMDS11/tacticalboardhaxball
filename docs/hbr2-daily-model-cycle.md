# Ciclo diário de modelos táticos HBR2

## Execução

O instalador cria o serviço `jojo-hbr2-model-cycle.service` e o timer `jojo-hbr2-model-cycle.timer`. O timer roda diariamente às 22:30 no fuso `America/Sao_Paulo`, antes da preparação diária de desafios.

O processo lê `/var/lib/jojo-hbr2-agent/tactical-knowledge.json`, cria um snapshot, compara com o modelo ativo, executa um benchmark pequeno usando o motor HBR2 instalado e grava localmente:

`/var/lib/jojo-hbr2-agent/models/AAAA-MM-DD/`

O relatório e os arquivos do candidato são publicados no repositório em `modelos-desafio/AAAA-MM-DD/`. O primeiro ciclo cria um baseline equivalente ao conhecimento que o gerador já usava, sem mudar seu comportamento.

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
- O processo não modifica HTML, campo, parâmetros ou física Bazinga.
- “Chute de primeira”, força/colocação de chute e ações do goleiro só são relatados como evidência quando a memória de origem contém observações explícitas para esses padrões. O relatório não inventa dados ausentes.
