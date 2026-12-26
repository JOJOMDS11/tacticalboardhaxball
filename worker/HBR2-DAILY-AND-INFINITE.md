# HBR2 — geração diária e Modo Infinito

## O que estes módulos fazem

- worker/hbr2-challenge-engine.mjs contém o simulador de jogadas extraído do motor inline public/desafio-v10.html (versão V10), mantendo defesa e goleiro ativos.
- O gerador decide dinamicamente quantas corridas de apoio e quantos passes tentar em cada sequência. Não corta uma jogada para caber num número fixo de lances; quando acaba o orçamento computacional, rejeita o candidato.
- A única finalização da solução aprovada é um chute. Cada pacote diário precisa de exatamente cinco cenários, todos com gol confirmado na simulação.
- worker/hbr2-daily-challenge.mjs prepara o rascunho às 23h, grava o artefato local à meia-noite, preserva o relógio de 48 horas e mantém histórico separado do Infinito por conta pseudonimizada.
- O pacote diário usa 100% original_synthetic. Em um pacote de cinco, quatro cenários seriam apenas 80% originais; por isso não há adaptação de replay no lote diário. A faixa máxima de 15% adaptados pode ser usada em lotes maiores, nunca violando 85%.
- O Infinito usa o mesmo motor, registra fingerprints e histórico individual. A maturação é de 30 dias e publicReady permanece falso até auditoria específica.

## Relógio e horários

init-clock grava learningStartedAt e initialLearningUntil em learning-clock.json. O arquivo é persistente e não é refeito nos reinícios.

- 23:00, America/Sao_Paulo: gera cinco cenários para o dia seguinte e grava em challenges/drafts/YYYY-MM-DD.json.
- 00:00: repete a validação física completa e grava em challenges/daily/YYYY-MM-DD.json apenas se as 48 horas já terminaram e os cinco cenários forem válidos.
- Se faltar um cenário ou se a fase de 48 horas ainda estiver ativa, não há publicação parcial ou falsa. O relatório de rejeição fica em challenges/drafts/.

## Instalação no VPS

Execute uma vez no VPS:

sudo bash <(curl -fsSL https://raw.githubusercontent.com/JOJOMDS11/tacticalboardhaxball/hbr2-learning/deploy/install-hbr2-challenge-timers.sh)

O instalador:
1. baixa os dois módulos para /opt/jojo-hbr2-agent/worker;
2. cria o relógio persistente se ainda não existir;
3. instala dois timers systemd isolados;
4. limita o gerador a 20% de CPU e 180 MiB;
5. não reinicia o coletor nem o serviço principal HBR2.

Comandos de verificação:

systemctl list-timers 'jojo-hbr2-daily-*'

sudo -u ubuntu env HBR2_AGENT_DATA_DIR=/var/lib/jojo-hbr2-agent node /opt/jojo-hbr2-agent/worker/hbr2-daily-challenge.mjs status

sudo journalctl -u jojo-hbr2-daily-prepare.service -n 100 --no-pager

sudo journalctl -u jojo-hbr2-daily-publish.service -n 100 --no-pager

## Saídas

- challenges/drafts/YYYY-MM-DD.json: prévia aguardando publicação.
- challenges/daily/YYYY-MM-DD.json: pacote validado e liberado localmente.
- challenges/daily/latest.json: cópia do último pacote liberado.
- challenges/scenario-registry.json: fingerprints globais para impedir repetição.
- challenges/infinite/accounts/<sha256>.json: histórico pseudonimizado por conta.
- challenges/infinite/outbox/<scenario-id>.json: cenário do Infinito validado para consumo pelo serviço de jogo.
- challenges/infinite/maturity.json: relógio e métricas de maturação; não habilita automaticamente o modo público.

## Importante: limite desta entrega

Esta entrega implementa o gerador, o simulador e o artefato local. Ela não altera desafio-v10.html, o ranking, OAuth ou a API do site, e ainda não envia o pacote para o Netlify. O site atualmente não consome challenges/daily/*.json nem o actions[] dinâmico. A integração de leitura e execução desse contrato no site é uma etapa separada.

O motor usado aqui é a versão V10 existente no site. A geometria de referência continua BAZINGA.hbs (620 × 270); o gerador não modifica parâmetros de física nem o campo.
