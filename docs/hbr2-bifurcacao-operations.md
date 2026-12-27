# HBR2 Bifurcação — operação e implantação

## Serviço isolado (não instalado automaticamente)

O serviço dedicado usa `jojo-bif`, escuta somente em `127.0.0.1:3410` e grava exclusivamente em `/var/lib/jojo-hbr2-agent/bifurcacao`. Não deve ser executado como `www-data`, `ubuntu` ou `hbr2-agent`.

Pré-requisitos operacionais:
- Criar usuário e grupo de sistema `jojo-bif`.
- Criar a árvore de dados com proprietário `jojo-bif:jojo-bif`, modo 0700, sem ACL herdada. No diretório pai `/var/lib/jojo-hbr2-agent`, conceder somente travessia ao usuário dedicado (`setfacl -m u:jojo-bif:--x /var/lib/jojo-hbr2-agent`); não adicionar `jojo-bif` ao grupo `jojo-hbr2`, não conceder leitura ao pai e não alterar ACLs de `www-data`. Na subpasta `bifurcacao`, remover ACLs/default ACLs herdadas (`setfacl -b` e `setfacl -k`) antes de entregar a propriedade ao serviço.
- Criar `/etc/default/jojo-bifurcacao` com `BIF_HOST=127.0.0.1`, `BIF_PORT=3410`, `BIF_DATA_DIR=/var/lib/jojo-hbr2-agent/bifurcacao` e `BIF_HMAC_SECRET` aleatório de pelo menos 32 bytes; arquivo root:root 0600.
- Configurar o Caddy para encaminhar somente o prefixo privado `/bif/*` para o loopback 3410, removendo o prefixo `/bif` ao encaminhar. Não abrir a porta 3410 na Security Group.
- Configurar Netlify `BIF_API_ORIGIN=https://<host>/bif`, `BIF_HMAC_SECRET` idêntico ao arquivo privado e manter `HBR2_DASHBOARD_SESSION_SECRET` existente. Para sincronização, criar `/etc/default/jojo-bifurcacao-sync` root:jojo-bif 0640 com `BIF_ARCHIVE_GITHUB_REPOSITORY`, `BIF_ARCHIVE_GITHUB_BRANCH` e `BIF_ARCHIVE_GITHUB_TOKEN` de repositório privado; o token deve ter apenas Contents write nesse repositório.
- Instalar o unit file desta pasta e verificar permissões efetivas com `namei`, `getfacl`, `systemd-analyze security` e testes como `www-data` e `ubuntu`.

**Não instalar ainda:** o gerador de candidatos ainda depende da integração real com a política instalada do THOR e de um stepper físico contínuo validado por paridade. Não publicar cenários sintéticos como decisões autônomas. O serviço não altera a missão, o modelo ativo ou os timers existentes.

## API assinada

A Edge Function valida o cookie HBR2 e assina método, caminho, timestamp, nonce e hash do corpo com HMAC-SHA256. O serviço local aplica janela de 60 segundos e bloqueio de nonce repetido. O processo aceita somente loopback.

## Persistência

Candidatos, votos e candidatos de preferência ficam em subpastas distintas. A gravação usa arquivo temporário, fsync e hard-link create-only; votos confirmados não são sobrescritos. A primeira confirmação por cenário/evaluator vence.

## Sincronização privada

`jojo-bif-sync.timer` tenta sincronizar votos confirmados a cada 10 minutos. Cada voto usa caminho único e criação-only; em conflito, o conteúdo remoto é comparado por SHA e bytes. Se divergir, o job registra falha e nunca sobrescreve. Marcadores locais são create-only e só surgem após leitura de volta e verificação do arquivo remoto.

## Compatibilidade de física pendente

O stepper está atualmente baseado nas constantes/equações do engine v16 do repositório. O agente instalado está na missão v14; a equivalência com essa cópia ainda não foi comprovada. Por isso, a geração diária recusa qualquer versão que não corresponda exatamente à referência do stepper. Não habilitar geração, timer ou implantação até comparar o engine instalado v14, verificar hashes e executar paridade de milhares de estados sem alterar o engine ativo.

## Limites desta etapa

O módulo de política é somente um adaptador fail-closed para a função de decisão real do THOR. O módulo de seleção valida pacote A/B, seis decisões autônomas, mesma situação inicial, mesmo seed/engine/model e uma única decisão divergente. Ele não cria movimento por heurística nem simula física.
