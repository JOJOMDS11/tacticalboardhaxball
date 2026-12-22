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


## Replay HBR2 no Quadro Tático

Importe um arquivo `.hbr2` diretamente no Quadro Tático. A decodificação roda em um Web Worker; os jogadores e a bola seguem as posições gravadas, com pausa, avanço e retorno de frame, velocidade variável, eventos de gol e chutes com salto para o instante. O replay pode ser fechado para restaurar os marcadores do quadro original. A análise também preserva a geometria visível do estádio, arcos circulares com seus centros e raios reais, gols, discos e juntas personalizados, cores de equipe gravadas e mudanças dessas cores, além dos nicks, país, número de camisa quando registrado e equipe de cada jogador ao longo dos frames. Quando a gravação não fornece avatar próprio, o marcador usa o número de camisa registrado (ou um símbolo neutro). As texturas originais do cliente HaxBall ainda não foram incorporadas; o campo usa a cor-base e a geometria gravadas sem copiar os recursos visuais proprietários do Replay Analyzer.


## Salas colaborativas em tempo real

O painel **Sala compartilhada** cria convites por link/código e utiliza Firebase Realtime Database com autenticação anônima. Os participantes compartilham configuração e posições; cada pessoa publica sua própria camada de desenho para que anotações simultâneas não substituam o canvas de outra pessoa. O chat limita cada mensagem a 500 caracteres. A presença usa `onDisconnect`.

### Ativação do Firebase

1. No Firebase Console do projeto já configurado no Netlify, habilite **Authentication → Sign-in method → Anonymous**.
2. Confirme que o Realtime Database está ativo no mesmo projeto.
3. Revise `database.rules.json` e publique as regras com Firebase CLI:

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase deploy --only database --project jojovius-f5de7
   ```

4. Para desenvolvimento local, copie `.env.example` para `.env.local` e preencha os valores públicos do Firebase Web. O Netlify já possui a configuração de build correspondente.

As regras negam acesso à raiz, exigem autenticação e participação na sala, restringem presença e desenhos ao próprio UID e limitam o chat. A sala perde acesso após 24 horas; a remoção física automática dos dados antigos ainda exige uma rotina de limpeza agendada no Firebase.

Arquivos HBR2 de até 1,8 MB podem ser transferidos pela sala usando Realtime Database. Arquivos maiores exigem Firebase Storage e regras de Storage, ainda não configurados. A reprodução sincroniza arquivo, frame, play/pausa e velocidade.

**Limitações restantes:** a voz WebRTC ainda não está ativada porque o projeto não tem sinalização e servidor TURN configurados/testados; sem TURN, chamadas entre algumas redes não conectam. O teste real com duas sessões independentes depende de habilitar Anonymous Auth e publicar as regras no Firebase.


### Correções de fidelidade visual do replay

O campo, os jogadores e a bola usam uma única transformação de coordenadas, com escala uniforme e letterbox; isso mantém os marcadores alinhados com o estádio em quadros largos ou altos e não prende a bola artificialmente dentro da borda. O renderizador respeita as dimensões de mundo do HaxBall e deixa segmentos transparentes invisíveis.

Os dados de jogador preservam o avatar personalizado, o avatar-base, o número e a paleta original do uniforme. Os marcadores são desenhados como discos com faixas de uniforme rotacionadas e identificação central, com nick abaixo; a bola recebe seu próprio disco e raio registrado. Para campos grass/hockey, o fundo e as marcações seguem o tipo real do estádio em vez de substituir a gravação por um campo tático genérico.


O campo grass/hockey usa os tiles oficiais `grasstile.png` e `hockeytile.png` do projeto de estádio utilizado pelo Replay Analyzer, com fallback em canvas caso não carreguem. O fundo padrão usa `#718C5A` para gramado e `#555555` para hóquei.
