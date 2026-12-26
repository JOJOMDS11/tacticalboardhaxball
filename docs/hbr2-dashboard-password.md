# Proteção da Central HBR2

A rota `/hbr2-modelos.html` exige autenticação antes de entregar a página. A validação roda em uma Netlify Edge Function; a senha e a chave de assinatura da sessão não são gravadas no HTML, no JavaScript do navegador nem no repositório.

## Configuração

No painel do site Netlify, abra **Project configuration → Environment variables** e crie estas duas variáveis com escopo **Functions** (incluindo Edge Functions):

- `HBR2_DASHBOARD_PASSWORD`: senha escolhida pelo responsável, com pelo menos 12 caracteres.
- `HBR2_DASHBOARD_SESSION_SECRET`: segredo aleatório independente com pelo menos 32 caracteres.

Não coloque os valores em `netlify.toml`, no GitHub, nem em mensagens. Depois de salvar as variáveis, faça um novo deploy para que a Edge Function receba os valores.

A sessão fica em cookie `HttpOnly`, `Secure`, `SameSite=Strict` e expira em 12 horas. O botão **Sair** encerra a sessão local.

## Limite importante

Esta proteção bloqueia a entrada pela rota da central HBR2. Ela não torna privados arquivos que continuem públicos no repositório GitHub ou outras páginas Beta independentes. Para privacidade integral, também será necessário restringir o repositório ou servir os dados Beta por uma API autenticada.

Use um gerenciador de senhas para criar os dois valores. Não reutilize a senha do SSH, da VPS ou do GitHub.
