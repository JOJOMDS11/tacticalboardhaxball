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

As salas usam um serviço Node.js próprio, em `server/rooms-server.js`. Os dados são salvos na VPS, as salas expiram após 24 horas e a comunicação em tempo real usa Server-Sent Events (SSE).

Rooms run on a separate Node.js service in `server/rooms-server.js`. Room data is stored on the VPS, rooms expire after 24 hours, and real-time updates use Server-Sent Events (SSE).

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
