# JOJO Haxball Tactical Board

Site: https://haxballboard.netlify.app

Um quadro tático gratuito para montar jogadas, organizar posições e analisar partidas de Haxball. Funciona em diferentes formatos, de 2v2 a 11v11.

A free tactical board for planning plays, arranging player positions and reviewing Haxball matches. Supports different team sizes, from 2v2 to 11v11.

## Quadro Tático / Tactical Board

- **Montar jogadas / Build plays:** posicione jogadores e organize estratégias no campo.
- **Compartilhar / Share:** envie suas táticas para outras pessoas.
- **Desfazer / Undo:** use Ctrl+Z para voltar a última ação.
- **Limpar / Clear:** remova as marcações do quadro e comece novamente.

## Replays HBR2 / HBR2 Replays

Importe arquivos .hbr2 para assistir à partida no campo original e analisar os movimentos dos jogadores e da bola.

Import .hbr2 files to watch the match on its original stadium and review player and ball movements.

### Ferramentas / Tools

- **Livre / Freehand:** desenhe diretamente no campo.
- **Linha / Line**, **Seta / Arrow**, **Quadrado / Rectangle**, **Triângulo / Triangle** e **Círculo / Circle:** marque espaços e movimentos.
- **Shadow:** arraste sobre um jogador ou a bola para indicar um deslocamento.
- **Borracha / Eraser:** apague partes dos desenhos.
- **Desfazer / Undo** e **Limpar / Clear:** corrija ou remova anotações.
- **Cor 1 / Color 1** e **Cor 2 / Color 2:** escolha as cores das marcações.
- **Uniforme padrão / Default uniform:** alterne entre os uniformes registrados e uma visualização simplificada.

### Reprodução / Playback

- **Reproduzir / Play** e **Pausar / Pause:** controle a partida.
- **Voltar um frame / Previous frame** e **Avançar um frame / Next frame:** avance quadro a quadro.
- **Linha do tempo / Timeline:** escolha um momento da partida. A trilha usa apenas bolinhas RED/BLUE para gols; não exibe os marcadores de acionamento do botão X.
- **Câmera / Camera:** durante o replay, escolha visão Livre, Seguir bola ou um jogador.
- **Baixar seu lance / Export highlight:** abre um popout para escolher 16:9 horizontal ou 9:16 vertical, definir quem a câmera acompanha e optar por mostrar ou ocultar o endereço do site. A logo JOJOS permanece como marca d'água discreta; o placar não entra no MP4.
- **Velocidade / Speed:** altere a velocidade da reprodução.
- **Zoom + / Zoom in** e **Zoom − / Zoom out:** aproxime ou afaste o campo.
- **Início / Home** e **Fim / End:** vá para o começo ou final do replay.

Atalhos principais / Main shortcuts:

| Tecla / Key | Ação / Action |
| --- | --- |
| Espaço / Space | Reproduzir ou pausar / Play or pause |
| ← / → | Voltar ou avançar 5 segundos / Seek 5 seconds |
| Shift + ← / → | Voltar ou avançar 15 segundos / Seek 15 seconds |
| Home / End | Início ou fim / Go to start or end |
| 1 / 2 | Aumentar ou diminuir zoom / Zoom in or out |
| [ / ] | Diminuir ou aumentar a velocidade / Decrease or increase playback speed |
| Ctrl + Z | Desfazer anotação / Undo annotation |
| Ctrl + D | Ativar ou desativar desenho / Toggle drawing |
| Ctrl + L | Limpar anotações / Clear annotations |

### Estatísticas / Match analysis

- Estatísticas por jogador e por equipe / Player and team statistics.
- Gols, assistências, chutes, passes e kicks registrados / Recorded goals, assists, shots, passes and kicks.
- Mapas de movimentação, gols, chutes, passes e kicks / Movement, goal, shot, pass and kick maps.
- Filtros de eventos e busca por jogador / Event filters and player search.
- Conexão dos dois tempos quando foram gravados como partidas separadas / Combine both halves when they were recorded as separate matches.
- Súmula editável com modelos e prévia / Editable match report with templates and preview.

Alguns dados defensivos, como intervenções de goleiro, são estimativas feitas a partir das posições e dos eventos disponíveis no replay. Eles não são registros oficiais do HaxBall.

Some defensive data, such as goalkeeper interventions, is estimated from the positions and events available in the replay. It is not official HaxBall match data.

## Salas compartilhadas / Shared rooms

A área de Replays também permite criar uma sala, compartilhar um convite, conversar e acompanhar a análise em conjunto. O dono da sala pode liberar ou retirar a permissão de desenho de cada participante.

The Replays area also lets users create a room, share an invitation, chat and review the match together. The room owner can grant or revoke drawing access for each participant.

As salas usam um serviço Node.js próprio, em `server/rooms-server.js`. Os dados são salvos na VPS, as salas expiram após 30 minutos sem atividade e a comunicação em tempo real usa Server-Sent Events (SSE).

Rooms run on a separate Node.js service in `server/rooms-server.js`. Room data is stored on the VPS, rooms expire after 30 minutes of inactivity, and real-time updates use Server-Sent Events (SSE).

### Configurar o servidor / Set up the room server

Requisitos: Node.js 20 ou superior, Git e Caddy.

Requirements: Node.js 20 or later, Git and Caddy.

1. Na VPS, clone o repositório e execute `sudo bash deploy/install-rooms-server.sh`. O serviço será instalado pelo systemd e escutará localmente na porta `3400`.

   On the VPS, clone the repository and run `sudo bash deploy/install-rooms-server.sh`. The installer creates a systemd service listening locally on port `3400`.

2. **Sem domínio próprio:** o projeto já usa `https://18.116.232.141.sslip.io` como endpoint público. O serviço sslip.io resolve esse hostname para o IP da VPS; não é necessário possuir ou administrar um domínio. Com as portas TCP `80` e `443` abertas, execute `sudo bash deploy/configure-rooms-public-endpoint.sh` para configurar o Caddy, emitir o certificado HTTPS e liberar a origem do site.

   **Without your own domain:** the project uses `https://18.116.232.141.sslip.io` as its public endpoint. sslip.io resolves that hostname to the VPS IP; you do not need to own or manage a domain. With TCP ports `80` and `443` open, run `sudo bash deploy/configure-rooms-public-endpoint.sh` to configure Caddy, obtain the HTTPS certificate and allow the website origin.

3. O arquivo versionado `.env.production` define `VITE_ROOMS_API_URL` durante o build do Vite. Assim, o Netlify recebe o endereço automaticamente no próximo deploy; não precisa cadastrar essa variável manualmente.

   The tracked `.env.production` file sets `VITE_ROOMS_API_URL` during the Vite build. Netlify receives the endpoint automatically on the next deploy; you do not need to add the variable manually.

4. **Se o IP público da VPS mudar**, atualize o hostname em `.env.production` e em `deploy/configure-rooms-public-endpoint.sh`, depois faça um novo deploy do site.

   **If the VPS public IP changes**, update the hostname in `.env.production` and `deploy/configure-rooms-public-endpoint.sh`, then redeploy the website.

O site e o servidor de salas são publicados separadamente. Um commit no repositório do site não instala nem reinicia automaticamente o serviço na VPS.

The website and room server are deployed separately. A website commit does not automatically install or restart the VPS service.


### Proteções das salas / Room safeguards

- Cada sala aceita até **10 participantes no total**, incluindo o dono.
- O dono e até **dois convidados** podem desenhar. Os demais participantes podem visualizar, controlar a reprodução compartilhada e conversar.
- Participantes desconectados mantêm a vaga por até **2 minutos** para reconexão; depois podem ser removidos para liberar a capacidade.
- A sala expira após **30 minutos sem atividade**. A atividade válida renova o prazo.
- Os cursores são limitados no servidor a uma atualização por participante a cada **100 ms**. Ações gerais e mensagens de chat também possuem limites por sessão.
- O backend usa limites padrão de **20 salas**, **100 participantes** e **60 conexões SSE** para a VPS de 1 GiB. O servidor reaproveita a serialização de eventos entre clientes, encerra conexões com fila excessiva e limita atualizações de desenho. Os desenhos PNG possuem limites de dimensão, por sala e globais; o servidor também limita o tamanho da persistência.
- O servidor rejeita requisições HTTP acima de **3 MB** e aplica tempos máximos para cabeçalhos e recebimento do corpo.
- O SSE reconecta com espera exponencial limitada e reutiliza o token local da sessão. Ao reconectar, o servidor envia um snapshot completo para restaurar o estado.
- A galeria pessoal de arquivos continua no navegador; este serviço não envia nem sincroniza a galeria local.

Each room accepts up to **10 participants total**, including the owner. The owner and up to **two guests** may draw. Other participants can view, control shared playback and chat. Disconnected guests hold their seat for up to **2 minutes** for recovery. Rooms expire after **30 minutes without activity**. Cursor events, member actions and chat are rate-limited. The default backend caps are **20 rooms**, **100 participants** and **60 SSE connections** for the 1 GiB VPS; events are serialized once for all room members, slow connections with excessive buffered data are closed for automatic reconnection, and drawing bursts are rate-limited; PNG drawings have image-dimension, per-room and global storage bounds, and persistence snapshots are size-limited. HTTP request bodies, headers and TCP connections are also bounded. SSE reconnects with bounded exponential backoff and restores the room from a fresh server snapshot. Personal replay galleries remain local to the browser.

### Ranking do Desafio / Challenge leaderboard

O Desafio usa a API da VPS já existente, mas mantém os dados do ranking em um arquivo separado: `/var/lib/jojo-haxball-rooms/challenge-ranking.json`. Isso não altera nem mistura o conteúdo de `rooms.json`. Perfis de visitante recebem um identificador e uma credencial aleatória; somente o hash dessa credencial é persistido. O navegador guarda a credencial para reconhecer o visitante nas próximas visitas.

O ranking registra recordes por cada um dos cinco desafios fixos, além do Infinito global e semanal. A pontuação do Infinito acumula os pontos das jogadas concluídas e é enviada quando as três vidas acabam. O ranking é compartilhado entre visitantes e contas Google.

Para instalar a atualização do backend na VPS, use uma cópia limpa e atualizada deste repositório como origem e execute:

```bash
cd /opt/jojo-haxball-rooms
sudo git fetch origin main
sudo git checkout main
sudo git pull --ff-only origin main
sudo bash deploy/update-rooms-runtime.sh
```

A atualização do repositório deve ser fast-forward; se houver alterações locais que impeçam o pull, pare e revise-as antes de substituir arquivos. O script instala também `server/challenge-ranking-store.js`, preserva os arquivos de dados existentes, cria backup dos arquivos do runtime e restaura ambos caso o serviço não passe no health check. O arquivo do ranking é criado automaticamente na primeira utilização.

### Conta do jogador, apelido e login Google

O modo visitante funciona sem configuração externa. Cada jogador escolhe o próprio apelido público; o nome e o e-mail da conta Google nunca são usados como nome do ranking. O Google funciona somente como chave privada para recuperar e sincronizar a conta.

O perfil guarda estatísticas acumuladas (partidas, vitórias, pontos, desafios fixos vencidos, sessões e vitórias no Infinito, partidas no Difícil e melhor pontuação) e o histórico das últimas partidas concluídas. O histórico acompanha a conta quando um perfil visitante é vinculado ao Google. O arquivo 'challenge-ranking.json' usa versão 2 e migra automaticamente os dados de versão 1 ao iniciar, preservando recordes e partidas anteriores.

O login Google só aparece depois de configurado. Para ativá-lo:

1. Crie um OAuth Client ID do tipo **Web application** no Google Cloud.
2. Adicione `https://haxballboard.netlify.app` em **Authorized JavaScript origins**.
3. Na VPS, execute `sudo bash deploy/configure-challenge-google-login.sh SEU_CLIENT_ID`.

O servidor valida a credencial do Google e persiste apenas o identificador estável da conta (`sub`), nunca o e-mail. Depois do login, o jogador escolhe ou confirma o apelido público. Sem Client ID configurado, o ranking continua funcionando no modo visitante; a recuperação entre dispositivos exige o vínculo Google.

**Integridade da pontuação:** a API exige que a partida tenha sido iniciada no servidor, limita pontuações e vitórias a faixas plausíveis, impede que outro jogador finalize a partida e não aceita registrar a mesma partida duas vezes. Essa é uma primeira camada de proteção; ainda não equivale à simulação autoritativa completa do motor no servidor, então pontuações competitivas ainda podem exigir uma etapa posterior de validação de replay de ações.

## Armazenamento privado dos HBR2 / Private HBR2 storage

Os arquivos HBR2 compartilhados são enviados diretamente do navegador para um bucket S3 privado por URLs pré-assinadas de curta duração. O Node valida a sessão, a permissão de desenho, o tamanho real do objeto e guarda somente os metadados e a chave do objeto. O conteúdo do arquivo não é mantido em Base64 na memória do processo nem em `rooms.json`.

Para ativar o recurso na EC2:

1. Crie um bucket S3 na mesma região da VPS (atualmente `us-east-2`). Mantenha **Block all public access** habilitado, propriedade de objetos como Bucket owner enforced e criptografia padrão SSE-S3. Não habilite hospedagem de site ou ACL pública.
2. Aplique `deploy/rooms-s3-cors.json` em **Permissions → Cross-origin resource sharing (CORS)** do bucket.
3. Aplique `deploy/rooms-s3-lifecycle.json` em **Management → Lifecycle rules** para expirar objetos temporários após um dia. O backend tenta remover os objetos assim que a sala expira; a regra é uma proteção de limpeza adicional.
4. Crie uma função IAM para EC2 usando `deploy/rooms-s3-iam-policy.example.json`. Substitua `REPLACE_WITH_BUCKET_NAME` pelo bucket criado. A política concede somente `s3:PutObject`, `s3:GetObject` e `s3:DeleteObject` em `rooms/*`.
5. Anexe a função IAM à instância EC2 como instance profile. O servidor usa credenciais temporárias do IMDSv2; não coloque access keys no repositório nem no frontend.
6. Na nova VPS, atualize o repositório e execute `sudo bash deploy/configure-rooms-s3-storage.sh`, informando o nome do bucket e a região.

Enquanto o bucket e o perfil IAM não estiverem configurados, o compartilhamento de HBR2 responde com HTTP 503 deliberadamente; não há fallback para Base64 local.

Shared HBR2 files are uploaded directly from the browser to a private S3 bucket using short-lived presigned URLs. The Node server authorizes the member and drawing permission, validates the real object size, and stores only object metadata and its key. Replay bytes are not kept as Base64 in Node memory or `rooms.json`.

To enable it on EC2: create a private S3 bucket in `us-east-2` with Block Public Access enabled, Bucket owner enforced object ownership and default SSE-S3 encryption; apply `deploy/rooms-s3-cors.json` and `deploy/rooms-s3-lifecycle.json`; create and attach an EC2 IAM role using `deploy/rooms-s3-iam-policy.example.json` after replacing the bucket placeholder; then run `sudo bash deploy/configure-rooms-s3-storage.sh` on the VPS. The server obtains temporary credentials through IMDSv2. Do not put access keys in the repository or browser. Until the bucket and instance role are configured, HBR2 sharing returns HTTP 503 by design rather than falling back to Base64 storage.

### Desenvolvimento local / Local development

Em um terminal, inicie o servidor de salas:

Start the room server in one terminal:

```bash
npm run start:rooms
```

Em outro terminal, inicie o Vite com a URL local:

In a second terminal, start Vite with the local API URL:

```bash
VITE_ROOMS_API_URL=http://127.0.0.1:3400 npm run dev
```

## Desenvolvimento / Development

Instale as dependências e gere o site:

Install dependencies and build the site:

```bash
npm ci
npm run build
```

Testes disponíveis / Available tests:

```bash
npm run test:replay-header
npm run test:replay
npm run test:rooms
npm run test:renderer
```

O projeto usa Vite. O build de produção é gerado na pasta `dist`.

The project uses Vite. Production files are generated in the `dist` directory.

## Créditos e anúncios / Credits and ads

O projeto inclui a configuração básica do Google AdSense e o arquivo `ads.txt`. A exibição de anúncios depende da aprovação e das configurações da conta do Google.

The project includes the basic Google AdSense setup and an `ads.txt` file. Ad display depends on Google's account approval and settings.


## Doações PIX personalizadas (Mercado Pago)

O site cria a cobrança PIX pelo servidor próprio de salas. O Access Token de produção do Mercado Pago é lido somente pelo processo Node da VPS e **não é colocado no JavaScript público do site**. A API exige e-mail do pagador; nome e mensagem são opcionais. A integração usa `POST /v1/payments`, `payment_method_id: "pix"`, `X-Idempotency-Key` e exibe o `qr_code_base64`, o `qr_code` e o `ticket_url` devolvidos pelo Mercado Pago.

Depois de gerar o QR Code, o navegador consulta o servidor periodicamente pelo ID da cobrança. O servidor usa o token privado para consultar `GET /v1/payments/{id}` e só informa aprovação quando o Mercado Pago retorna `status: approved` para uma cobrança identificada como doação JOJO. A confirmação é retomada após atualizar a página enquanto a cobrança ainda está válida. Quando o PIX é aprovado, a tela exibe a mensagem de agradecimento com 🅿️ e 💜.

Depois de atualizar o runtime da VPS, gere/obtenha o Access Token de produção em [Credenciais da aplicação do Mercado Pago](https://www.mercadopago.com.br/developers/panel). No SSH, execute:

```bash
sudo bash /opt/jojo-haxball-rooms/deploy/configure-mercadopago-token.sh
```

O script solicita o token sem exibi-lo no terminal, guarda-o em `/etc/jojo-haxball-rooms/mercadopago.env` com permissão restrita, configura um drop-in do systemd e verifica se a API anuncia o PIX como habilitado. Nunca salve esse token no repositório, no Netlify ou no frontend.
