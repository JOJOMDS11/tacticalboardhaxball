# Configuração do Google Sheets Analytics

## 1. Atualizar o Apps Script
1. Abra a planilha vinculada ao contador atual e entre em **Extensões → Apps Script**.
2. Substitua o código pelo conteúdo de \`docs/google-apps-script-analytics.gs\`.
3. Em **Configurações do projeto → Propriedades do script**, crie \`JOJO_ANALYTICS_SECRET\` com um segredo aleatório de pelo menos 32 caracteres.
4. Implante uma nova versão do Web App: **Executar como: Eu** e **Quem pode acessar: Qualquer pessoa**.
5. Guarde a URL terminada em \`/exec\`; ela será usada somente nas configurações privadas do Netlify e da VPS.
6. A implantação deve continuar vinculada à mesma planilha do contador para preservar o histórico existente.

## 2. Configurar Netlify
Adicione estas variáveis de ambiente, com escopo para todos os contextos necessários:
- \`GOOGLE_SHEETS_WEB_APP_URL\`: URL \`/exec\` da nova implantação.
- \`GOOGLE_SHEETS_SHARED_SECRET\`: o mesmo segredo definido nas propriedades do Apps Script.

Marque o segredo como sensível. Não o coloque no código do site. Faça um novo deploy depois de configurar as variáveis.

## 3. Configurar a VPS de salas
No ambiente systemd de \`jojo-haxball-rooms.service\`, configure:
- \`GOOGLE_SHEETS_WEB_APP_URL\`: a mesma URL \`/exec\`.
- \`GOOGLE_SHEETS_SHARED_SECRET\`: o mesmo segredo.

Depois reinicie \`jojo-haxball-rooms.service\`. Não coloque o segredo em arquivos versionados ou no frontend.

## Abas criadas automaticamente
- \`Contador\`: preserva o valor legado em \`A1\`; cada nova visita incrementa somente essa célula.
- \`Eventos\`: data/hora, tipo de evento e hash anônimo do visitante.
- \`Resumo\`: visitas, visitantes únicos e salas criadas hoje, nos últimos 7 dias e nos últimos 30 dias.

As abas \`Eventos\` e \`Contador\` são verificadas/criadas antes das fórmulas da aba \`Resumo\`. As fórmulas usam \`;\`, o separador de argumentos da planilha em português do Brasil.

## Privacidade e precisão
O IP não é gravado na planilha. Netlify e o servidor de salas calculam HMAC-SHA256 do IP usando o segredo compartilhado. O indicador de visitante único é uma estimativa por IP: redes compartilhadas e IPs dinâmicos podem alterar a contagem. O contador soma visitas registradas, não contas autenticadas nem logins.
