Link: https://haxballboard.netlify.app

🌍 Haxball Tactical Board | Quadro Tático Haxball | Haxball Taktik Tahtası

🎮 Show your moves, dominate the game! / Mostre suas jogadas, domine o jogo! / Hamlelerini göster, oyunu domine et!

Este é um quadro tático gratuito para Haxball, feito para planejar estratégias, jogadas ensaiadas e posicionamentos de times em qualquer modo (2v2, 3v3, 4v4 e mais) /
This is a free tactical board for Haxball, made to plan strategies, set plays, and team positioning in any mode (2v2, 3v3, 4v4 and more) /
Haxball için ücretsiz bir taktik tahtası, stratejiler, hazır oyun planları ve takım pozisyonlarını (2v2, 3v3, 4v4 ve daha fazlası) planlamak için hazırlandı.

✅ Totalmente gratuito / Free to use / Tamamen ücretsiz

⚡ Fácil de usar / Easy to use / Kullanımı kolay

🏆 Mostre e compartilhe suas táticas com amigos / Share your tactics with friends / Taktiklerini arkadaşlarınla paylaş

⌨️ Undo your last move with Ctrl+Z / Desfaça sua última ação com Ctrl+Z / Son hamleni Ctrl+Z ile geri al



## Replays e salas colaborativas

A aba **Replays** abre a área de sala: convites por código/link, participantes, chat e reprodução HBR2 no campo. O layout usa o campo à esquerda e o chat da sala à direita, com controles e linha do tempo integrados.

As salas são atendidas por um serviço Node.js próprio em `server/rooms-server.js`, sem Firebase. O servidor mantém as salas por até 24 horas, persiste os dados em disco, valida tokens de sessão e só aceita desenhos/movimentos de quem é o dono ou recebeu permissão explícita. O dono pode liberar ou retirar a permissão de desenho individualmente. Os cursores dos participantes são enviados em tempo real pelo fluxo SSE.

### Instalação do serviço na VPS

1. Instale Node.js 20 ou superior na VPS e copie/clonе o repositório em `/opt/jojo-haxball-rooms`.
2. Crie `/var/lib/jojo-haxball-rooms`, copie `deploy/jojo-haxball-rooms.service.example` para `/etc/systemd/system/jojo-haxball-rooms.service` e ajuste o domínio permitido em `ROOMS_ALLOWED_ORIGINS`.
3. Configure Caddy com `deploy/Caddyfile.rooms.example`, trocando `rooms.example.com` pelo subdomínio com DNS apontado para a VPS. Caddy fornece HTTPS e faz proxy para `127.0.0.1:3400`.
4. Execute `sudo systemctl daemon-reload && sudo systemctl enable --now jojo-haxball-rooms`.
5. No Netlify, defina `VITE_ROOMS_API_URL=https://rooms.seu-dominio` e faça um novo deploy do site.

Para testar localmente, rode `npm run start:rooms` em um terminal e `npm run dev` em outro, com `VITE_ROOMS_API_URL=http://127.0.0.1:3400`. O serviço não é implantado automaticamente no VPS por um commit do site: o processo de instalação, o DNS e o HTTPS precisam ser aplicados no servidor.

### Correções de fidelidade visual do replay

O campo, os jogadores e a bola usam uma única transformação de coordenadas, com escala uniforme e letterbox; isso mantém os marcadores alinhados com o estádio em quadros largos ou altos e não prende a bola artificialmente dentro da borda. O renderizador respeita as dimensões de mundo do HaxBall e deixa segmentos transparentes invisíveis.

Os dados de jogador preservam o avatar personalizado, o avatar-base, o número e a paleta original do uniforme. Os marcadores são desenhados como discos com faixas de uniforme rotacionadas e identificação central, com nick abaixo; a bola recebe seu próprio disco e raio registrado. Para campos grass/hockey, o fundo e as marcações seguem o tipo real do estádio em vez de substituir a gravação por um campo tático genérico.


O campo grass/hockey usa os tiles oficiais `grasstile.png` e `hockeytile.png` do projeto de estádio utilizado pelo Replay Analyzer, com fallback em canvas caso não carreguem. O fundo padrão usa `#718C5A` para gramado e `#555555` para hóquei.
