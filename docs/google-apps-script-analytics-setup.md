# Configuração do Google Sheets Analytics

## Corrigir a aba Resumo
O script não usa fórmulas do Google Sheets. Ele calcula os indicadores em JavaScript e grava números, portanto funciona independentemente do idioma e do separador de fórmulas da planilha.

1. Na planilha, abra **Extensões → Apps Script**.
2. Substitua o código pelo conteúdo atualizado de \`docs/google-apps-script-analytics.gs\`.
3. Clique em **Salvar**.
4. No seletor de funções ao lado de Executar, escolha \`atualizarResumo\` e clique em **Executar**.
5. Na primeira execução, autorize o acesso solicitado pelo Google.
6. Volte à planilha: a aba \`Resumo\` será reconstruída com valores numéricos, substituindo as fórmulas inválidas.

A função \`atualizarResumo\` não registra visita e não altera o contador legado em \`Contador!A1\`.

## Configuração da integração
1. Em **Configurações do projeto → Propriedades do script**, mantenha/crie \`JOJO_ANALYTICS_SECRET\` com o mesmo segredo configurado no Netlify e na VPS. Use pelo menos 32 caracteres.
2. Implante uma nova versão do Web App: **Executar como: Eu** e **Quem pode acessar: Qualquer pessoa**.
3. Use a URL terminada em \`/exec\` nas variáveis privadas do Netlify e da VPS.

## Abas
- \`Contador\`: preserva o total legado em \`A1\`.
- \`Eventos\`: data/hora, evento e hash anônimo do visitante.
- \`Resumo\`: visitas, visitantes únicos e salas criadas hoje, nos últimos 7 dias e nos últimos 30 dias.

## Netlify
Configure:
- \`GOOGLE_SHEETS_WEB_APP_URL\`: URL \`/exec\` da implantação.
- \`GOOGLE_SHEETS_SHARED_SECRET\`: o mesmo segredo das propriedades do Apps Script.

## VPS
No ambiente systemd de \`jojo-haxball-rooms.service\`, configure:
- \`GOOGLE_SHEETS_WEB_APP_URL\`: a mesma URL \`/exec\`.
- \`GOOGLE_SHEETS_SHARED_SECRET\`: o mesmo segredo.

Reinicie o serviço depois da configuração. Não coloque o segredo em arquivos versionados, no navegador ou em mensagens.

## Observações
- O IP não é armazenado; somente HMAC-SHA256 é enviado como identificador anônimo.
- Visitantes únicos são estimados por IP; redes compartilhadas e IPs dinâmicos afetam a estimativa.
- Visitas não são logins autenticados.
- Os períodos de 7 e 30 dias incluem hoje e os seis/vinte e nove dias anteriores, no fuso America/Sao_Paulo.
