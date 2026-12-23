# Configuração do Google Sheets Analytics

## 1. Atualizar o Apps Script
1. Abra a planilha vinculada ao contador atual e entre em **Extensões → Apps Script**.
2. Substitua o código atual pelo conteúdo de `docs/google-apps-script-analytics.gs`.
3. Em **Configurações do projeto → Propriedades do script**, crie `JOJO_ANALYTICS_SECRET` com um segredo aleatório de pelo menos 32 caracteres.
4. Implante uma nova versão do Web App: **Executar como: Eu** e **Quem pode acessar: Qualquer pessoa**. O segredo é validado pelo código; não o coloque no navegador.
5. A implantação deve continuar vinculada à mesma planilha do contador para preservar o histórico existente.

## 2. Configurar Netlify
Adicione a variável de ambiente `GOOGLE_SHEETS_SHARED_SECRET` com o mesmo segredo. Marque como secreta e use todos os escopos. Faça um novo deploy.

## 3. Configurar a VPS de salas
No ambiente systemd de `jojo-haxball-rooms.service`, configure:
- `GOOGLE_SHEETS_WEB_APP_URL`: URL /exec da nova implantação.
- `GOOGLE_SHEETS_SHARED_SECRET`: o mesmo segredo.

Depois reinicie `jojo-haxball-rooms.service`. Não coloque o segredo em arquivos versionados ou no frontend.

## Abas criadas automaticamente
- `Contador`: mantém o contador legado em A1 e A2.
- `Eventos`: data/hora, tipo de evento e hash anônimo do visitante.
- `Resumo`: visitas e visitantes únicos hoje, últimos 7 dias e últimos 30 dias; salas criadas nos mesmos períodos.

## Privacidade e precisão
O IP não é gravado na planilha. Netlify e o servidor de salas calculam HMAC-SHA256 do IP usando o segredo compartilhado. O indicador de visitante único é uma estimativa por IP: redes compartilhadas e IPs dinâmicos podem alterar a contagem. O contador soma carregamentos/visitas, não contas autenticadas nem logins.
